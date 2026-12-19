const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    unique: [true, "username already taken"],
    required: true,
    trim: true,
  },
  email: {
    type: String,
    unique: [true, "Account already exist with this email"],
    required: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: function () {
      return !this.googleId;
    },
  },
  googleId: {
    type: String,
    unique: true,
    sparse: true,
  },
  picture: {
    type: String,
    default: "",
  },
  authProvider: {
    type: String,
    enum: ["local", "google", "both"],
    default: "local",
  },
});

const userModel = mongoose.model("users", userSchema);

module.exports = userModel;
