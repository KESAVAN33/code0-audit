// Frontend component (React)
import React, { useState, useRef, useEffect } from 'react';
import { API_BASE_URL } from "../config/api";
import { getRateLimitMessage, friendlyErrorMessage } from "../utils/apiClient";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const NewsLetter = () => {
const [email, setEmail] = useState('');
const [message, setMessage] = useState('');
const [status, setStatus] = useState(''); // 'success', 'error', or ''
const [loading, setLoading] = useState(false);
const mountedRef = useRef(true);
const submitLockRef = useRef(false);
const abortRef = useRef(null);

useEffect(() => {
  mountedRef.current = true;
  return () => {
    mountedRef.current = false;
    if (abortRef.current) abortRef.current.abort();
  };
}, []);

const handleEmailChange = (e) => {
  setEmail(e.target.value);
  if (message) {
    setMessage('');
    setStatus('');
  }
};

const handleSubscribe = async (e) => {
e.preventDefault();
// Guard against double-click / Enter while a request is in flight.
if (submitLockRef.current || loading) return;

const trimmedEmail = email.trim();
if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
setMessage('Please enter a valid email address');
setStatus('error');
return;
}

submitLockRef.current = true;
setLoading(true);
if (abortRef.current) abortRef.current.abort();
const controller = new AbortController();
abortRef.current = controller;
try {
const response = await fetch(`${API_BASE_URL}/api/newsletter/subscribe`, {
method: 'POST',
headers: {
'Content-Type': 'application/json',
},
body: JSON.stringify({ email: trimmedEmail }),
signal: controller.signal,
});
const data = await response.json().catch(() => ({}));
if (!mountedRef.current) return;
if (response.ok) {
setMessage(data.message || 'Thank you for subscribing!');
setStatus('success');
setEmail('');
} else {
const serverMessage = [data?.error, data?.message].find((m) => typeof m === 'string' && m.trim());
setMessage(
response.status === 429
? getRateLimitMessage(response, data, 'Too many attempts. Please try again later.')
: response.status >= 500
? 'Subscription failed. Please try again.'
: (serverMessage && serverMessage.length <= 160 ? serverMessage : 'Subscription failed. Please try again.')
);
setStatus('error');
}
} catch (error) {
if (!mountedRef.current || error?.name === 'AbortError') return;
setMessage(friendlyErrorMessage(error, 'Subscription failed. Please try again.'));
setStatus('error');
} finally {
submitLockRef.current = false;
if (abortRef.current === controller) abortRef.current = null;
if (mountedRef.current) setLoading(false);
}
};

return (
<div className="flex flex-col items-center max-w-5xl lg:w-full rounded-2xl md:rounded-3xl px-3 py-6 md:px-6 md:py-16 mx-2 lg:mx-auto my-16 md:my-24 border border-gray-200 relative overflow-hidden transition-all duration-500 bg-white">
  {/* Content */}
  <div className="relative z-10 w-full">
    {/* Mobile-optimized header */}
    <div className="text-center mb-3 md:mb-6 scale-in-center">
      <h2 className="text-2xl md:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#D4AF37] to-[#BFA181] mb-1.5 md:mb-3 tracking-tight">Stay Inspired</h2>
      <p className="text-gray-500 max-w-lg mx-auto px-1 md:px-4 text-xs md:text-base animate-fade-in leading-relaxed">
        Join our exclusive villa newsletter
      </p>
    </div>

    <form onSubmit={handleSubscribe} noValidate className="w-full flex flex-col items-center animate-slide-up">
      <div className="flex flex-col md:flex-row items-center justify-center gap-2 md:gap-4 mt-3 md:mt-6 w-full max-w-md">
        <input
          type="email"
          name="newsletter-email"
          autoComplete="email"
          aria-label="Email address for newsletter"
          maxLength={100}
          value={email}
          onChange={handleEmailChange}
          className="bg-gray-50 px-3 py-2 md:py-3 border border-gray-300 rounded-lg outline-none focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/20 transition-all w-full text-gray-800 placeholder-gray-400 text-xs md:text-base"
          placeholder="Enter your email"
        />
        <button
          type="submit"
          disabled={loading}
          className="flex items-center justify-center gap-1 md:gap-2 group bg-gradient-to-r from-[#D4AF37] to-[#BFA181] hover:from-[#BFA181] hover:to-[#D4AF37] px-4 md:px-6 py-2 md:py-3 rounded-lg active:scale-95 transition-all duration-300 disabled:opacity-50 font-medium text-white text-xs md:text-base w-full md:w-auto cursor-pointer"
        >
          {loading ? 'Subscribing...' : 'Subscribe'}
          {!loading && (
            <span className="transform group-hover:translate-x-1 transition-transform duration-300 ease-in-out">→</span>
          )}
        </button>
      </div>
      {message && (
        <div
          role={status === 'error' ? 'alert' : 'status'}
          className={`mt-2 md:mt-4 px-2.5 py-1.5 md:px-4 md:py-3 rounded-lg ${
          status === 'success'
            ? 'bg-amber-50 text-amber-800 border border-amber-200 animate-fade-in'
            : 'bg-red-50 text-red-700 border border-red-200 animate-fade-in'
        }`}>
          <div className="text-xs md:text-base">{message}</div>
        </div>
      )}
    </form>
    <div className="mt-4 md:mt-8 pt-3 md:pt-6 border-t border-gray-100 w-full max-w-md mx-auto animate-fade-in-delayed">
      <p className="text-gray-400 text-[9px] md:text-xs text-center">By subscribing, you agree to our Privacy Policy and consent to receive updates.</p>
    </div>
  </div>

  {/* Add the CSS animations */}
  <style>{`
    @keyframes gradient-shift {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    @keyframes float {
      0% { transform: translateY(0px); }
      50% { transform: translateY(-20px); }
      100% { transform: translateY(0px); }
    }
    @keyframes pulse-slow {
      0% { opacity: 0.2; }
      50% { opacity: 0.5; }
      100% { opacity: 0.2; }
    }
    @keyframes scale-in {
      0% { transform: scale(0.95); opacity: 0; }
      100% { transform: scale(1); opacity: 1; }
    }
    @keyframes slide-up {
      0% { transform: translateY(5px); opacity: 0; }
      100% { transform: translateY(0); opacity: 1; }
    }
    @keyframes fade-in {
      0% { opacity: 0; }
      100% { opacity: 1; }
    }
    .animate-gradient-slow {
      background-size: 200% 200%;
      animation: gradient-shift 8s ease infinite;
    }
    .animate-float-slow {
      animation: float 10s ease-in-out infinite;
    }
    .animate-pulse-slow {
      animation: pulse-slow 8s ease-in-out infinite;
    }
    .scale-in-center {
      animation: scale-in 0.7s ease-out forwards;
    }
    .animate-slide-up {
      animation: slide-up 0.7s ease-out 0.2s forwards;
      opacity: 0;
    }
    .animate-fade-in {
      animation: fade-in 1s ease-out 0.4s forwards;
      opacity: 0;
    }
    .animate-fade-in-delayed {
      animation: fade-in 1s ease-out 0.8s forwards;
      opacity: 0;
    }
  `}</style>
</div>
);
};

export default NewsLetter;
