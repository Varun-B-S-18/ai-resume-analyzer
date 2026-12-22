const userModel = require("../models/user.model");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const tokenBlacklistModel = require("../models/blacklist.model");

const googleClient = new OAuth2Client();

const isProduction =
  process.env.NODE_ENV === "production" || Boolean(process.env.RENDER);
const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
};

const VALID_GOOGLE_ISSUERS = [
  "accounts.google.com",
  "https://accounts.google.com",
];

function formatUserResponse(user) {
  return {
    id: user.id || user._id,
    username: user.username,
    email: user.email,
    picture: user.picture || "",
    authProvider: user.authProvider || "local",
  };
}

function sendAuthResponse(res, user, statusCode, message) {
  const token = jwt.sign(
    {
      id: user.id || user._id.toString(),
      username: user.username,
    },
    process.env.JWT_SECRET,
    { expiresIn: "1d" },
  );

  res.cookie("token", token, {
    ...cookieOptions,
    maxAge: 24 * 60 * 60 * 1000,
  });

  return res.status(statusCode).json({
    message,
    user: formatUserResponse(user),
  });
}

async function generateUniqueUsername(displayName, email) {
  const rawBase = (displayName || email.split("@")[0] || "user")
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_.-]/g, "")
    .slice(0, 24);
  const base = rawBase || "user";

  let candidate = base;
  let counter = 1;
  while (await userModel.findOne({ username: candidate })) {
    candidate = `${base}_${counter}`;
    counter += 1;
  }
  return candidate;
}

/**
 *@name registerUserController
 *@description Register a new User, expects username, email and password in the request body
 *@access Public
 */
async function registerUserController(req, res) {
  const { username, email, password } = req.body;
  const normalizedUsername = username?.trim();
  const normalizedEmail = email?.trim().toLowerCase();

  if (!normalizedUsername || !normalizedEmail || !password) {
    return res
      .status(400)
      .json({ message: "Please provide username, email, password" });
  }

  const isUserAlreadyExists = await userModel.findOne({
    $or: [{ username: normalizedUsername }, { email: normalizedEmail }],
  });

  if (isUserAlreadyExists) {
    if (
      isUserAlreadyExists.email === normalizedEmail &&
      !isUserAlreadyExists.password &&
      isUserAlreadyExists.googleId
    ) {
      return res.status(400).json({
        message:
          "An account with this email already exists via Google Sign-In. Please continue with Google.",
      });
    }
    return res.status(400).json({
      message: "Account already exist with this email address or username",
    });
  }
  const hash = await bcrypt.hash(password, 10);

  const user = await userModel.create({
    username: normalizedUsername,
    email: normalizedEmail,
    password: hash,
    authProvider: "local",
  });

  return sendAuthResponse(res, user, 201, "User registered successfully");
}

/**
 * @name loginUserController
 * @description login a user, expects email and password in the request body
 * @access Public
 */
async function loginUserController(req, res) {
  const { email, password } = req.body;
  const normalizedEmail = email?.trim().toLowerCase();

  if (!normalizedEmail || !password) {
    return res
      .status(400)
      .json({ message: "Please provide email and password" });
  }

  const user = await userModel.findOne({ email: normalizedEmail });
  if (!user) {
    return res.status(400).json({ message: "Invalid email or password" });
  }

  if (!user.password) {
    return res.status(400).json({
      message:
        "This account uses Google Sign-In. Please continue with Google.",
    });
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);

  if (!isPasswordValid) {
    return res.status(400).json({ message: "Invalid password" });
  }

  return sendAuthResponse(res, user, 200, "User loggedIn successfully");
}

/**
 * @name googleAuthController
 * @description Verify Google ID token, link or create user, and issue JWT in HttpOnly cookie
 * @access Public
 */
