import { useAuth } from "../hooks/useAuth";
import React from "react";
import { Navigate } from "react-router";
import ProfileMenu from "./ProfileMenu";
import "./profileMenu.scss";

const Protected = (props) => {
  const { loading, user } = useAuth();

  if (loading) {
    return (
      <main className="auth-loading-screen">
        <h1>Checking your session...</h1>
      </main>
    );
  }

  if (!user) {
    return <Navigate to={"/login"} replace />;
  }

  return (
    <div className="authenticated-shell">
      <header className="app-topbar">
        <ProfileMenu />
      </header>
      {props.children}
    </div>
  );
};

export default Protected;
