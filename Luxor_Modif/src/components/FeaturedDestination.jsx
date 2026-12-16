import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronLeft, ChevronRight, MapPin, Star, Heart, MoveHorizontal } from 'lucide-react'
import { withCoverFirst, storageThumbUrl } from '../utils/villaImageUtils'
import { api, fetchVillasCached } from '../utils/apiClient'
import { fetchAllActiveOffers, lowestOfferAmountForDate } from '../utils/offersApi'
import { useServerRecovery } from '../context/ServerStatusContext'
import { useAuth } from '../context/AuthContext'
import { useNavigate } from "react-router-dom"
import { toast } from "../utils/toast"

// Import villa image collections
// Amrith Palace Images
import AP1 from "/AmrithPalace/AP1.jpg"
import AP2 from "/AmrithPalace/AP2.jpg"
import AP3 from "/AmrithPalace/AP3.jpg"
import AP4 from "/AmrithPalace/AP4.jpg"
import AP5 from "/AmrithPalace/AP5.jpg"
import AP6 from "/AmrithPalace/AP6.jpg"
import AP7 from "/AmrithPalace/AP7.jpg"
import AP8 from "/AmrithPalace/AP8.jpg"
import AP9 from "/AmrithPalace/AP9.jpg"
import AP10 from "/AmrithPalace/AP10.jpg"
import AP11 from "/AmrithPalace/AP11.jpg"
import AP12 from "/AmrithPalace/AP12.jpg"
import AP13 from "/AmrithPalace/AP13.jpg"
import AP14 from "/AmrithPalace/AP14.jpg"
import AP15 from "/AmrithPalace/AP15.jpg"
import AP16 from "/AmrithPalace/AP16.jpg"
import AP17 from "/AmrithPalace/AP17.jpg"
import AP18 from "/AmrithPalace/AP18.jpg"
import AP19 from "/AmrithPalace/AP19.jpg"
import AP20 from "/AmrithPalace/AP20.jpg"
import AP21 from "/AmrithPalace/AP21.jpg"
import AP22 from "/AmrithPalace/AP22.jpg"
import AP23 from "/AmrithPalace/AP23.jpg"
import AP24 from "/AmrithPalace/AP24.jpg"
import AP25 from "/AmrithPalace/AP25.jpg"
import AP26 from "/AmrithPalace/AP26.jpg"
import AP27 from "/AmrithPalace/AP27.jpg"
import AP28 from "/AmrithPalace/AP28.jpg"
import AP29 from "/AmrithPalace/AP29.jpg"
import AP30 from "/AmrithPalace/AP30.jpg"

// East Coast Villa Images
import EC1 from "/eastcoastvilla/EC1.jpg"
import EC2 from "/eastcoastvilla/EC2.jpg"
import EC3 from "/eastcoastvilla/EC3.jpg"
import EC4 from "/eastcoastvilla/EC4.jpg"
import EC5 from "/eastcoastvilla/EC5.jpg"
import EC6 from "/eastcoastvilla/EC6.jpg"
import EC7 from "/eastcoastvilla/EC7.jpg"
import EC8 from "/eastcoastvilla/EC8.jpg"
import EC9 from "/eastcoastvilla/EC9.jpg"
import EC10 from "/eastcoastvilla/EC10.jpg"
import EC11 from "/eastcoastvilla/EC11.jpg"
import EC12 from "/eastcoastvilla/EC12.jpg"
import EC13 from "/eastcoastvilla/EC13.jpg"
import EC14 from "/eastcoastvilla/EC14.jpg"
import EC15 from "/eastcoastvilla/EC15.jpg"

// Empire Anand Villa Samudra Images
import anandvilla1 from "/empireanandvillasamudra/anandvilla1.jpg"
import anandvilla2 from "/empireanandvillasamudra/anandvilla2.jpg"
import anandvilla3 from "/empireanandvillasamudra/anandvilla3.jpg"
import anandvilla4 from "/empireanandvillasamudra/anandvilla4.jpg"
import anandvilla5 from "/empireanandvillasamudra/anandvilla5.jpg"
import anandvilla6 from "/empireanandvillasamudra/anandvilla6.jpg"
import anandvilla7 from "/empireanandvillasamudra/anandvilla7.jpg"
import anandvilla8 from "/empireanandvillasamudra/anandvilla8.jpg"
import anandvilla9 from "/empireanandvillasamudra/anandvilla9.jpg"
import anandvilla10 from "/empireanandvillasamudra/anandvilla10.jpg"
import anandvilla11 from "/empireanandvillasamudra/anandvilla11.jpg"
import anandvilla12 from "/empireanandvillasamudra/anandvilla12.jpg"
import anandvilla13 from "/empireanandvillasamudra/anandvilla13.jpg"
import anandvilla14 from "/empireanandvillasamudra/anandvilla14.jpg"
import anandvilla15 from "/empireanandvillasamudra/anandvilla15.jpg"
import anandvilla16 from "/empireanandvillasamudra/anandvilla16.jpg"

