import React, { useState, useEffect, useRef } from 'react'
import { assets } from '../assets/assets'
import { Link, useLocation } from 'react-router-dom'
import { motion as Motion, AnimatePresence } from 'framer-motion'
import { API_BASE_URL } from '../config/api'
import { fetchVillasCached, getRateLimitMessage, friendlyErrorMessage } from '../utils/apiClient'
import { useServerRecovery } from '../context/ServerStatusContext'

const Footer = () => {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [subscribeMessage, setSubscribeMessage] = useState(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const { pathname } = useLocation();
  const pathnameRef = useRef(pathname);
  const [expandedSection, setExpandedSection] = useState({
    villas: false,
    luxorInfo: false,
  });
  const [showDevelopersDropdown, setShowDevelopersDropdown] = useState(false);
  const [activeDeveloper, setActiveDeveloper] = useState(null);
  const [villasList, setVillasList] = useState([]);

  const footerAliveRef = useRef(true);
  useEffect(() => {
    footerAliveRef.current = true;
    return () => { footerAliveRef.current = false; };
  }, []);

  const fetchFooterVillas = async () => {
    try {
      const data = await fetchVillasCached();
      const list = Array.isArray(data) ? data : (data.villas || data.data || []);
      if (list.length > 0 && footerAliveRef.current) {
        setVillasList(list);
      }
    } catch {
      // Silent: slug fallback links below still work, and the global server
      // banner already informs users about the outage.
    }
  };

  useEffect(() => {
    fetchFooterVillas();
  }, []);

  useServerRecovery(() => {
    if (villasList.length === 0) fetchFooterVillas();
  });


  // Monitor screen size for responsive adjustments
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);





  // Auto-clear timer for the subscribe status. A stale timer from an earlier
  // message must never wipe a newer one (it did: a second subscribe's
  // "already subscribed" message vanished when the first timer fired).
  const subscribeTimerRef = useRef(null);
  const submitLockRef = useRef(false);
  const subscribeAbortRef = useRef(null);
  useEffect(() => () => {
    footerAliveRef.current = false;
    if (subscribeTimerRef.current) clearTimeout(subscribeTimerRef.current);
    if (subscribeAbortRef.current) subscribeAbortRef.current.abort();
  }, []);
  const showSubscribeMessage = (message, autoClear = false) => {
    if (!footerAliveRef.current) return;
    if (subscribeTimerRef.current) clearTimeout(subscribeTimerRef.current);
    setSubscribeMessage(message);
    if (autoClear) {
      subscribeTimerRef.current = setTimeout(() => {
        subscribeTimerRef.current = null;
        if (footerAliveRef.current) setSubscribeMessage(null);
      }, 3000);
    }
  };

  // The Footer stays mounted across SPA routes, so a message or timer from the
  // page the user just left must not follow them to the next one.
  useEffect(() => {
    pathnameRef.current = pathname;
    if (subscribeTimerRef.current) clearTimeout(subscribeTimerRef.current);
    subscribeTimerRef.current = null;
    setSubscribeMessage(null);
  }, [pathname]);

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    // Clear any previous messages when user starts typing again
    if (subscribeMessage) {
      if (subscribeTimerRef.current) clearTimeout(subscribeTimerRef.current);
      subscribeTimerRef.current = null;
      setSubscribeMessage(null);
    }
  };

  const handleSubscribe = async (e) => {
    e.preventDefault();
    // Double-Enter / double-click guard: disabled buttons alone do not stop a
    // programmatic or very fast second submit.
    if (submitLockRef.current || isSubmitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      showSubscribeMessage({ type: 'error', text: 'Please enter a valid email address' });
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    const startPath = pathnameRef.current;
    if (subscribeAbortRef.current) subscribeAbortRef.current.abort();
    const controller = new AbortController();
    subscribeAbortRef.current = controller;
    try {
      const response = await fetch(`${API_BASE_URL}/api/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!footerAliveRef.current) return;
      const stillHere = pathnameRef.current === startPath;
      if (response.ok) {
        if (stillHere) showSubscribeMessage({ type: 'success', text: data.message || 'Thank you for subscribing!' }, true);
        setEmail('');
      } else if (stillHere) {
        const status = response.status;
        const serverMessage = [data?.error, data?.message].find((m) => typeof m === 'string' && m.trim());
        const text = status === 429
          ? getRateLimitMessage(response, data, 'Too many attempts. Please try again later.')
          : status >= 500
            ? 'Subscription failed. Please try again.'
            : (serverMessage && serverMessage.length <= 160 ? serverMessage : 'Subscription failed. Please try again.');
        showSubscribeMessage({ type: 'error', text });
      }
    } catch (err) {
      if (!footerAliveRef.current || err?.name === 'AbortError') return;
      if (pathnameRef.current === startPath) {
        showSubscribeMessage({ type: 'error', text: friendlyErrorMessage(err, 'Subscription failed. Please try again.') });
      }
    } finally {
      submitLockRef.current = false;
      if (subscribeAbortRef.current === controller) subscribeAbortRef.current = null;
      if (footerAliveRef.current) setIsSubmitting(false);
    }
  };

  const toggleAccordion = (section) => {
    if (isMobile) {
      setExpandedSection(prev => ({
        ...prev,
        [section]: !prev[section]
      }));
    }
  };

  const toggleDevelopersDropdown = (e) => {
    if (e) e.preventDefault();
    setShowDevelopersDropdown(prev => !prev);
  };

  const handleDeveloperClick = (e, name) => {
    if (isMobile) {
      e.preventDefault();
      e.stopPropagation();
      setActiveDeveloper(prev => prev === name ? null : name);
    }
  };

  // Close developers dropdown if clicked outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showDevelopersDropdown && !event.target.closest('.developers-link-container')) {
        setShowDevelopersDropdown(false);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => {
      document.removeEventListener('click', handleClickOutside);
    };
  }, [showDevelopersDropdown]);

  return (
    <footer className='bg-[#262626] text-gray-300 pt-12 px-4 sm:px-6 md:px-16 lg:px-24 xl:px-32 relative z-0' data-component="footer">
      <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 md:gap-6 relative'>
        <div className='max-w-xs'>
          <Motion.img
            src={assets.logo}
            alt="logo"
            className='mb-6 h-10 md:h-12'
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          />
          <p className='text-sm leading-relaxed text-gray-400'>
            Discover the world's most extraordinary places to stay, from boutique hotels to luxury villas and private getaways nestled in scenic destinations across Tamil Nadu.
          </p>
          <div className='flex items-center gap-4 mt-6'>
            <Motion.a
              className='w-10 h-10 rounded-full bg-[#D4AF37] flex items-center justify-center cursor-pointer hover:bg-[#BFA181] transition-all duration-300 shadow-md hover:shadow-lg'
              href="https://www.instagram.com/luxor_holiday_home_stays?igsh=c3lndHU2ZG1rYjM="
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              aria-label="Visit our Instagram"
            >
              <img
                src={assets.instagramIcon}
                alt="instagram-icon"
                className='w-5 brightness-0 invert'
              />
            </Motion.a>
            <Motion.a
              className='w-10 h-10 rounded-full bg-[#D4AF37] flex items-center justify-center cursor-pointer hover:bg-[#BFA181] transition-all duration-300 shadow-md hover:shadow-lg'
              href="https://www.facebook.com/luxorholidayhomestays"
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              aria-label="Visit our Facebook"
            >
              <img
                src={assets.facebookIcon}
                alt="facebook-icon"
                className='w-5 brightness-0 invert'
              />
            </Motion.a>
            <Motion.a
              className='w-10 h-10 rounded-full bg-[#D4AF37] flex items-center justify-center cursor-pointer hover:bg-[#BFA181] transition-all duration-300 shadow-md hover:shadow-lg'
              href="https://wa.me/918015924647?text=Hi, I would like to know more about Luxor Holiday Home Stays"
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              aria-label="Contact us on WhatsApp"
            >
              <img
                src={assets.whatsappIcon}
                alt="whatsapp-icon"
                className='w-5 brightness-0 invert'
              />
            </Motion.a>
            <Motion.a
              className='w-10 h-10 rounded-full bg-[#D4AF37] flex items-center justify-center cursor-pointer hover:bg-[#BFA181] transition-all duration-300 shadow-md hover:shadow-lg'
              href="https://www.linkedin.com/in/luxorholidayhome-stays-137a31374/"
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              aria-label="Visit our LinkedIn"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5 brightness-0 invert"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M4.98 3.5c0 1.381-1.11 2.5-2.48 2.5s-2.48-1.119-2.48-2.5c0-1.38 1.11-2.5 2.48-2.5s2.48 1.12 2.48 2.5zm.02 4.5h-5v16h5v-16zm7.982 0h-4.968v16h4.969v-8.399c0-4.67 6.029-5.052 6.029 0v8.399h4.988v-10.131c0-7.88-8.922-7.593-11.018-3.714v-2.155z" />
              </svg>
            </Motion.a>
          </div>
        </div>

        <div>
          <div
            className={`flex items-center justify-between ${isMobile ? 'cursor-pointer' : ''}`}
            role="button"
            tabIndex={isMobile ? 0 : undefined}
            aria-expanded={expandedSection.villas}
            aria-label="Toggle villas links"
            onClick={() => toggleAccordion('villas')}
            onKeyDown={(e) => { if (isMobile && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggleAccordion('villas'); } }}
          >
            <Motion.p
              className='font-playfair text-lg font-medium text-white border-b-2 border-[#D4AF37] pb-2 inline-block'
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
            >
              OUR VILLAS
            </Motion.p>
            {isMobile && (
              <Motion.div
                initial={{ rotate: 0 }}
                animate={{ rotate: expandedSection.villas ? 180 : 0 }}
                transition={{ duration: 0.3 }}
                className="text-[#D4AF37]"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </Motion.div>
            )}
          </div>

          <AnimatePresence>
            {(!isMobile || expandedSection.villas) && (
              <Motion.ul
                className='mt-5 flex flex-col gap-3 text-sm text-gray-400'
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3 }}
              >
                {villasList.length > 0 ? (
                  villasList.slice(0, 8).map((villa, idx) => (
                    <Motion.li
                      key={villa.id || villa._id || idx}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: 0.05 * (idx + 1) }}
                    >
                      <Link
                        to={`/villa/${villa.id || villa._id}`}
                        className="hover:text-[#D4AF37] transition-colors inline-block py-1"
                      >
                        {villa.name}
                      </Link>
                    </Motion.li>
                  ))
                ) : (
                  <>
                    <Motion.li initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: 0.2 }}>
                        <Link to="/villa/amrith-palace" className="hover:text-[#D4AF37] transition-colors inline-block py-1">Amrith Palace</Link>
                    </Motion.li>
                    <Motion.li initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: 0.3 }}>
                      <Link to="/villa/ram-water-villa" className="hover:text-[#D4AF37] transition-colors inline-block py-1">Ram Water Villa</Link>
                    </Motion.li>
                    <Motion.li initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: 0.4 }}>
                      <Link to="/villa/east-coast-villa" className="hover:text-[#D4AF37] transition-colors inline-block py-1">East Coast Villa</Link>
                    </Motion.li>
                    <Motion.li initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: 0.5 }}>
                      <Link to="/villa/empire-anand-villa" className="hover:text-[#D4AF37] transition-colors inline-block py-1">Empire Anand Villa</Link>
                    </Motion.li>
                  </>
                )}
                <Motion.li
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: 0.5 }}
                >
                  <Link to="/" className="hover:text-[#D4AF37] transition-colors inline-block py-1 font-medium text-gray-300 hover:text-[#D4AF37]">View All Properties</Link>
                </Motion.li>
              </Motion.ul>
            )}
          </AnimatePresence>
        </div>

        <div>
          <div
            className={`flex items-center justify-between ${isMobile ? 'cursor-pointer' : ''}`}
            role="button"
            tabIndex={isMobile ? 0 : undefined}
            aria-expanded={expandedSection.luxorInfo}
            aria-label="Toggle Luxor Villa links"
            onClick={() => toggleAccordion('luxorInfo')}
            onKeyDown={(e) => { if (isMobile && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggleAccordion('luxorInfo'); } }}
          >
            <Motion.p
              className='font-playfair text-lg font-medium text-white border-b-2 border-[#D4AF37] pb-2 inline-block'
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
            >
              LUXOR VILLA
            </Motion.p>
            {isMobile && (
              <Motion.div
                initial={{ rotate: 0 }}
                animate={{ rotate: expandedSection.luxorInfo ? 180 : 0 }}
                transition={{ duration: 0.3 }}
                className="text-[#D4AF37]"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </Motion.div>
            )}
          </div>

          <AnimatePresence>
            {(!isMobile || expandedSection.luxorInfo) && (
              <Motion.ul
                className='mt-5 flex flex-col gap-3 text-sm text-gray-400'
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3 }}
              >
                <Motion.li
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: 0.3 }}
                >
                  <Link to="/about" className="hover:text-[#D4AF37] transition-colors inline-block py-1">About Us</Link>
                </Motion.li>
                <Motion.li
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: 0.35 }}
                >
                  <Link to="/gallery" className="hover:text-[#D4AF37] transition-colors inline-block py-1">Gallery</Link>
                </Motion.li>
                <Motion.li
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: 0.4 }}
                >
                  <Link to="/contact" className="hover:text-[#D4AF37] transition-colors inline-block py-1">Contact Us</Link>
                </Motion.li>
                <Motion.li
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: 0.5 }}
                >
                  <Link to="/my-bookings" className="hover:text-[#D4AF37] transition-colors inline-block py-1">My Bookings</Link>
                </Motion.li>
                <Motion.li
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: 0.7 }}
                >
                  <Link to="/reviews" className="hover:text-[#D4AF37] transition-colors inline-block py-1">Guest Reviews</Link>
                </Motion.li>
              </Motion.ul>
            )}
          </AnimatePresence>
        </div>

        <div className='max-w-80'>
          <Motion.p
            className='font-playfair text-lg font-medium text-white border-b-2 border-[#D4AF37] pb-2 inline-block'
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            STAY UPDATED
          </Motion.p>
          <Motion.p
            className='mt-5 text-sm leading-relaxed text-gray-400'
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.4 }}
          >
            Subscribe to our newsletter for exclusive offers, travel inspiration, and updates on our newest luxury properties.
          </Motion.p>
          <Motion.form
            className='relative flex flex-col sm:flex-row items-center mt-5 mb-6 sm:mb-0'
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.5 }}
            onSubmit={handleSubscribe}
          >
            <div className="relative w-full">
              <input
                type="text"
                inputMode="email"
                name="newsletter-email"
                autoComplete="email"
                aria-label="Email address for newsletter"
                maxLength={100}
                className='bg-white/10 text-white placeholder-gray-400 rounded-l-full sm:rounded-l-full rounded-full border border-white/20 h-11 px-4 outline-none focus:border-[#D4AF37] transition-colors w-full'
                placeholder='Your email address'
                value={email}
                onChange={handleEmailChange}
              />
            </div>
            <button
              type="submit"
              aria-label="Subscribe to newsletter"
              className='flex items-center justify-center bg-[#D4AF37] h-11 px-5 sm:rounded-r-full rounded-full hover:bg-[#BFA181] transition-colors mt-3 sm:mt-0 sm:w-auto w-full cursor-pointer'
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              ) : (
                <>
                  <span className="text-white text-sm font-medium mr-1">Subscribe</span>
                  <img src={assets.arrowIcon} alt="arrow-icon" className='w-3.5 invert' />
                </>
              )}
            </button>
            {subscribeMessage && (
              <p className={`mt-2 w-full text-xs sm:absolute sm:-bottom-6 sm:left-0 ${subscribeMessage.type === 'error' ? 'text-red-400' : 'text-green-400'}`} role="status">
                {subscribeMessage.text}
              </p>
            )}
          </Motion.form>
        </div>
      </div>

      <Motion.div
        className="mt-12 pt-6 border-t border-white/10"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.6 }}
      >
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex flex-col sm:flex-row items-center sm:items-start">
            <span className="text-[#D4AF37] font-medium mr-0 sm:mr-3 mb-2 sm:mb-0">Contact Us:</span>
            <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-6">
              <a href="tel:+918015924647" className="text-gray-300 hover:text-[#D4AF37] transition-colors flex items-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1 text-[#D4AF37]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
                +91 8015924647
              </a>
              <a href="mailto:luxorholidayhomestays@gmail.com" className="text-gray-300 hover:text-[#D4AF37] transition-colors flex items-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1 text-[#D4AF37]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                luxorholidayhomestays@gmail.com
              </a>
            </div>
          </div>

          <div className="mt-4 md:mt-0">
            <Link to="/" className="inline-flex items-center bg-gradient-to-r from-[#D4AF37] to-[#BFA181] hover:from-[#BFA181] hover:to-[#D4AF37] text-white transition-all duration-300 px-6 py-2.5 rounded-full text-sm shadow-md hover:shadow-lg">
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Check Availability
            </Link>
          </div>
        </div>
      </Motion.div>

      <Motion.hr
        className='border-white/10 mt-8'
        initial={{ opacity: 0, width: "0%" }}
        animate={{ opacity: 1, width: "100%" }}
        transition={{ duration: 0.8, delay: 0.7 }}
      />

      <Motion.div
        className='flex flex-col md:flex-row gap-4 items-center justify-between py-6 text-gray-400'
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.8 }}
      >
        <p className="text-sm text-center md:text-left">
          {new Date().getFullYear()} <span className="font-medium text-[#D4AF37]">Luxor Holiday Home Stays</span>. All rights reserved.
        </p>
        <ul className='flex flex-wrap items-center justify-center md:justify-end gap-4 md:gap-6'>
          <li>
            <Link
              to="/privacy"
              className="text-sm text-gray-400 hover:text-[#D4AF37] transition-colors relative group"
            >
              Privacy Policy
              <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-[#D4AF37] transition-all duration-300 group-hover:w-full"></span>
            </Link>
          </li>
          <li>
            <Link
              to="/terms"
              className="text-sm text-gray-400 hover:text-[#D4AF37] transition-colors relative group"
            >
              Terms & Conditions
              <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-[#D4AF37] transition-all duration-300 group-hover:w-full"></span>
            </Link>
          </li>
          <li className="relative group developers-link-container">
            <button
              type="button"
              aria-expanded={showDevelopersDropdown}
              aria-haspopup="true"
              aria-label="Developers"
              className="text-sm text-gray-400 hover:text-[#D4AF37] transition-colors relative group cursor-pointer bg-transparent"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleDevelopersDropdown(e);
              }}
            >
              Developers
              <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-[#D4AF37] transition-all duration-300 group-hover:w-full"></span>
            </button>

            {/* Developer names tooltip/dropdown - Mobile optimization */}
            <div
              className={`absolute ${isMobile ? 'bottom-[calc(100%+10px)]' : 'bottom-full'} right-0 left-auto mb-2 w-64
                ${showDevelopersDropdown ? 'opacity-100 visible' : 'opacity-0 invisible'}
                ${!isMobile ? 'group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible' : ''}
                transition-all duration-300 z-[100]`}
            >
              <div className="bg-[#242424] rounded-md shadow-xl p-3 border border-white/10 text-white">
                <div className="flex flex-col space-y-3">
                  <div className="text-center">
                    <p className="text-[#D4AF37] font-medium text-xs">Our Development Team</p>
                    <hr className="my-1 border-white/10" />
                  </div>

                  {/* Ramji B */}
                  <div className="relative group/dev">
                    <div
                      className="text-xs text-gray-300 hover:text-[#D4AF37] transition-colors flex items-center cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-expanded={activeDeveloper === 'ramji'}
                      aria-label="Ramji B contact info"
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleDeveloperClick(e, 'ramji'); } }}
                      onClick={(e) => handleDeveloperClick(e, 'ramji')}
                    >
                      <span className="w-2 h-2 bg-[#D4AF37] rounded-full mr-2"></span>
                      Ramji B - Full Stack Developer
                    </div>

                    {/* Contact info on hover/tap */}
                    <div
                      className={`absolute ${isMobile ? 'top-full left-0 mt-1' : 'right-full top-0 mr-2'} w-52
                        ${isMobile
                          ? (activeDeveloper === 'ramji' ? 'opacity-100 visible' : 'opacity-0 invisible')
                          : 'opacity-0 invisible group-hover/dev:opacity-100 group-hover/dev:visible group-focus-within/dev:opacity-100 group-focus-within/dev:visible'}
                        transition-all duration-200 bg-[#242424] rounded-md shadow-xl p-2 border border-white/10 z-20`}
                    >
                      <div className="flex flex-col space-y-1.5">
                        <a
                          href="https://www.linkedin.com/in/ramji-b-613539308"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-amber-400 hover:underline flex items-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <svg className="w-3 h-3 mr-1.5" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M4.98 3.5c0 1.381-1.11 2.5-2.48 2.5s-2.48-1.119-2.48-2.5c0-1.38 1.11-2.5 2.48-2.5s2.48 1.12 2.48 2.5zm.02 4.5h-5v16h5v-16zm7.982 0h-4.968v16h4.969v-8.399c0-4.67 6.029-5.052 6.029 0v8.399h4.988v-10.131c0-7.88-8.922-7.593-11.018-3.714v-2.155z" />
                          </svg>
                          LinkedIn Profile
                        </a>
                        <a
                          href="mailto:luxorholidayhomestays@gmail.com"
                          className="text-xs text-gray-400 hover:text-[#D4AF37] flex items-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <svg className="w-3 h-3 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                          luxorholidayhomestays@gmail.com
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Arun A */}
                  <div className="relative group/dev">
                    <div
                      className="text-xs text-gray-300 hover:text-[#D4AF37] transition-colors flex items-center cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-expanded={activeDeveloper === 'arun'}
                      aria-label="Arun A contact info"
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleDeveloperClick(e, 'arun'); } }}
                      onClick={(e) => handleDeveloperClick(e, 'arun')}
                    >
                      <span className="w-2 h-2 bg-[#D4AF37] rounded-full mr-2"></span>
                      Arun A - MERN Stack Developer
                    </div>

                    {/* Contact info on hover/tap */}
                    <div
                      className={`absolute ${isMobile ? 'top-full left-0 mt-1' : 'right-full top-0 mr-2'} w-52
                        ${isMobile
                          ? (activeDeveloper === 'arun' ? 'opacity-100 visible' : 'opacity-0 invisible')
                          : 'opacity-0 invisible group-hover/dev:opacity-100 group-hover/dev:visible group-focus-within/dev:opacity-100 group-focus-within/dev:visible'}
                        transition-all duration-200 bg-[#242424] rounded-md shadow-xl p-2 border border-white/10 z-20`}
                    >
                      <div className="flex flex-col space-y-1.5">
                        <a
                          href="https://www.linkedin.com/in/arun-a-25b6a5289"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-amber-400 hover:underline flex items-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <svg className="w-3 h-3 mr-1.5" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M4.98 3.5c0 1.381-1.11 2.5-2.48 2.5s-2.48-1.119-2.48-2.5c0-1.38 1.11-2.5 2.48-2.5s2.48 1.12 2.48 2.5zm.02 4.5h-5v16h5v-16zm7.982 0h-4.968v16h4.969v-8.399c0-4.67 6.029-5.052 6.029 0v8.399h4.988v-10.131c0-7.88-8.922-7.593-11.018-3.714v-2.155z" />
                          </svg>
                          LinkedIn Profile
                        </a>
                        <a
                          href="mailto:luxorholidayhomestays@gmail.com"
                          className="text-xs text-gray-400 hover:text-[#D4AF37] flex items-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <svg className="w-3 h-3 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                          luxorholidayhomestays@gmail.com
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Aravinth Rajan K */}
                  <div className="relative group/dev">
                    <div
                      className="text-xs text-gray-300 hover:text-[#D4AF37] transition-colors flex items-center cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-expanded={activeDeveloper === 'aravinth'}
                      aria-label="Aravinth Rajan K contact info"
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleDeveloperClick(e, 'aravinth'); } }}
                      onClick={(e) => handleDeveloperClick(e, 'aravinth')}
                    >
                      <span className="w-2 h-2 bg-[#D4AF37] rounded-full mr-2"></span>
                      Aravinth Rajan K - Frontend Developer
                    </div>

                    {/* Contact info on hover/tap */}
                    <div
                      className={`absolute ${isMobile ? 'top-full left-0 mt-1' : 'right-full top-0 mr-2'} w-52
                        ${isMobile
                          ? (activeDeveloper === 'aravinth' ? 'opacity-100 visible' : 'opacity-0 invisible')
                          : 'opacity-0 invisible group-hover/dev:opacity-100 group-hover/dev:visible group-focus-within/dev:opacity-100 group-focus-within/dev:visible'}
                        transition-all duration-200 bg-[#242424] rounded-md shadow-xl p-2 border border-white/10 z-20`}
                    >
                      <div className="flex flex-col space-y-1.5">
                        <a
                          href="https://www.linkedin.com/in/aravinthrajan-k-819664290"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-amber-400 hover:underline flex items-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <svg className="w-3 h-3 mr-1.5" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M4.98 3.5c0 1.381-1.11 2.5-2.48 2.5s-2.48-1.119-2.48-2.5c0-1.38 1.11-2.5 2.48-2.5s2.48 1.12 2.48 2.5zm.02 4.5h-5v16h5v-16zm7.982 0h-4.968v16h4.969v-8.399c0-4.67 6.029-5.052 6.029 0v8.399h4.988v-10.131c0-7.88-8.922-7.593-11.018-3.714v-2.155z" />
                          </svg>
                          LinkedIn Profile
                        </a>
                        <a
                          href="mailto:luxorholidayhomestays@gmail.com"
                          className="text-xs text-gray-400 hover:text-[#D4AF37] flex items-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <svg className="w-3 h-3 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                          luxorholidayhomestays@gmail.com
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="absolute -bottom-2 left-1/2 transform -translate-x-1/2 w-4 h-4 bg-[#242424] rotate-45 border-r border-b border-white/10"></div>
              </div>
            </div>
          </li>
          <li>
            <a
              href="/sitemap.xml"
              className="text-sm text-gray-400 hover:text-[#D4AF37] transition-colors relative group"
            >
              Sitemap
              <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-[#D4AF37] transition-all duration-300 group-hover:w-full"></span>
            </a>
          </li>
        </ul>
      </Motion.div>
    </footer>
  )
}

export default Footer
