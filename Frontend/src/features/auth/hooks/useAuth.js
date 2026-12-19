import { useContext } from "react";
import { AuthContext } from "../auth.context";
import { login, register, googleLogin, logout } from "../services/auth.api";

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  const { user, setUser, loading, setLoading } = context;

  const handleLogin = async ({ email, password }) => {
    setLoading(true);
    try {
      const data = await login({ email, password });
      if (!data?.user) {
        setUser(null);
        return { ok: false, message: "Unable to log in. Please try again." };
      }
      setUser(data.user);
      return { ok: true };
    } catch (err) {
      console.log(err);
      setUser(null);
      return {
        ok: false,
        message:
          err?.response?.data?.message || "Invalid email or password.",
      };
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async ({ username, email, password }) => {
    setLoading(true);
    try {
      const data = await register({ username, email, password });
      if (!data?.user) {
        setUser(null);
        return {
          ok: false,
          message: "Unable to register. Please try again.",
        };
      }
      setUser(data.user);
      return { ok: true };
    } catch (err) {
      console.log(err);
      setUser(null);
      return {
        ok: false,
        message:
          err?.response?.data?.message ||
          "Registration failed. Please try again.",
      };
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async (credential) => {
    try {
      const data = await googleLogin(credential);
      if (!data?.user) {
        setUser(null);
        return {
          ok: false,
          message: "Google sign-in failed. Please try again.",
        };
      }
      setUser(data.user);
      return { ok: true };
    } catch (err) {
      console.log(err);
      setUser(null);
      return {
        ok: false,
        message:
          err?.response?.data?.message ||
          "Google sign-in failed. Please try again.",
      };
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    try {
      await logout();
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch (err) {
      console.log(err);
    } finally {
      setUser(null);
      setLoading(false);
    }
  };

  return {
    user,
    loading,
    handleRegister,
    handleLogin,
    handleGoogleLogin,
    handleLogout,
  };
};