// Ram Water Villa Images
import RW1 from "/ramwatervilla/RW1.jpg"
import RW2 from "/ramwatervilla/RW2.jpg"
import RW3 from "/ramwatervilla/RW3.jpg"
import RW4 from "/ramwatervilla/RW4.jpg"
import RW5 from "/ramwatervilla/RW5.jpg"
import RW6 from "/ramwatervilla/RW6.jpg"
import RW7 from "/ramwatervilla/RW7.jpg"
import RW8 from "/ramwatervilla/RW8.jpg"
import RW9 from "/ramwatervilla/RW9.jpg"
import RW10 from "/ramwatervilla/RW10.jpg"
import RW11 from "/ramwatervilla/RW11.jpg"
import RW13 from "/ramwatervilla/RW13.jpg"
import RW14 from "/ramwatervilla/RW14.jpg"
import RW15 from "/ramwatervilla/RW15.jpg"
import RW16 from "/ramwatervilla/RW16.jpg"
import RW17 from "/ramwatervilla/RW17.jpg"
import RW18 from "/ramwatervilla/RW18.jpg"
import RW19 from "/ramwatervilla/RW19.jpg"

// LavishVilla 1 (22 images)
import lvone1 from "/LavishVilla 1/lvone1.jpg";
import lvone2 from "/LavishVilla 1/lvone2.jpg";
import lvone3 from "/LavishVilla 1/lvone3.jpg";
import lvone4 from "/LavishVilla 1/lvone4.jpg";
import lvone5 from "/LavishVilla 1/lvone5.jpg";
import lvone6 from "/LavishVilla 1/lvone6.jpg";
import lvone7 from "/LavishVilla 1/lvone7.jpg";
import lvone8 from "/LavishVilla 1/lvone8.jpg";
import lvone9 from "/LavishVilla 1/lvone9.jpg";
import lvone10 from "/LavishVilla 1/lvone10.jpg";
import lvone11 from "/LavishVilla 1/lvone11.jpg";
import lvone12 from "/LavishVilla 1/lvone12.jpg";
import lvone13 from "/LavishVilla 1/lvone13.jpg";
import lvone14 from "/LavishVilla 1/lvone14.jpg";
import lvone15 from "/LavishVilla 1/lvone15.jpg";
import lvone16 from "/LavishVilla 1/lvone16.jpg";
import lvone17 from "/LavishVilla 1/lvone17.jpg";
import lvone18 from "/LavishVilla 1/lvone18.jpg";
import lvone19 from "/LavishVilla 1/lvone19.jpg";
import lvone20 from "/LavishVilla 1/lvone20.jpg";
import lvone21 from "/LavishVilla 1/lvone21.jpg";
import lvone22 from "/LavishVilla 1/lvone22.jpg";

// LavishVilla 2 (22 images)
import lvtwo1 from "/LavishVilla 2/lvtwo1.jpg";
import lvtwo2 from "/LavishVilla 2/lvtwo2.jpg";
import lvtwo3 from "/LavishVilla 2/lvtwo3.jpg";
import lvtwo4 from "/LavishVilla 2/lvtwo4.jpg";
import lvtwo5 from "/LavishVilla 2/lvtwo5.jpg";
import lvtwo6 from "/LavishVilla 2/lvtwo6.jpg";
import lvtwo7 from "/LavishVilla 2/lvtwo7.jpg";
import lvtwo8 from "/LavishVilla 2/lvtwo8.jpg";
import lvtwo9 from "/LavishVilla 2/lvtwo9.jpg";
import lvtwo10 from "/LavishVilla 2/lvtwo10.jpg";
import lvtwo11 from "/LavishVilla 2/lvtwo11.jpg";
import lvtwo12 from "/LavishVilla 2/lvtwo12.jpg";
import lvtwo13 from "/LavishVilla 2/lvtwo13.jpg";
import lvtwo14 from "/LavishVilla 2/lvtwo14.jpg";
import lvtwo15 from "/LavishVilla 2/lvtwo15.jpg";
import lvtwo16 from "/LavishVilla 2/lvtwo16.jpg";
import lvtwo17 from "/LavishVilla 2/lvtwo17.jpg";
import lvtwo18 from "/LavishVilla 2/lvtwo18.jpg";
import lvtwo19 from "/LavishVilla 2/lvtwo19.jpg";
import lvtwo20 from "/LavishVilla 2/lvtwo20.jpg";
import lvtwo21 from "/LavishVilla 2/lvtwo21.jpg";
import lvtwo22 from "/LavishVilla 2/lvtwo22.jpg";

