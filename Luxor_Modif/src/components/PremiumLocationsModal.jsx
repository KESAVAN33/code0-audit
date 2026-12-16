import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaMapMarkerAlt, FaTimes, FaBuilding, FaInfoCircle, FaStar } from 'react-icons/fa';
import { MdLocationOn, MdLocationCity, MdBeachAccess, MdLocalActivity } from 'react-icons/md';
import { fetchVillasCached } from '../utils/apiClient';
import { withCoverFirst, storageThumbUrl } from '../utils/villaImageUtils';

// Add style to hide scrollbar across browsers
const hideScrollbarStyles = {
  // For webkit browsers (Chrome, Safari)
  "::-webkit-scrollbar": {
    display: "none",
  },
  // For Firefox
  scrollbarWidth: "none",
  // For IE/Edge
  msOverflowStyle: "none",
};

const PremiumLocationsModal = ({ isOpen, onClose, navigate, clickPosition = null }) => {
  // State to track which location is active
  const [activeLocation, setActiveLocation] = useState('Chennai');
  
  // Reference to the modal content for scrolling
  const modalContentRef = useRef(null);
  
  // For mobile detection
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  
  // Check for mobile screen size
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Effect to handle body scroll lock and positioning
  useEffect(() => {
    if (isOpen) {
      // Lock scrolling on body when modal is open
      document.body.style.overflow = 'hidden';
      
      // Force scroll to top immediately for consistent positioning
      window.scrollTo({
        top: 0,
        behavior: 'auto' // Use 'auto' for immediate scroll without animation
      });
      
      // For desktop, apply a class to body for better positioning
      document.body.classList.add('premium-modal-open');
      
      // For mobile specific handling
      if (window.innerWidth < 768) {
        document.body.classList.add('premium-modal-open-mobile');
      }
      
      // Add inline styles to ensure modal is at the top
      const scrollY = window.scrollY;
      document.body.style.position = 'fixed';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = '100%';
    } else {
      // Restore scrolling when modal is closed
      document.body.style.overflow = '';
      document.body.classList.remove('premium-modal-open');
      document.body.classList.remove('premium-modal-open-mobile');
      
      // Restore scroll position
      const storedScrollY = parseInt(document.body.style.top) * -1 || 0;
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      
      // Use requestAnimationFrame to ensure restoration happens after DOM updates
      requestAnimationFrame(() => {
        window.scrollTo(0, storedScrollY);
      });
    }
    
    return () => {
      document.body.style.overflow = '';
      document.body.classList.remove('premium-modal-open');
      document.body.classList.remove('premium-modal-open-mobile');
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
    };
  }, [isOpen]);

  // Location tabs are derived from live villa data: counts are real and
  // cities with no villas are never offered. Known-city marketing copy is
  // kept; unknown cities get a generic blurb and no fabricated attractions.
  const KNOWN_CITY_COPY = {
    Chennai: {
      description: "Experience the perfect blend of traditional charm and modern luxury in Chennai. Our premium villas in this vibrant coastal city offer stunning sea views, private pools, and easy access to both cultural landmarks and pristine beaches.",
      attractions: [
        "Marina Beach - The second-longest urban beach in the world",
        "Kapaleeshwarar Temple - Ancient Dravidian architecture",
        "DakshinaChitra Museum - Cultural heritage center",
        "ECR (East Coast Road) - Scenic coastal drive"
      ],
      villaTypes: "Beachfront, Garden View, City View"
    },
    Pondicherry: {
      description: "Discover the French colonial charm of Pondicherry through our exquisite villas. Located in serene neighborhoods, our properties combine French architectural elegance with Indian warmth, creating unique spaces perfect for a tranquil getaway.",
      attractions: [
        "Promenade Beach - Scenic 1.5km stretch along Bay of Bengal",
        "Auroville - Experimental township with the iconic Matrimandir",
        "French Quarter - Colonial buildings and charming streets",
        "Paradise Beach - Pristine secluded beach"
      ],
      villaTypes: "Heritage Design, Waterfront, Colonial Style"
    }
  };

  const [cityData, setCityData] = useState(null); // { [city]: {count, mainImage, description, attractions, villaTypes} }

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetchVillasCached(true)
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : (data.villas || data.data || []);
        const grouped = {};
        for (const v of list) {
          const city = (v.location || "").split(",").pop().trim();
          if (!city) continue;
          if (!grouped[city]) {
            const known = KNOWN_CITY_COPY[city] || {};
            grouped[city] = {
              count: 0,
              mainImage: null,
              description: known.description || `Experience our handpicked villas in ${city}, with premium amenities and private spaces crafted for your getaway.`,
              attractions: known.attractions || [],
              villaTypes: known.villaTypes || "",
            };
          }
          grouped[city].count += 1;
          if (!grouped[city].mainImage) {
            const imgs = withCoverFirst(Array.isArray(v.images) ? v.images : [], v.mainImage);
            grouped[city].mainImage = imgs[0] ? storageThumbUrl(imgs[0]) : null;
          }
        }
        setCityData(grouped);
        const cities = Object.keys(grouped);
        if (cities.length && !cities.includes(activeLocation)) setActiveLocation(cities[0]);
      })
      .catch(() => { if (!cancelled) setCityData({}); });
    return () => { cancelled = true; };
    // activeLocation is intentionally read once per open (see effect body)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const active = cityData?.[activeLocation] || null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Premium Locations"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overflow-x-hidden bg-black/70 backdrop-blur-sm"
          style={{ 
            paddingTop: 0,
            alignItems: 'flex-start' 
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="relative m-4 max-w-4xl w-full"
            ref={modalContentRef}
            initial={{ scale: 0.9, y: -100, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.9, y: -50, opacity: 0 }}
            transition={{ type: "spring", damping: 20, stiffness: 300, velocity: 2 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative rounded-2xl overflow-hidden border border-[#D4AF37]/30 bg-gradient-to-b from-black/90 to-black/95 shadow-[0_0_40px_rgba(212,175,55,0.2)]">
              {/* Header with close button */}
              <div className="flex items-center justify-between p-4 sm:p-6 border-b border-[#D4AF37]/20">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold luxury-gold-bg">Premium Locations</h2>
                  <p className="text-[#D4AF37]/80 text-sm">Explore our exclusive villa collections</p>
                </div>
                <button 
                  onClick={onClose}
                  className="rounded-full p-2 bg-black/40 text-[#D4AF37] hover:bg-[#D4AF37]/20 transition-colors"
                  aria-label="Close modal"
                >
                  <FaTimes className="w-5 h-5" />
                </button>
              </div>

              {/* Location selector */}
              <div className="flex p-4 gap-3 border-b border-[#D4AF37]/20">
                {Object.keys(cityData || {}).map(location => (
                  <button
                    key={location}
                    onClick={() => setActiveLocation(location)}
                    className={`px-4 py-2 rounded-full transition-all ${
                      activeLocation === location
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#BFA181] text-black font-bold shadow-lg'
                        : 'bg-black/30 text-[#D4AF37] border border-[#D4AF37]/30 hover:bg-[#D4AF37]/10'
                    }`}
                  >
                    <div className="flex items-center">
                      <MdLocationOn className="mr-2" />
                      {location}
                    </div>
                  </button>
                ))}
              </div>

              {/* Location Image at the Top */}
              <div className="relative w-full h-48 sm:h-64 overflow-hidden">
                <img 
                  src={active?.mainImage || "/placeholder.svg"}
                  loading="lazy"
                  decoding="async" 
                  alt={`${activeLocation} Featured`} 
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent flex items-end">
                  <div className="p-4 sm:p-6 w-full">
                    <h2 className="text-2xl sm:text-3xl font-bold text-white drop-shadow-lg">
                      {activeLocation}
                      <span className="block text-sm font-normal text-[#D4AF37] mt-1">
                        {active?.count ?? 0} Luxury Villa{(active?.count ?? 0) === 1 ? "" : "s"} Available
                      </span>
                    </h2>
                  </div>
                </div>
              </div>

              {/* Main content area with scroll - hiding scrollbars completely */}
              <div 
                className="p-4 sm:p-6 max-h-[50vh] sm:max-h-[60vh] overflow-y-auto"
                style={{ 
                  overflowY: 'auto',
                  ...hideScrollbarStyles
                }}
              >
                <div className="space-y-6">
                  {cityData === null && (
                    <p className="text-gray-400 text-sm">Loading locations…</p>
                  )}
                  {cityData && Object.keys(cityData).length === 0 && (
                    <p className="text-gray-400 text-sm">Locations are unavailable right now. Please try again in a moment.</p>
                  )}

                  {/* Location description */}
                  <div className="bg-black/30 rounded-xl p-4 border border-[#D4AF37]/20">
                    <div className="flex items-start gap-3">
                      <div className="bg-[#D4AF37]/20 p-2 rounded-full shrink-0">
                        <FaMapMarkerAlt className="text-[#D4AF37] h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-white mb-2">About {activeLocation}</h3>
                        <p className="text-gray-300">
                          {active?.description || ""}
                        </p>
                      </div>
                    </div>
                  </div>

{active?.attractions?.length > 0 && (
                  <div className="bg-black/30 rounded-xl p-4 border border-[#D4AF37]/20">
                    <div className="flex items-start gap-3">
                      <div className="bg-[#D4AF37]/20 p-2 rounded-full shrink-0">
                        <MdLocalActivity className="text-[#D4AF37] h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-white mb-2">Top Attractions</h3>
                        <ul className="space-y-2">
                          {(active?.attractions || []).map((attraction, index) => (
                            <li key={index} className="flex items-start gap-2">
                              <span className="text-[#D4AF37] mt-1">•</span>
                              <span className="text-gray-300">{attraction}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                  )}

{active?.villaTypes && (
                  <div className="bg-black/30 rounded-xl p-4 border border-[#D4AF37]/20">
                    <div className="flex items-start gap-3">
                      <div className="bg-[#D4AF37]/20 p-2 rounded-full shrink-0">
                        <MdBeachAccess className="text-[#D4AF37] h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-white mb-2">Villa Types</h3>
                        <p className="text-gray-300">
                          {active?.villaTypes || ""}
                        </p>
                      </div>
                    </div>
                  </div>
                  )}

                  {/* Browse Villas Button */}
                  <motion.button
                    disabled={!active}
                    className="w-full py-4 bg-gradient-to-r from-[#D4AF37] to-[#BFA181] text-black font-bold rounded-lg shadow-xl flex items-center justify-center space-x-2 disabled:opacity-40 disabled:pointer-events-none"
                    whileHover={{ scale: 1.02, boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.3), 0 0 15px -5px rgba(212, 175, 55, 0.6)" }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      // Close modal and navigate to search results with location filter
                      onClose();
                      if (navigate) {
                        // Use React Router navigation if available
                        navigate(`/search-results?location=${encodeURIComponent(activeLocation)}`);
                      } else {
                        // Fallback to window.location
                        window.location.href = `/search-results?location=${encodeURIComponent(activeLocation)}`;
                      }
                    }}
                  >
                    <FaBuilding className="h-5 w-5" />
                    <span>Browse {activeLocation} Villas</span>
                  </motion.button>
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-[#D4AF37]/20 flex justify-between items-center">
                <span className="text-xs text-[#D4AF37]/70 flex items-center">
                  <FaInfoCircle className="mr-1 h-3 w-3" />
                  All villas feature premium amenities & services
                </span>
                <button 
                  onClick={onClose}
                  className="px-4 py-1.5 bg-gradient-to-r from-[#D4AF37] to-[#BFA181] text-black rounded-full text-sm font-medium hover:shadow-lg hover:shadow-[#D4AF37]/20 transition-all"
                >
                  Close
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default PremiumLocationsModal;
