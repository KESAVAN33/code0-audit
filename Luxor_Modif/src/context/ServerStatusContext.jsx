import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { API_BASE_URL } from "../config/api";
import { checkApiHealth } from "../utils/apiClient";
import { useAuth } from "./AuthContext";

const ServerStatusContext = createContext({
  isServerDown: false,
  checking: false,
  recoveryNonce: 0,
  checkServerHealth: async () => true,
});

export const useServerStatus = () => useContext(ServerStatusContext);

// Re-runs `callback` when the server transitions down -> up. Pages that
// load data on mount register their loader here so recovery refetches
// automatically — no hard refresh, no lost form state, every platform.
export const useServerRecovery = (callback) => {
  const { recoveryNonce } = useServerStatus();
  const cbRef = useRef(callback);
  cbRef.current = callback;
  const firstNonce = useRef(recoveryNonce);
  useEffect(() => {
    if (recoveryNonce !== firstNonce.current) {
      cbRef.current?.();
    }
  }, [recoveryNonce]);
};

// Install the fetch interceptor at module load, BEFORE React effects run.
// Child effects (page data fetches) run before the provider's own effects, so
// patching inside a useEffect missed the first failed requests on page load —
// the outage was only noticed up to 5s later by the health poll.
if (typeof window !== "undefined" && API_BASE_URL && !window.__luxorFetchPatched) {
  const rawFetch = window.fetch.bind(window);
  window.__luxorRawFetch = rawFetch;
  window.__luxorFetchPatched = true;

  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input?.url || "";
    const isApiCall = url.startsWith(API_BASE_URL);
    try {
      const res = await rawFetch(input, init);
      if (isApiCall) {
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          window.dispatchEvent(new CustomEvent("luxor:server-status", { detail: { isDown: true } }));
        } else if (res.ok) {
          window.dispatchEvent(new CustomEvent("luxor:server-status", { detail: { isDown: false } }));
        }
      }
      return res;
    } catch (err) {
      if (isApiCall && err?.name !== "AbortError") {
        window.dispatchEvent(new CustomEvent("luxor:server-status", { detail: { isDown: true } }));
      }
      throw err;
    }
  };
}

export const ServerStatusProvider = ({ children }) => {
  const [isServerDown, setIsServerDown] = useState(false);
  const [checking, setChecking] = useState(false);
  const [recoveryNonce, setRecoveryNonce] = useState(0);
  const { isAuthenticated, logout } = useAuth();
  const isServerDownRef = useRef(false);

  // Single down->up transition point: bumps the nonce subscribers watch.
  const markServerUp = useCallback(() => {
    if (isServerDownRef.current) {
      isServerDownRef.current = false;
      // A section stuck in the ErrorBoundary cannot refetch its way out
      // (it only remounts on manual reset) — reload the page so it comes
      // back fresh now that the server is reachable again. Pages that
      // mounted fine keep their state and refetch via recoveryNonce below.
      const boundaryStuck =
        window.__luxorBoundaryError ||
        document.body?.innerText?.includes("This section couldn't load right now");
      if (boundaryStuck) {
        window.__luxorBoundaryError = false;
        window.location.reload();
        return;
      }
      setRecoveryNonce((n) => n + 1);
      window.dispatchEvent(new CustomEvent("luxor:server-recovered"));
    }
    setIsServerDown(false);
  }, []);

  const handleServerDown = useCallback(() => {
    if (!isServerDownRef.current) {
      isServerDownRef.current = true;
      setIsServerDown(true);
    }
    // Banner-only: NEVER clear the session on a backend outage. A transient
    // restart / network blip must not log the user out — when the server
    // returns, the banner clears and the session simply continues.
  }, []);

  // In-flight guard: the poller, the Retry button, online/visibility events
  // and the initial mount check can all overlap; only one probe is needed.
  const healthCheckInFlightRef = useRef(false);
  const checkServerHealth = useCallback(async () => {
    if (!API_BASE_URL || healthCheckInFlightRef.current) return false;
    healthCheckInFlightRef.current = true;
    setChecking(true);
    try {
      const healthy = await checkApiHealth({ timeoutMs: 5000 });
      if (healthy) {
        markServerUp();
        return true;
      }
      handleServerDown();
      return false;
    } finally {
      healthCheckInFlightRef.current = false;
      setChecking(false);
    }
  }, [handleServerDown, markServerUp]);

  // Failed/successful API calls are only hints: confirm through the single
  // truthful health probe before flipping the global outage state. A single
  // broken endpoint (e.g. /api/villas returns a network error while the rest
  // of the API is healthy) must show that page's own error + Retry, not put
  // the app into a global down/up recovery loop that refetches endlessly.
  useEffect(() => {
    const onStatusEvent = (e) => {
      if (e.detail?.isDown) {
        if (isServerDownRef.current) return;
        if (!healthCheckInFlightRef.current) checkServerHealth();
      } else if (isServerDownRef.current) {
        if (!healthCheckInFlightRef.current) checkServerHealth();
      }
    };
    window.addEventListener("luxor:server-status", onStatusEvent);
    return () => window.removeEventListener("luxor:server-status", onStatusEvent);
  }, [checkServerHealth]);

  // Initial check + periodic polling (6s when down, 25s when healthy).
  // Also re-check when the tab becomes visible again (background tabs get
  // their timers throttled, so a page opened on the outage banner could
  // otherwise sit there for a minute after the server returns) and when the
  // browser comes back online.
  useEffect(() => {
    checkServerHealth();
    const interval = setInterval(() => {
      checkServerHealth();
    }, isServerDown ? 6000 : 25000);
    const onVisible = () => {
      if (document.visibilityState === "visible") checkServerHealth();
    };
    const onOnline = () => checkServerHealth();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [checkServerHealth, isServerDown]);

  return (
    <ServerStatusContext.Provider value={{ isServerDown, checking, checkServerHealth, recoveryNonce }}>
      {children}
    </ServerStatusContext.Provider>
  );
};