// LavishVilla 3 (18 images)
import lvthree1 from "/LavishVilla 3/lvthree1.jpg";
import lvthree2 from "/LavishVilla 3/lvthree2.jpg";
import lvthree3 from "/LavishVilla 3/lvthree3.jpg";
import lvthree4 from "/LavishVilla 3/lvthree4.jpg";
import lvthree5 from "/LavishVilla 3/lvthree5.jpg";
import lvthree6 from "/LavishVilla 3/lvthree6.jpg";
import lvthree7 from "/LavishVilla 3/lvthree7.jpg";
import lvthree8 from "/LavishVilla 3/lvthree8.jpg";
import lvthree9 from "/LavishVilla 3/lvthree9.jpg";
import lvthree10 from "/LavishVilla 3/lvthree10.jpg";
import lvthree11 from "/LavishVilla 3/llvthree11.jpg";
import lvthree12 from "/LavishVilla 3/lvthree12.jpg";
import lvthree13 from "/LavishVilla 3/lvthree13.jpg";
import lvthree14 from "/LavishVilla 3/lvthree14.jpg";
import lvthree15 from "/LavishVilla 3/lvthree15.jpg";
import lvthree16 from "/LavishVilla 3/lvthree16.jpg";
import lvthree17 from "/LavishVilla 3/lvthree17.jpg";
import lvthree18 from "/LavishVilla 3/lvthree18.jpg";

// Opal Villa Images
import opal1 from "/opal/opal1.jpg";
import opal2 from "/opal/opal2.jpg";
import opal3 from "/opal/opal3.jpg";
import opal4 from "/opal/opal4.jpg";
import opal5 from "/opal/opal5.jpg";
import opal6 from "/opal/opal6.jpg";
import opal7 from "/opal/opal7.jpg";
import opal8 from "/opal/opal8.jpg";
import opal9 from "/opal/opal9.jpg";
import opal10 from "/opal/opal10.jpg";
import opal11 from "/opal/opal11.jpg";
import opal12 from "/opal/opal12.jpg";
import opal13 from "/opal/opal13.jpg";
import opal14 from "/opal/opal14.jpg";
import opal15 from "/opal/opal15.jpg";
import opal16 from "/opal/opal16.jpg";
import opal17 from "/opal/opal17.jpg";
import opal18 from "/opal/opal18.jpg";
import opal19 from "/opal/opal19.jpg";
import opal20 from "/opal/opal20.jpg";
import opal21 from "/opal/opal21.jpg";
import opal22 from "/opal/opal22.jpg";

