import { useEffect, useRef, useState } from "react";

const GoogleLogo = () => (
  <svg
    className="google-auth-logo"
    viewBox="0 0 24 24"
    width="18"
    height="18"
    aria-hidden="true"
  >
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.1A6.97 6.97 0 0 1 5.47 12c0-.73.13-1.44.37-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.77.42 3.45 1.18 4.94l3.66-2.84Z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06L5.84 9.9c.87-2.6 3.3-4.52 6.16-4.52Z"
    />
  </svg>
);

const GoogleAuthButton = ({ onCredential, onError, isLoading = false }) => {
  const wrapperRef = useRef(null);
  const overlayRef = useRef(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const [gisReady, setGisReady] = useState(false);

  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();

  useEffect(() => {
    onCredentialRef.current = onCredential;
    onErrorRef.current = onError;
  }, [onCredential, onError]);

  useEffect(() => {
    if (!clientId || !overlayRef.current) {
      setGisReady(false);
      return;
    }

    let intervalId = null;
    let isCancelled = false;

    const initializeButton = () => {
      if (isCancelled || !overlayRef.current) return true;
      if (!window.google?.accounts?.id) return false;

      try {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (!response?.credential) {
              onErrorRef.current?.(
                "Google sign-in could not be completed. Please try again.",
              );
              return;
            }
            onCredentialRef.current?.(response.credential);
          },
          auto_select: false,
        });

        const targetWidth = Math.min(
          Math.max(wrapperRef.current?.offsetWidth || 360, 240),
          400,
        );

        overlayRef.current.innerHTML = "";
        window.google.accounts.id.renderButton(overlayRef.current, {
          theme: "filled_black",
          size: "large",
          shape: "rectangular",
          text: "continue_with",
          width: targetWidth,
        });

        setGisReady(true);
      } catch (err) {
        console.error("Failed to initialize Google Sign-In:", err);
        setGisReady(false);
      }
      return true;
    };

    if (!initializeButton()) {
      let attempts = 0;
      intervalId = window.setInterval(() => {
        attempts += 1;
        if (initializeButton() || attempts >= 50) {
          window.clearInterval(intervalId);
          intervalId = null;
        }
      }, 150);
    }

    return () => {
      isCancelled = true;
      if (intervalId) {
        window.clearInterval(intervalId);
      }
    };
  }, [clientId]);

  const handleFallbackClick = () => {
    if (isLoading) return;
    if (!clientId) {
      console.warn(
        "Google Sign-In is disabled because VITE_GOOGLE_CLIENT_ID is not set.",
      );
      onErrorRef.current?.(
        "Google Sign-In is temporarily unavailable. Please sign in with your email.",
      );
      return;
    }
    if (!gisReady) {
      onErrorRef.current?.(
        "Google Sign-In is still loading. Please try again in a moment.",
      );
    }
  };

  return (
    <div
      className={`google-auth-wrapper ${isLoading ? "google-auth-wrapper--loading" : ""}`}
      ref={wrapperRef}
    >
      <button
        type="button"
        className="google-auth-btn"
        onClick={handleFallbackClick}
        disabled={isLoading}
        aria-busy={isLoading}
      >
        {isLoading ? (
          <>
            <span className="google-auth-spinner" aria-hidden="true" />
            <span>Signing in with Google...</span>
          </>
        ) : (
          <>
            <GoogleLogo />
            <span>Continue with Google</span>
          </>
        )}
      </button>

      {clientId && (
        <div
          className="google-auth-overlay"
          ref={overlayRef}
          aria-hidden={!gisReady || isLoading}
          style={gisReady && !isLoading ? undefined : { pointerEvents: "none" }}
        />
      )}
    </div>
  );
};

export default GoogleAuthButton;
