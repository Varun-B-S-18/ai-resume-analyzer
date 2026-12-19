import React, { useState } from "react";
import "../auth.form.scss";
import { useNavigate, Link, Navigate } from "react-router";
import { useAuth } from "../hooks/useAuth";
import GoogleAuthButton from "../component/GoogleAuthButton";

const Register = () => {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState("");
  const [googleError, setGoogleError] = useState("");
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const { user, loading, handleRegister, handleGoogleLogin } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setGoogleError("");
    const result = await handleRegister({ username, email, password });
    if (result.ok) {
      navigate("/", { replace: true });
    } else {
      setFormError(result.message);
    }
  };

  const onGoogleCredential = async (credential) => {
    setFormError("");
    setGoogleError("");
    setIsGoogleLoading(true);
    try {
      const result = await handleGoogleLogin(credential);
      if (result.ok) {
        navigate("/", { replace: true });
      } else {
        setGoogleError(result.message);
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  if (loading) {
    return (
      <main className="auth-page">
        <p style={{ color: "#9aa1b1", fontSize: "15px" }}>
          Checking your session...
        </p>
      </main>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  return (
    <main className="auth-page">
      <div className="form-container">
        <div className="auth-header">
          <h1>Create Account</h1>
          <p>Start building personalized interview strategies</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label htmlFor="username">Username</label>
            <input
              onChange={(e) => {
                setUsername(e.target.value);
                if (formError) setFormError("");
              }}
              value={username}
              type="text"
              id="username"
              name="username"
              autoComplete="username"
              placeholder="Enter username"
              required
            />
          </div>
          <div className="input-group">
            <label htmlFor="email">Email</label>
            <input
              onChange={(e) => {
                setEmail(e.target.value);
                if (formError) setFormError("");
              }}
              value={email}
              type="email"
              id="email"
              name="email"
              autoComplete="email"
              placeholder="Enter email address"
              required
            />
          </div>
          <div className="input-group">
            <label htmlFor="password">Password</label>
            <input
              onChange={(e) => {
                setPassword(e.target.value);
                if (formError) setFormError("");
              }}
              value={password}
              type="password"
              id="password"
              name="password"
              autoComplete="new-password"
              placeholder="Create a password"
              required
            />
          </div>
          {formError && (
            <p className="auth-error" role="alert">
              {formError}
            </p>
          )}
          <button type="submit" className="auth-submit-btn">
            Register
          </button>
        </form>

        <div className="auth-divider">
          <span>OR</span>
        </div>

        <GoogleAuthButton
          onCredential={onGoogleCredential}
          onError={setGoogleError}
          isLoading={isGoogleLoading}
        />

        {googleError && (
          <p className="auth-error" role="alert">
            {googleError}
          </p>
        )}

        <p className="auth-switch">
          Already have an account?
          <Link to="/login">Login</Link>
        </p>
      </div>
    </main>
  );
};

export default Register;