// Create villa image collections object
const villaImageCollections = {
  "Amrith Palace": [
    AP8, AP2, AP3, AP4, AP5, AP6, AP7, AP1, AP9, AP10,
    AP11, AP12, AP13, AP14, AP15, AP16, AP17, AP18, AP19, AP20,
    AP21, AP22, AP23, AP24, AP25, AP26, AP27, AP28, AP29, AP30
  ],
  "East Coast Villa": [
    EC1, EC2, EC3, EC4, EC5, EC6, EC7, EC8, EC9, EC10,
    EC11, EC12, EC13, EC14, EC15
  ],
  "Ram Water Villa": [
    RW19, RW2, RW3, RW4, RW5, RW6, RW7, RW8, RW9, RW10,
    RW11, RW13, RW14, RW15, RW16, RW17, RW18, RW1
  ],
  "Empire Anand Villa Samudra": [
    anandvilla1, anandvilla2, anandvilla3, anandvilla4, anandvilla5, anandvilla6, anandvilla7, anandvilla8,
    anandvilla9, anandvilla10, anandvilla11, anandvilla12, anandvilla13, anandvilla14, anandvilla15, anandvilla16
  ],
  "Lavish Villa I": [
    lvone18, lvone2, lvone3, lvone4, lvone5, lvone6, lvone7, lvone8, lvone9, lvone10,
    lvone11, lvone12, lvone13, lvone14, lvone15, lvone16, lvone17, lvone1, lvone19, lvone20,
    lvone21, lvone22
  ],
  "Lavish Villa II": [
    lvtwo4, lvtwo2, lvtwo3, lvtwo1, lvtwo5, lvtwo6, lvtwo7, lvtwo8, lvtwo9, lvtwo10,
    lvtwo11, lvtwo12, lvtwo13, lvtwo14, lvtwo15, lvtwo16, lvtwo17, lvtwo18, lvtwo19, lvtwo20,
    lvtwo21, lvtwo22
  ],
  "Lavish Villa III": [
    lvthree17, lvthree2, lvthree3, lvthree4, lvthree5, lvthree6, lvthree7, lvthree8, lvthree9, lvthree10,
    lvthree11, lvthree12, lvthree13, lvthree14, lvthree15, lvthree16, lvthree1, lvthree18
  ],
  "Opal Villa": [
    opal5, opal1, opal2, opal3, opal4, opal6, opal7, opal8, opal9, opal10,
    opal11, opal12, opal13, opal14, opal15, opal16, opal17, opal18, opal19, opal20,
    opal21, opal22
  ],
  "Hermes Villa 4Bhk": [
    "/hermesvilla/hermes1.jpg", "/hermesvilla/hermes2.jpg", "/hermesvilla/hermes3.jpg", "/hermesvilla/hermes4.jpg",
    "/hermesvilla/hermes5.jpg", "/hermesvilla/hermes6.jpg", "/hermesvilla/hermes7.jpg", "/hermesvilla/hermes8.jpg",
    "/hermesvilla/hermes9.jpg", "/hermesvilla/hermes10.jpg", "/hermesvilla/hermes11.jpg", "/hermesvilla/hermes12.jpg",
    "/hermesvilla/hermes13.jpg", "/hermesvilla/hermes14.jpg", "/hermesvilla/hermes15.jpg", "/hermesvilla/hermes16.jpg",
    "/hermesvilla/hermes17.jpg", "/hermesvilla/hermes18.jpg", "/hermesvilla/hermes19.jpg", "/hermesvilla/hermes20.jpg",
    "/hermesvilla/hermes21.jpg"
  ],
  "Ram New Water Villa 5Bhk": [
    "/ramnewwatervilla/ramnew1.jpg", "/ramnewwatervilla/ramnew2.jpg", "/ramnewwatervilla/ramnew3.jpg", "/ramnewwatervilla/ramnew4.jpg",
    "/ramnewwatervilla/ramnew5.jpg", "/ramnewwatervilla/ramnew6.jpg", "/ramnewwatervilla/ramnew7.jpg", "/ramnewwatervilla/ramnew8.jpg",
    "/ramnewwatervilla/ramnew9.jpg", "/ramnewwatervilla/ramnew10.jpg", "/ramnewwatervilla/ramnew11.jpg", "/ramnewwatervilla/ramnew12.jpg",
    "/ramnewwatervilla/ramnew13.jpg", "/ramnewwatervilla/ramnew14.jpg", "/ramnewwatervilla/ramnew15.jpg", "/ramnewwatervilla/ramnew16.jpg",
    "/ramnewwatervilla/ramnew17.jpg", "/ramnewwatervilla/ramnew18.jpg", "/ramnewwatervilla/ramnew19.jpg", "/ramnewwatervilla/ramnew20.jpg",
    "/ramnewwatervilla/ramnew21.jpg"
  ],
  "Rooftop Villa 2Bhk": [
    "/rooftopvilla/rooftop1.jpg", "/rooftopvilla/rooftop2.jpg", "/rooftopvilla/rooftop3.jpg", "/rooftopvilla/rooftop4.jpg",
    "/rooftopvilla/rooftop5.jpg", "/rooftopvilla/rooftop6.jpg", "/rooftopvilla/rooftop7.jpg", "/rooftopvilla/rooftop8.jpg",
    "/rooftopvilla/rooftop9.jpg", "/rooftopvilla/rooftop10.jpg", "/rooftopvilla/rooftop11.jpg", "/rooftopvilla/rooftop12.jpg",
    "/rooftopvilla/rooftop13.jpg", "/rooftopvilla/rooftop14.jpg", "/rooftopvilla/rooftop15.jpg", "/rooftopvilla/rooftop16.jpg",
    "/rooftopvilla/rooftop17.jpg", "/rooftopvilla/rooftop18.jpg", "/rooftopvilla/rooftop19.jpg", "/rooftopvilla/rooftop20.jpg",
    "/rooftopvilla/rooftop21.jpg", "/rooftopvilla/rooftop22.jpg", "/rooftopvilla/rooftop23.jpg"
  ]
};

const getVillaImages = (villa) => {
  // DB/Supabase images first (cover = order 1); local collections as fallback
  const backendImages = Array.isArray(villa.images) ? villa.images.filter(Boolean) : [];
  if (backendImages.length > 0) return withCoverFirst(backendImages, villa.mainImage);
  if (villa.mainImage) return [villa.mainImage];

  const villaName = String(villa.name || '').trim().toLowerCase();
  const matchedKey = Object.keys(villaImageCollections).find(
    (key) => key.toLowerCase() === villaName,
  );
  if (matchedKey) return villaImageCollections[matchedKey];

  return [];
}