async function googleAuthController(req, res) {
  const { credential } = req.body;
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();

  if (!googleClientId) {
    console.error("[GoogleAuth] Missing GOOGLE_CLIENT_ID environment variable");
    return res.status(500).json({
      message: "Google Sign-In is not configured on the server",
    });
  }

  if (!process.env.JWT_SECRET) {
    console.error("[GoogleAuth] Missing JWT_SECRET environment variable");
    return res.status(500).json({
      message: "Authentication service is not configured on the server",
    });
  }

  if (!credential || typeof credential !== "string") {
    return res.status(400).json({
      message: "Google ID token is required",
    });
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: googleClientId,
    });
    payload = ticket.getPayload();
  } catch (err) {
    console.error(
      "[GoogleAuth] ID token verification failed:",
      err?.name || "Error",
      err?.message || "Unknown verification error",
    );
    return res.status(401).json({
      message: "Invalid or expired Google token",
    });
  }

  if (
    !payload ||
    !payload.sub ||
    !payload.email ||
    payload.email_verified !== true ||
    !VALID_GOOGLE_ISSUERS.includes(payload.iss)
  ) {
    console.warn("[GoogleAuth] Token payload failed verification checks", {
      hasSub: Boolean(payload?.sub),
      hasEmail: Boolean(payload?.email),
      emailVerified: Boolean(payload?.email_verified),
      validIssuer: VALID_GOOGLE_ISSUERS.includes(payload?.iss),
    });
    return res.status(401).json({
      message: "Google account verification failed",
    });
  }

  const googleId = payload.sub;
  const email = payload.email.trim().toLowerCase();
  const picture = payload.picture || "";
  const displayName = payload.name || "";

  try {
    let user = await userModel.findOne({ $or: [{ googleId }, { email }] });

    if (user) {
      if (user.googleId && user.googleId !== googleId) {
        return res.status(409).json({
          message: "This email is already linked to a different Google account",
        });
      }

      let shouldSave = false;

      if (!user.googleId) {
        // Safe to link because Google cryptographically verified email_verified === true
        user.googleId = googleId;
        user.authProvider = user.password ? "both" : "google";
        shouldSave = true;
      }

      if (picture && user.picture !== picture) {
        user.picture = picture;
        shouldSave = true;
      }

      if (shouldSave) {
        await user.save();
      }

      return sendAuthResponse(res, user, 200, "User logged in with Google");
    }

    const username = await generateUniqueUsername(displayName, email);

    user = await userModel.create({
      username,
      email,
      googleId,
      picture,
      authProvider: "google",
    });

    return sendAuthResponse(res, user, 201, "Account created with Google");
  } catch (err) {
    console.error("[GoogleAuth] Database or session error:", {
      name: err?.name,
      code: err?.code,
      message: err?.message,
    });
    if (err?.code === 11000) {
      return res.status(409).json({
        message: "An account with this email or username already exists",
      });
    }
    return res.status(500).json({
      message: "Unable to complete Google sign-in right now",
    });
  }
}

/**
 * @name logoutUserController
 * @description clear token from the user cookie and add the token in blacklist
 *@access Public
 */
async function logoutUserController(req, res) {
  const token = req.cookies.token;

  if (token) {
    try {
      await tokenBlacklistModel.create({ token });
    } catch (err) {
      console.log("Error blacklisting token:", err);
    }
  }

  res.clearCookie("token", cookieOptions);
  res.status(200).json({
    message: "User logged out successfully",
  });
}

/**
 * @name getMeController
 * @description get the current logged in user details
 * @access Private
 */
async function getMeController(req, res) {
  const user = await userModel.findById(req.user.id);
  if (!user) {
    res.clearCookie("token", cookieOptions);
    return res.status(401).json({ message: "User not found" });
  }
  res.status(200).json({
    message: "User details fetched successfully",
    user: formatUserResponse(user),
  });
}

module.exports = {
  registerUserController,
  loginUserController,
  googleAuthController,
  logoutUserController,
  getMeController,
};
