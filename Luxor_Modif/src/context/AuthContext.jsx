import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL, requireApiBaseUrl } from "../config/api";
import { getRateLimitMessage, onUnauthorized } from "../utils/apiClient";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const navigate = useNavigate();
  const [authToken, setAuthToken] = useState(localStorage.getItem("authToken"));
  const [userData, setUserData] = useState(() => {
    const saved = localStorage.getItem("userData");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return null;
      }
    }
    return null;
  });
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return !!localStorage.getItem("authToken");
  });
  const isRefreshing = useRef(false);
  // True (via ref, so guards read it fresh at effect time and clearing it
  // never re-runs effects) from logout() start until the caller finishes
  // navigating away. Route guards stand down while set: an intentional
  // logout must land wherever the caller sends the user (/home), not bounce
  // to /sign-in due to passive-effect ordering. Cleared by Navbar shortly
  // after navigating home and on any successful login.
  const loggingOutRef = useRef(false);

  const fetchWithBaseUrl = async (endpoint, options) => {
    requireApiBaseUrl();
    return fetch(`${API_BASE_URL}${endpoint}`, options);
  };

  // Send Email OTP
  const sendOTP = async (email) => {
    try {
      const response = await fetchWithBaseUrl("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim() }),
      });

      const data = await response.json();
      if (!response.ok) {
        return {
          success: false,
          message: getRateLimitMessage(response, data, "Failed to send OTP"),
          retryAfterSeconds: response.status === 429 ? Number(data.retryAfterSeconds || response.headers.get("Retry-After") || 0) : 0,
        };
      }

      return {
        success: true,
        message: data.message || "Verification code sent to your email",
      };
    } catch (error) {
      console.error("sendOTP error:", error);
      return {
        success: false,
        message: "Cannot reach the server. Please check your connection and try again.",
      };
    }
  };

  // Verify Email OTP
  const verifyOTP = async (email, otp) => {
    try {
      const response = await fetchWithBaseUrl("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), otp: otp.trim() }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        return {
          success: false,
          message: getRateLimitMessage(response, data, "Invalid or expired OTP"),
          retryAfterSeconds: response.status === 429 ? Number(data.retryAfterSeconds || response.headers.get("Retry-After") || 0) : 0,
        };
      }

      const token = data.token;
      const user = data.user || { email };
      // Admin status comes from the server's role claim only. Hardcoding email
      // addresses here handed an admin UI to anyone who could complete OTP
      // verification; the backend still gated the data, but the UI leaked.
      const isAdmin = user.role === "admin" || user.isAdmin === true;

      if (token) {
        localStorage.setItem("authToken", token);
        setAuthToken(token);
      }
      if (user) {
        localStorage.setItem("userData", JSON.stringify(user));
        setUserData(user);
      }
      setIsAuthenticated(true);

      return {
        success: true,
        token,
        user,
        isAdmin,
        message: data.message || "Verification successful",
      };
    } catch (error) {
      console.error("verifyOTP error:", error);
      return {
        success: false,
        message: "Cannot reach the server. Please check your connection and try again.",
      };
    }
  };

  // Password-based Login (Admin & credentialed users)
  const passwordLogin = async (email, password) => {
    try {
      const response = await fetchWithBaseUrl("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await response.json();
      if (!response.ok || !data.token) {
        return {
          success: false,
          message: getRateLimitMessage(response, data, "Login failed"),
          retryAfterSeconds: response.status === 429 ? Number(data.retryAfterSeconds || response.headers.get("Retry-After") || 0) : 0,
        };
      }

      const token = data.token;
      const user = data.user || { email };
      updateAuthToken(token);
      updateUserData(user);

      return {
        success: true,
        token,
        user,
        message: data.message || "Login successful",
      };
    } catch (error) {
      console.error("passwordLogin error:", error);
      return {
        success: false,
        message: "Failed to connect to authentication server",
      };
    }
  };

  // Profile update
  const updateUserProfile = async (profileData) => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) throw new Error("Not authenticated");

      const response = await fetch(`${API_BASE_URL}/api/users/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(profileData),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to update profile");
      }

      if (data.user) {
        setUserData(data.user);
        localStorage.setItem("userData", JSON.stringify(data.user));
      }
      return { success: true, user: data.user };
    } catch (error) {
      console.error("updateUserProfile error:", error);
      return { success: false, message: error.message };
    }
  };

  // Refresh profile from Go backend. Returns whether the session is valid:
  // AuthGuard awaits this value, and returning nothing made every valid session
  // look invalid and bounce the user to the sign-in page.
  const refreshAuthStatus = useCallback(async () => {
    if (isRefreshing.current) return false;
    isRefreshing.current = true;

    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        setIsAuthenticated(false);
        setUserData(null);
        setAuthToken(null);
        return false;
      }

      const response = await fetch(`${API_BASE_URL}/api/users/profile`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        credentials: "include",
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem("authToken");
          localStorage.removeItem("userData");
          setAuthToken(null);
          setUserData(null);
          setIsAuthenticated(false);
        }
        return false;
      }

      const data = await response.json();
      if (!data.user) return false;

      setUserData(data.user);
      localStorage.setItem("userData", JSON.stringify(data.user));
      setIsAuthenticated(true);
      return true;
    } catch (error) {
      // Expected during a network outage; the global outage banner handles
      // it and the session is preserved. Keep console noise out of app logs.
      console.warn("Could not refresh auth status (offline?)");
      return false;
    } finally {
      setLoading(false);
      isRefreshing.current = false;
    }
  }, []);

  // Logout
  const logout = useCallback(async () => {
    loggingOutRef.current = true;
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch (e) {
      console.warn("Logout error:", e);
    } finally {
      localStorage.removeItem("authToken");
      localStorage.removeItem("userData");
      localStorage.removeItem("userId");
      // Leaving these behind carried a signed-out user's pending redirect and
      // language choice into the next session.
      localStorage.removeItem("authRedirectUrl");
      localStorage.removeItem("preferredLanguage");
      // Pending guest-booking state must not leak into the next account.
      localStorage.removeItem("pendingBookingReview");
      localStorage.removeItem("pendingBookingData");
      localStorage.removeItem("lastBookingGuest");
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.startsWith("bookingHoldExpiry:")) localStorage.removeItem(k);
        }
      } catch { /* storage unavailable */ }
      sessionStorage.removeItem("redirectAfterLogin");
      sessionStorage.removeItem("razorpayVerifyContext");
      setAuthToken(null);
      setUserData(null);
      setIsAuthenticated(false);
    }
  }, []);

  const clearLoggingOut = useCallback(() => { loggingOutRef.current = false; }, []);

  const updateAuthToken = useCallback((token) => {
    if (token) {
      localStorage.setItem("authToken", token);
      setAuthToken(token);
      setIsAuthenticated(true);
      loggingOutRef.current = false;
    } else {
      localStorage.removeItem("authToken");
      setAuthToken(null);
      setIsAuthenticated(false);
    }
  }, []);

  const updateUserData = useCallback((data) => {
    if (data) {
      localStorage.setItem("userData", JSON.stringify(data));
    } else {
      localStorage.removeItem("userData");
    }
    setUserData(data);
  }, []);

  // An expired token used to surface as "Failed to fetch" on every admin page
  // because nothing reacted to a 401. Clear the session, release the
  // intentional-logout guard (otherwise ProtectedRoute stands down forever on
  // the protected URL), and send the user to sign-in.
  useEffect(() => {
    onUnauthorized(() => {
      try {
        localStorage.removeItem("authToken");
        localStorage.removeItem("userData");
      } catch { /* storage unavailable */ }
      logout();
      clearLoggingOut();
      try {
        if (window.location.pathname !== "/sign-in") {
          navigate("/sign-in", { replace: true });
        }
      } catch {
        window.location.assign("/sign-in");
      }
    });
    return () => onUnauthorized(null);
  }, [logout, clearLoggingOut, navigate]);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  // Derived from the server profile response, never from a list of email
  // addresses baked into the bundle.
  const isAdmin = useMemo(
    () => Boolean(userData) && (userData.role === "admin" || userData.isAdmin === true),
    [userData]
  );

  const value = useMemo(
    () => ({
      authToken,
      setAuthToken: updateAuthToken,
      userData,
      setUserData: updateUserData,
      user: userData,
      sendOTP,
      verifyOTP,
      login: verifyOTP,
      passwordLogin,
      updateUserProfile,
      logout,
      loggingOutRef,
      clearLoggingOut,
      loading,
      isAuthenticated,
      isAdmin,
      checkAuthStatus: () => isAuthenticated,
      refreshAuthStatus,
    }),
    [
      authToken,
      userData,
      loading,
      isAuthenticated,
      isAdmin,
      logout,
      refreshAuthStatus,
      updateAuthToken,
      updateUserData,
      loggingOutRef,
      clearLoggingOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