export const FeaturedDestination = () => {
  const [properties, setProperties] = useState([]);

  // Refetch automatically when the server recovers from an outage (no hard
  // refresh needed); the loader ref always points at the latest closure.
  const reloadRef = useRef(null);
  const offersReloadRef = useRef(null);
  useServerRecovery(() => {
    reloadRef.current?.();
    offersReloadRef.current?.();
  });

  const [activeOffers, setActiveOffers] = useState([])
  useEffect(() => {
    let cancelled = false
    const loadOffers = (force = false) => {
      fetchAllActiveOffers(force ? { force: true } : undefined).then((res) => {
        if (!cancelled && res.success) setActiveOffers(res.offers || [])
      })
    }
    offersReloadRef.current = () => loadOffers(true)
    loadOffers()
    return () => { cancelled = true }
  }, [])
  const offerPriceForProperty = (property) => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
    const offer = lowestOfferAmountForDate(activeOffers, property?.name, today)
    return offer > 0 && offer < Number(property?.price || 0) ? offer : 0
  }
  const [favIds, setFavIds] = useState(() => new Set());
  const favBusyRef = useRef(new Set());
  const { isAuthenticated, authToken } = useAuth();

  // Load the signed-in user's favorites so hearts reflect saved state, and
  // clear them when the user logs out (logout on /home doesn't remount this
  // component, so stale hearts would otherwise leak across accounts).
  useEffect(() => {
    if (!isAuthenticated || !authToken) {
      setFavIds(new Set());
      return;
    }
    let cancelled = false;
    api("/api/users/favorites")
      .then((data) => {
        if (!cancelled && data?.success) {
          setFavIds(new Set((data.favorites || []).map((f) => String(f.villaId || f.villa_id || "")).filter(Boolean)));
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isAuthenticated, authToken]);

  const handleFavorite = async (e, property) => {
    e.stopPropagation();
    if (!isAuthenticated || !authToken) {
      toast.info("Please log in to save this villa to your favorites.");
      navigate("/sign-in?redirect=" + encodeURIComponent(window.location.pathname + window.location.search));
      return;
    }
    const villaId = String(property.id || property._id || "");
    if (!villaId || favBusyRef.current.has(villaId)) return;
    favBusyRef.current.add(villaId);
    const isFav = favIds.has(villaId);
    try {
      if (isFav) {
        await api(`/api/users/favorites/${encodeURIComponent(villaId)}`, { method: "DELETE" });
      } else {
        await api("/api/users/favorites", {
          method: "POST",
          body: { villaId, villaName: property.name, villaLocation: property.location, villaPrice: property.price, villaImage: property.featuredImage || null },
        });
      }
      setFavIds((prev) => { const next = new Set(prev); if (isFav) next.delete(villaId); else next.add(villaId); return next; });
      toast.success(isFav ? "Villa removed from your favorites." : "Villa added to your favorites!");
    } catch (err) {
      if (err?.status === 401) {
        toast.error("Your session has expired. Please sign in again.");
      } else {
        toast.error("There was a problem updating your favorites. Please try again.");
      }
    } finally {
      favBusyRef.current.delete(villaId);
    }
  };
  const [activeIndex, setActiveIndex] = useState(0)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const navigate = useNavigate();

  // Touch/swipe support
  const touchStartRef = useRef(null);
  const touchEndRef = useRef(null);
  const autoplayPausedRef = useRef(false);
  const nextSlideRef = useRef(null);

  const handleTouchStart = (e) => {
    touchStartRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e) => {
    touchEndRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartRef.current || !touchEndRef.current) return;
    const distance = touchStartRef.current - touchEndRef.current;
    if (distance > 50) nextSlide();
    else if (distance < -50) prevSlide();
    touchStartRef.current = null;
    touchEndRef.current = null;
  };

  const nextSlide = () => {
    if (isTransitioning || properties.length === 0) return
    setIsTransitioning(true)
    setActiveIndex((prev) => (prev === properties.length - 1 ? 0 : prev + 1))
  }

  const prevSlide = () => {
    if (isTransitioning || properties.length === 0) return
    setIsTransitioning(true)
    setActiveIndex((prev) => (prev === 0 ? properties.length - 1 : prev - 1))
  }

  useEffect(() => {
    const timer = setTimeout(() => setIsTransitioning(false), 700)
    return () => clearTimeout(timer)
  }, [activeIndex])

  nextSlideRef.current = nextSlide;
  useEffect(() => {
    const interval = setInterval(() => {
      if (!autoplayPausedRef.current && !document.hidden) nextSlideRef.current?.();
    }, 7000); // Change interval to 7 seconds
    return () => clearInterval(interval)
  }, [properties.length])

  // Show hand swipe animation on first load
  const [showSwipeHint, setShowSwipeHint] = useState(true)
  useEffect(() => {
    if (showSwipeHint) {
      const timer = setTimeout(() => setShowSwipeHint(false), 3000)
      return () => clearTimeout(timer)
    }
  }, [showSwipeHint])

  // Fetch properties from backend
  useEffect(() => {
    const fetchProperties = async (force = false) => {
      reloadRef.current = () => fetchProperties(true);
      setLoading(true);
      setError(null);
      try {
        const data = await fetchVillasCached(force);
        

        const villaList = Array.isArray(data) ? data : (data.villas || data.data || []);

        // Map backend data to carousel property format
        const processedProperties = villaList.map((villa, idx) => {
          // Try to match villa name with our image collections
          const villaName = villa.name || "";
          let images = [];
          let featuredImage = null;

          images = getVillaImages(villa);
          featuredImage = images[0] ? storageThumbUrl(images[0]) : null;

          const isOpalPrice = (villa.name || "").trim().toLowerCase() === "opal villa";
          const displayPrice = isOpalPrice ? 40000 : Number(villa.price) || 0;
          return {
            id: villa.id || villa._id || `villa-${idx}`,
            _id: villa._id || villa.id || `villa-${idx}`,
            name: villa.name,
            location: villa.location || "",
            rating: Number(villa.rating) || 0,
            guests: Number(villa.guests) || 0,
            rooms: Number(villa.bedrooms) || 0,
            baths: Number(villa.bathrooms) || 0,
            price: displayPrice,
            weekdayPrice: isOpalPrice ? 40000 : Number(villa.weekdayPrice) || Number(villa.price) || 0,
            weekendPrice: isOpalPrice ? 45000 : Number(villa.weekendPrice) || Number(villa.weekendprice) || 0,
            formattedPrice: displayPrice ? `₹${displayPrice.toLocaleString("en-IN")}` : "Price on request",
            featuredImage: featuredImage, // Single image for carousel
            images: images, // All images for detail view
            bestRated: Number(villa.rating) >= 4.5,
            category: villa.location?.split(",")[1]?.trim() || "All",
            amenities: Array.isArray(villa.amenities) ? villa.amenities : (villa.facilities?.map(f => f.name) || []),
            description: villa.description || "",
            type: villa.type || "VILLA"
          };
        });

        setProperties(processedProperties);
      } catch (err) {
        console.error("Error fetching villas:", err);
        // No fabricated fallback properties on outage: keep any previously
        // loaded properties and show the error + Retry below.
        setError("We couldn't load villas right now. Please try again in a moment.");
      } finally {
        setLoading(false);
      }
    };

    fetchProperties();
  }, []);

  // Handler for View Details button - navigate to villa/:id with all images
  const handleViewDetails = (property) => {
    const villaId = property._id || property.id;

    // Prepare data for villa details page
    const villaData = {
      id: villaId,
      _id: villaId,
      name: property.name,
      location: property.location,
      price: property.price,
      description: property.description,
      images: property.images, // Pass ALL images to the detail view
      guests: property.guests,
      bedrooms: property.rooms,
      bathrooms: property.baths,
      rating: property.rating,
      amenities: property.amenities,
      type: property.type
    };

    

    // Navigate to villa details page
    navigate(`/villa/${villaId}`, {
      state: { villa: villaData }
    });
  };

  return (
    <section className="bg-white py-16">
      <div className="max-w-7xl mx-auto relative golden-luxury-featured px-4">
        {/* Title with animation */}
        <motion.div
          className="mb-10 text-center"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <h2 className="text-2xl sm:text-3xl font-bold text-amber-800 mb-2 flex items-center justify-center">
            Featured Properties
          </h2>
          <div className="flex justify-center">
            <motion.div
              className="h-1.5 bg-gradient-to-r from-yellow-600 to-yellow-400 rounded-full"
              initial={{ width: 0 }}
              animate={{ width: "5rem" }}
              transition={{ duration: 0.8, delay: 0.3 }}
            />
          </div>
        </motion.div>

        {/* Loading and error states */}
        {loading && (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-amber-600"></div>
          </div>
        )}

        {error && (
          <div className="bg-amber-50 text-amber-800 p-4 rounded-lg mb-6 text-center border border-amber-200" role="alert">
            {error}{" "}
            <button type="button" onClick={() => reloadRef.current?.()} className="font-semibold underline underline-offset-2 hover:text-amber-900">
              Retry
            </button>
          </div>
        )}

        {!loading && !error && properties.length === 0 && (
          <div className="text-center text-gray-500 py-10">No properties are available right now. Please check back soon.</div>
        )}

        {/* Carousel Container */}
        {!loading && properties.length > 0 && (
          <div
            className="relative overflow-hidden rounded-2xl shadow-lg"
            onMouseEnter={() => { autoplayPausedRef.current = true }}
            onMouseLeave={() => { autoplayPausedRef.current = false }}
            onFocus={() => { autoplayPausedRef.current = true }}
            onBlur={() => { autoplayPausedRef.current = false }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {/* Hand swipe hint animation */}
            <AnimatePresence>
              {showSwipeHint && (
                <motion.div
                  className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5 }}
                >
                  <motion.div
                    className="bg-gradient-to-r from-amber-900/80 to-yellow-900/80 text-amber-100 px-4 py-2 rounded-full flex items-center gap-2 shadow-lg border border-amber-600"
                    animate={{
                      x: [0, -50, 0],
                      opacity: [0.9, 0.6, 0.9]
                    }}
                    transition={{
                      repeat: 2,
                      duration: 1.5,
                      repeatType: "reverse"
                    }}
                  >
                    <MoveHorizontal className="w-4 h-4" />
                    <span className="text-sm font-medium">Swipe to explore</span>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Navigation Arrows */}
            <button
              onClick={prevSlide}
              disabled={isTransitioning}
              aria-label="Previous property"
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-10 bg-black/40 hover:bg-black/65 text-white backdrop-blur-md p-2 sm:p-3 rounded-full shadow-lg border border-white/20 disabled:opacity-30 transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </button>

            <button
              onClick={nextSlide}
              disabled={isTransitioning}
              aria-label="Next property"
              className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-10 bg-black/40 hover:bg-black/65 text-white backdrop-blur-md p-2 sm:p-3 rounded-full shadow-lg border border-white/20 disabled:opacity-30 transition-all cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </button>

            {/* Crossfade Carousel */}
            <div className="relative h-[420px] sm:h-[480px] md:h-[540px] lg:h-[600px] w-full">
              {properties.map((property, index) => (
                <AnimatePresence key={property.id}>
                  {Math.abs(index - activeIndex) <= 1 && index === activeIndex && (
                    <motion.div
                      className="absolute inset-0"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.7 }}
                    >
                      <div className="h-full w-full relative">
                        {/* Property Image - ONLY SHOW ONE FEATURED IMAGE HERE */}
                        <motion.img
                          src={property.featuredImage}
                          alt={property.name}
                          className="w-full h-full object-cover"
                          loading={index === activeIndex ? "eager" : "lazy"}
                          fetchPriority={index === activeIndex ? "high" : "auto"}
                          decoding="async"
                          width="1200"
                          height="600"
                          initial={{ scale: 1.08 }}
                          animate={{ scale: 1 }}
                          transition={{ duration: 0.7 }}
                          onError={(e) => {
                            if (e.currentTarget.dataset.fbk) return;
                            e.currentTarget.dataset.fbk = "1";
                            e.currentTarget.src = "/placeholder.svg";
                          }}
                        />

                        {/* Rating Badge */}
                        <motion.div
                          className="absolute top-3 sm:top-5 left-3 sm:left-5 bg-black/50 backdrop-blur-md rounded-full px-2.5 sm:px-3 py-1 sm:py-1.5 flex items-center gap-1 shadow-lg border border-white/20"
                          style={{ display: property.rating > 0 ? undefined : "none" }}
                          initial={{ opacity: 0, y: -20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.2 }}
                        >
                          <span className="font-bold text-xs sm:text-sm text-white">{property.rating}</span>
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        </motion.div>

                        {/* Heart Button */}
                        <motion.button
                          type="button"
                          aria-label={favIds.has(property.id) ? "Remove from favorites" : "Save to favorites"}
                          onClick={(e) => handleFavorite(e, property)}
                          className="absolute top-3 sm:top-5 right-3 sm:right-5 bg-black/50 backdrop-blur-md rounded-full p-2 sm:p-2.5 shadow-lg border border-white/20 cursor-pointer"
                          initial={{ opacity: 0, y: -20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.3 }}
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                        >
                          <Heart className={favIds.has(property.id) ? "w-4 h-4 text-red-500 fill-red-500" : "w-4 h-4 text-white"} />
                        </motion.button>

                        {/* Property details - Ultra-Transparent Glass Card */}
                        <motion.div
                          className="absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-4 sm:left-4 sm:right-4 md:bottom-6 md:left-6 md:right-6 p-3.5 sm:p-5 md:p-6 rounded-2xl border border-white/30 text-white backdrop-blur-[3px]"
                          style={{
                            background: 'rgba(0, 0, 0, 0.18)',
                            boxShadow: '0 8px 32px 0 rgba(0, 0, 0, 0.3), inset 0 1px 1px 0 rgba(255, 255, 255, 0.25)'
                          }}
                          initial={{ opacity: 0, y: 30 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.3, duration: 0.5 }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                            <motion.h3
                              className="text-lg sm:text-2xl md:text-3xl font-bold text-white"
                              initial={{ opacity: 0, y: 15 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: 0.4 }}
                            >
                              {property.name}
                            </motion.h3>

                            {/* Best Rated Badge */}
                            {property.bestRated && (
                              <motion.span
                                className="inline-flex items-center gap-1 text-amber-300 font-semibold text-[10px] sm:text-xs px-2.5 py-0.5 rounded-full border border-amber-300/40"
                                style={{ background: 'rgba(245, 158, 11, 0.25)' }}
                                initial={{ opacity: 0, scale: 0.8 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: 0.45 }}
                              >
                                <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                                Best Rated
                              </motion.span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3 text-xs sm:text-sm">
{property.location && (
                            <motion.div
                              className="flex items-center gap-1.5 text-amber-300 font-medium"
                              initial={{ opacity: 0, y: 15 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: 0.5 }}
                            >
                              <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
                              <span>{property.location}</span>
                            </motion.div>
                            )}

                            {(property.guests > 0 || property.rooms > 0 || property.baths > 0) && (
                              <motion.p
                                className="text-gray-100 font-normal text-[11px] sm:text-xs md:text-sm"
                                initial={{ opacity: 0, y: 15 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.55 }}
                              >
                                {[
                                  property.guests > 0 ? `Up to ${property.guests} Guests` : null,
                                  property.rooms > 0 ? `${property.rooms} Rooms` : null,
                                  property.baths > 0 ? `${property.baths} Baths` : null,
                                ].filter(Boolean).join(" • ")}
                              </motion.p>
                            )}
                          </div>

                          <motion.div
                            className="flex items-center justify-between gap-3 pt-2.5 border-t border-white/20"
                            initial={{ opacity: 0, y: 15 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.6 }}
                          >
                            <div>
                              <div className="flex items-baseline gap-1 flex-wrap">
                                {offerPriceForProperty(property) > 0 ? (
                                  <>
                                    <span className="text-sm sm:text-lg font-semibold text-white/60 line-through">
                                      {property.formattedPrice || `₹${property.price.toLocaleString()}`}
                                    </span>
                                    <span className="text-lg sm:text-2xl md:text-3xl font-extrabold text-green-300">
                                      ₹{offerPriceForProperty(property).toLocaleString("en-IN")}
                                    </span>
                                    <span className="align-middle text-[10px] font-semibold text-green-700 bg-green-100 border border-green-300 rounded px-1 py-0.5">Offer</span>
                                  </>
                                ) : (
                                  <span className="text-lg sm:text-2xl md:text-3xl font-extrabold text-amber-400">
                                    {property.formattedPrice || `₹${property.price.toLocaleString()}`}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] sm:text-xs text-gray-200 font-medium">Per Night + Taxes</p>
                            </div>

                            <motion.button
                              className="font-bold text-xs sm:text-sm px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl shadow-lg border border-amber-300 transition-all duration-300 cursor-pointer text-stone-950"
                              style={{
                                background: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)',
                              }}
                              whileHover={{ scale: 1.05, boxShadow: "0 8px 24px rgba(245, 158, 11, 0.5)" }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => handleViewDetails(property)}
                            >
                              View Details
                            </motion.button>
                          </motion.div>
                        </motion.div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              ))}
            </div>
          </div>
        )}

        {/* Pagination Dots - Enhanced */}
        <div className="flex justify-center gap-2 mt-6">
          {properties.map((_, index) => (
            <motion.button
              key={index}
              aria-label={`Go to property ${index + 1}`}
              aria-current={activeIndex === index ? "true" : undefined}
              onClick={() => setActiveIndex(index)}
              className="relative h-2 rounded-full transition-all"
              animate={{
                width: activeIndex === index ? "1.5rem" : "0.5rem",
                backgroundColor: activeIndex === index ? "#d97706" : "#fbbf24"
              }}
              transition={{ duration: 0.3 }}
              whileHover={{
                scale: 1.1,
                backgroundColor: activeIndex === index ? "#d97706" : "#f59e0b"
              }}
            >
              {activeIndex === index && (
                <motion.div
                  className="absolute inset-0 rounded-full bg-amber-400"
                  initial={{ opacity: 0, scale: 1 }}
                  animate={{
                    opacity: [0, 0.5, 0],
                    scale: [1, 1.5, 1.8],
                  }}
                  transition={{
                    duration: 1.5,
                    repeat: Infinity,
                  }}
                />
              )}
            </motion.button>
          ))}
        </div>
      </div>
    </section>
  )
}

export default FeaturedDestination

// You can also keep the named export if you want
export const AnimatedCarousel = FeaturedDestination