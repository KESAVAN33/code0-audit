import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // Explicit signal used by ServerStatusContext to know the page is stuck
    // on the fallback (innerText can miss it in edge cases like hidden or
    // custom fallbacks) and must reload once the server is back.
    window.__luxorBoundaryError = true;
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  componentDidUpdate(prevProps) {
    // Route reset: this boundary is mounted once above <Routes>, so without
    // this a tripped boundary stays latched across SPA navigation — the URL
    // changes but the error screen follows the user to every page. When the
    // resetKeys (the current pathname, passed from App) change, clear the
    // error state so the new page gets a fresh render attempt. Staying on
    // the SAME page keeps the latch, where Try Again's full reload (fresh
    // code + fresh chunk fetch) is the correct recovery.
    const prevKeys = prevProps.resetKeys || [];
    const nextKeys = this.props.resetKeys || [];
    const keysChanged =
      prevKeys.length !== nextKeys.length ||
      prevKeys.some((k, i) => k !== nextKeys[i]);
    if (this.state.hasError && keysChanged) {
      window.__luxorBoundaryError = false;
      this.setState({ hasError: false, error: null });
    }
  }

  handleReset = () => {
    // A remount alone can loop on the same crash (stale in-memory state);
    // a full reload re-fetches fresh code+data — this is also what recovers
    // the page when the server comes back after an outage.
    window.__luxorBoundaryError = false;
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="p-6 bg-red-50/50 border border-red-200 rounded-xl my-4 text-center">
          <div className="inline-flex items-center justify-center p-3 bg-red-100 text-red-600 rounded-full mb-3">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-gray-900 mb-1">
            {this.props.title || "This section couldn't load right now"}
          </h3>
          <p className="text-sm text-gray-600 mb-4 max-w-md mx-auto">
            Something went wrong on our end. Please try again in a moment — if it keeps happening, please contact us and we&apos;ll sort it out.
          </p>
          <button
            onClick={this.handleReset}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Try Again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
