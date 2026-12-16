import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useServerRecovery } from "../context/ServerStatusContext";
import { checkApiHealth } from "../utils/apiClient";

/**
 * AuthGuard component to protect routes requiring authentication
 * Redirects to login if user is not authenticated
 * @param {boolean} redirectOnAuthenticated - If true, redirects authenticated users away from this route
 * @param {string} redirectPath - Path to redirect to if redirectOnAuthenticated is true (default: "/")
 */
const AuthGuard = ({ children }) => {
  const { isAuthenticated, loading, refreshAuthStatus, loggingOutRef } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isChecking, setIsChecking] = useState(true);
  const [unreachable, setUnreachable] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  
  useEffect(() => {
    // Cancellation: this effect awaits network calls, and its redirect used
    // to fire after the user had already navigated away (e.g. logout ->
    // /home), yanking them to /sign-in from the new page. Cleanup cancels
    // the in-flight check whenever deps change or the guard unmounts.
    let cancelled = false;
    const checkAuth = async () => {
      if (!loading) {
        if (loggingOutRef.current) { setIsChecking(false); return; }
        // Check if user is not authenticated
        if (!isAuthenticated) {
          // Try refreshing auth status first
          const isValid = await refreshAuthStatus();
          if (cancelled || loggingOutRef.current) return;

          if (!isValid) {
            // Server unreachable (network failure) must not bounce a signed-in
            // user to the sign-in page — show a retry panel instead. A real
            // 401/403 still redirects below.
            if (localStorage.getItem("authToken")) {
              // Reachable only when the DB is connected too — /api/health
              // returns 200 with database:"disconnected", which previously
              // made this redirect to /sign-in while the app was down.
              const reachable = await checkApiHealth();
              if (cancelled || loggingOutRef.current) return;
              if (!reachable) {
                setUnreachable(true);
                setIsChecking(false);
                return;
              }
            }
            if (cancelled || loggingOutRef.current) return;
            // Save current location for redirect after login
            localStorage.setItem("authRedirectUrl", location.pathname);
            // Redirect to login
            navigate("/sign-in", { 
              state: { from: location.pathname },
              replace: true
            });
          }
        } 
        // If redirectOnAuthenticated is true, behave normally (keep protected route)
        if (!cancelled) setIsChecking(false);
      }
    };
    
    checkAuth();
    return () => { cancelled = true; };
  }, [loading, isAuthenticated, navigate, location, refreshAuthStatus, retryNonce]);
  
  // Re-run the auth check automatically when the server comes back instead
  // of leaving the "We can't reach the server" panel up until a manual tap.
  useServerRecovery(() => {
    if (!unreachable) return;
    setUnreachable(false);
    setIsChecking(true);
    setRetryNonce((n) => n + 1);
  });

  if (loading || isChecking) {
    // Show a loading state while checking authentication
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-16 h-16 border-t-4 border-b-4 border-yellow-600 rounded-full animate-spin"></div>
      </div>
    );
  }
  
  if (unreachable) {
    return (
      <div className="flex items-center justify-center min-h-screen px-4">
        <div className="text-center max-w-md bg-white border border-amber-200 rounded-2xl p-8 shadow-sm">
          <h2 className="text-xl font-bold text-gray-900 mb-2">We can&apos;t reach the server</h2>
          <p className="text-sm text-gray-600 mb-5">
            Your session is safe. This usually means a brief connection issue — please wait a moment and try again.
          </p>
          <button
            type="button"
            onClick={() => { setUnreachable(false); setIsChecking(true); setRetryNonce((n) => n + 1); }}
            className="px-5 py-2.5 bg-[#D4AF37] hover:bg-[#c5a028] text-white rounded-xl font-semibold text-sm transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default AuthGuard;