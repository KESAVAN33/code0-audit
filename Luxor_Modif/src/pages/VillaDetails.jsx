import { useState, useEffect, useRef } from "react"
import { friendlyErrorMessage } from "../utils/apiClient"
import { useNavigate, useParams, useLocation } from "react-router-dom"
import { toast } from "../utils/toast"
import { X, MapPin, Users, Bed, Bath, Star, Heart, Share, ArrowLeft, ChevronRight } from "lucide-react"

// Import enhanced components
import VillaGallery from "../components/VillaDetail/villagallery"
import VillaInfo from "../components/VillaDetail/VillaInfo.jsx"
import BookingForm from "../components/VillaDetail/booking-form.jsx"
import axios from "axios"

// Import existing dependencies
import { useAuth } from "../context/AuthContext"
import { API_BASE_URL, requireApiBaseUrl } from "../config/api"
import { getBestMatchingVillaImages, withCoverFirst } from "../utils/villaImageUtils"
import { fetchVillaOffers, lowestOfferAmountForDate } from "../utils/offersApi"
import { useServerRecovery } from "../context/ServerStatusContext"

export default function VillaDetails() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { userData, authToken } = useAuth()
  const isSignedIn = !!authToken && !!userData

  const [villa, setVilla] = useState(location.state?.villa || null)
  const [villaOffers, setVillaOffers] = useState([])
  const [offersError, setOffersError] = useState(false)
  const offersReloadRef = useRef(null)
  useEffect(() => {
    if (!villa?.name) return
    let cancelled = false
    const loadOffers = () => {
      fetchVillaOffers(villa.name).then((res) => {
        if (cancelled) return
        setVillaOffers(res.offers || [])
        setOffersError(res.success === false)
      })
    }
    offersReloadRef.current = loadOffers
    loadOffers()
    return () => { cancelled = true; offersReloadRef.current = null }
  }, [villa?.name])
  const headerOfferPrice = (() => {
    if (!villa?.name) return 0
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
    return lowestOfferAmountForDate(villaOffers, villa.name, today)
  })()
  const [loading, setLoading] = useState(!location.state?.villa)
  const [error, setError] = useState(null)
  const [notFound, setNotFound] = useState(false)
  // Refetch villa data, offers and blocked dates automatically when the
  // server recovers from an outage. Without this, a villa painted from
  // navigation state stayed on screen with no offers/calendar availability.
  useServerRecovery(() => {
    fetchVillaDetails(true)
    offersReloadRef.current?.()
    const vid = villaRef.current?._id || villaRef.current?.id
    if (vid) fetchBlockedDates(vid, true)
  })
  const [isSaved, setIsSaved] = useState(false)
  const [blockedDates, setBlockedDates] = useState([])
  const [blockedDatesError, setBlockedDatesError] = useState(false)
  const blockedFetchRef = useRef({ villaId: null, at: 0 })

  const [checkInDate, setCheckInDate] = useState("")
  const [checkOutDate, setCheckOutDate] = useState("")
  const [adults, setAdults] = useState(1)
  const [children, setChildren] = useState(0)
  const [infants, setInfants] = useState(0)
  const [showBookingModal, setShowBookingModal] = useState(false)


  // Function to check if villa is in user's favorites
  const checkIfVillaIsSaved = async () => {
    if (!isSignedIn || !authToken) return;

    try {
      const response = await axios.get(`${API_BASE_URL}/api/users/favorites`, {
        headers: {
          Authorization: `Bearer ${authToken}`
        }
      });

      if (response.data && response.data.success) {
        const favorites = response.data.favorites || [];
        const villaId = String(villa._id || villa.id || "");
        const isFavorite = favorites.some((fav) =>
          String(fav.villaId || fav.villa_id || "") === villaId
        );
        setIsSaved(isFavorite);
      }
    } catch {
      // An expired session (or a transient failure) must not break the page —
      // the Save button simply stays in its default state.
    }
  };

  const savedBusyRef = useRef(false)

  // Function to toggle save/unsave villa
  const handleSaveVilla = async () => {
    if (savedBusyRef.current) return
    if (!isSignedIn) {
      toast.info("Please log in to save this villa to your favorites.");
      navigate("/sign-in?redirect=" + encodeURIComponent(window.location.pathname));
      return;
    }

    savedBusyRef.current = true
    try {
      if (isSaved) {
        // Remove from favorites
        await axios.delete(`${API_BASE_URL}/api/users/favorites/${villa._id || villa.id}`, {
          headers: {
            Authorization: `Bearer ${authToken}`
          }
        });

        setIsSaved(false);
        toast.success("Villa removed from your favorites.");
      } else {
        // Add to favorites
        await axios.post(`${API_BASE_URL}/api/users/favorites`, {
          villaId: villa._id || villa.id,
          villaName: villa.name,
          villaLocation: villa.location,
          villaPrice: villa.price,
          villaImage: villa.images && villa.images.length > 0 ? villa.images[0] : null
        }, {
          headers: {
            Authorization: `Bearer ${authToken}`
          }
        });

        setIsSaved(true);
        toast.success("Villa added to your favorites!");
      }
    } catch (error) {
      if (error?.response?.status === 401) {
        toast.error("Your session has expired. Please sign in again.");
        navigate("/sign-in?redirect=" + encodeURIComponent(window.location.pathname));
        return;
      }
      toast.error("There was a problem updating your favorites. Please try again.");
    } finally {
      savedBusyRef.current = false
    }
  };

  // When user signs in, check if villa is saved
  useEffect(() => {
    if (isSignedIn && authToken) {
      if (villa && (villa._id || villa.id)) {
        checkIfVillaIsSaved();
      }
    }
  }, [isSignedIn, authToken, villa]);

  const villaRef = useRef(null)

  const fetchVillaDetails = async (background = false) => {
    try {
      requireApiBaseUrl()
      if (!background) setLoading(true)
      let response = await fetch(`${API_BASE_URL}/api/villas/${id}`)
      if (!response.ok) {
        const roomsResponse = await fetch(`${API_BASE_URL}/api/rooms/${id}`)
        if (roomsResponse.ok) {
          response = roomsResponse
        }
      }

      if (!response.ok) {
        const notFound = new Error(`Villa not found (${response.status})`)
        notFound.status = response.status
        throw notFound
      }

      const data = await response.json()
      const rawVilla = data.villa || data.room || data.data || data

      const villaName = rawVilla.name || "Unknown Villa"
      const localImages = getBestMatchingVillaImages(villaName)

      const isOpal = villaName.trim().toLowerCase() === "opal villa";
      const weekendPrice = isOpal ? 65000 : (Number(rawVilla.weekendprice) || Number(rawVilla.weekendPrice) || 0);
      const weekdayPrice = isOpal ? 40000 : (Number(rawVilla.weekdayPrice) || Number(rawVilla.price) || 0);


      const transformedVilla = {
        id: rawVilla._id || rawVilla.id || id,
        _id: rawVilla._id || rawVilla.id || id,
        name: rawVilla.name || villaName,
        location: rawVilla.location || "",
        price: weekdayPrice,
        weekdayPrice: weekdayPrice,
        weekendPrice: weekendPrice,
        weekendprice: weekendPrice,
        description: rawVilla.description || "",
        longDescription: rawVilla.longDescription || "",
        images: (rawVilla.images && rawVilla.images.length > 0) ? withCoverFirst(rawVilla.images, rawVilla.mainImage) : localImages,
        mainImage: rawVilla.mainImage || rawVilla.images?.[0] || null,
        guests: Number(rawVilla.guests || rawVilla.capacity) || 0,
        capacity: Number(rawVilla.guests || rawVilla.capacity) || 0,
        bedrooms: Number(rawVilla.bedrooms) || 0,
        bathrooms: Number(rawVilla.bathrooms) || 0,
        rating: Number(rawVilla.rating) || 0,
        amenities: rawVilla.amenities || [],
        type: rawVilla.type || "VILLA",
      }

      villaRef.current = transformedVilla
      setVilla(transformedVilla)
      setError(null)
      setNotFound(false)
      setLoading(false)
    } catch (error) {
      // A background refresh failure must not blank a villa we already have
      // on screen (e.g. painted from navigation state). Only surface the
      // error screen when there is nothing to show.
      if (!villaRef.current) {
        setNotFound(error?.status === 404)
        setError(friendlyErrorMessage(error, "Unable to load this villa. Please try again."))
      }
      setLoading(false)
    }
  }

  // Fetch blocked dates for the villa
  const blockedErrorToastedRef = useRef(false)
  const fetchBlockedDates = async (villaId, force = false) => {
    // Dedupe: several effects call this for the same villa on mount; one
    // in-flight/recent fetch within 10s is enough unless `force` is set.
    const now = Date.now()
    const last = blockedFetchRef.current
    if (!force && last.villaId === villaId && now - last.at < 10000) return
    blockedFetchRef.current = { villaId, at: now }
    try {
      requireApiBaseUrl()
      
      const response = await fetch(`${API_BASE_URL}/api/bookings/blocked-dates/${villaId}`)
      if (response.ok) {
        const data = await response.json()
        blockedErrorToastedRef.current = false
        setBlockedDatesError(false)
        setBlockedDates(data.blockedDates || [])
      } else {
        setBlockedDates([])
        setBlockedDatesError(true)
        if (!blockedErrorToastedRef.current) {
          blockedErrorToastedRef.current = true
          toast.warning("We couldn't load booked dates right now — some dates may already be taken. Please try again in a moment.")
        }
      }
    } catch {
      setBlockedDates([])
      setBlockedDatesError(true)
      // Warn once per outage streak — the 30s availability refresh would
      // otherwise repeat the same toast every half minute.
      if (!blockedErrorToastedRef.current) {
        blockedErrorToastedRef.current = true
        toast.warning("We couldn't load booked dates right now — some dates may already be taken. Please try again in a moment.")
      }
    }
  }

  const handleDateChange = (checkIn, checkOut) => {
    setCheckInDate(checkIn)
    setCheckOutDate(checkOut)
  }


  const handleGuestChange = (newAdults, newChildren, newInfants) => {
    setAdults(newAdults)
    setChildren(newChildren)
    setInfants(newInfants)
  }


  useEffect(() => {
    if (location.state?.villa) {
      const navigationVilla = location.state.villa
      let processedImages = navigationVilla.images || []

      if (location.state?.fromSearch && (!processedImages.length || processedImages.length < 5)) {
        const villaName = navigationVilla.name || ""
        processedImages = getBestMatchingVillaImages(villaName)
      }
      processedImages = withCoverFirst(processedImages, navigationVilla.mainImage)
      const painted = { ...navigationVilla, images: processedImages, mainImage: navigationVilla.mainImage || processedImages[0] || null }
      villaRef.current = painted
      setVilla(painted)
      setLoading(false)
      // Fetch blocked dates for this villa
      if (navigationVilla._id || navigationVilla.id) {
        fetchBlockedDates(navigationVilla._id || navigationVilla.id)
      }
      // Painted instantly from navigation state — now refresh from the API
      // so prices/amenities are never stale navigation copies.
      fetchVillaDetails(true)
    } else if (id) {
      fetchVillaDetails()
    }
  }, [id, location.state])

  // Fetch blocked dates when villa is loaded
  useEffect(() => {
    if (villa && (villa._id || villa.id)) {
      fetchBlockedDates(villa._id || villa.id)
    }
  }, [villa])

  // Keep availability fresh while the page stays open: other guests' 5-minute
  // holds appear automatically (and expired ones drop out locally in the
  // calendar). Refresh on focus and every 30s while the tab is visible.
  useEffect(() => {
    const vid = villa?._id || villa?.id
    if (!vid) return
    const refresh = () => {
      if (document.visibilityState === "visible") fetchBlockedDates(vid, true)
    }
    const interval = setInterval(refresh, 30000)
    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [villa?._id, villa?.id])

  // Restore booking data if available
  useEffect(() => {
    if (isSignedIn) {
      // Check if we have pending booking data
      const pendingBookingData = localStorage.getItem('pendingBookingData');
      if (pendingBookingData) {
        try {
          const bookingData = JSON.parse(pendingBookingData);

          // Only restore data if it's for the current villa
          if (bookingData.villaId === id) {
            if (bookingData.checkInDate) setCheckInDate(bookingData.checkInDate);
            if (bookingData.checkOutDate) setCheckOutDate(bookingData.checkOutDate);
            if (bookingData.adults) setAdults(bookingData.adults);
            if (bookingData.children) setChildren(bookingData.children);
            if (bookingData.infants) setInfants(bookingData.infants);
            // Silently restore the user's previous state without interrupting their flow

            // Clear the stored data after restoring
            localStorage.removeItem('pendingBookingData');
          }
        } catch {
          // Corrupt stored draft — ignore and drop it so it cannot break the page.
          localStorage.removeItem('pendingBookingData');
        }
      }
    }
  }, [isSignedIn, id]);

  // Booking modal: Escape closes, background scroll locks (and the page
  // behind the modal is inert via the `inert` attributes below).
  useEffect(() => {
    if (!showBookingModal) return
    const onKey = (e) => { if (e.key === "Escape") setShowBookingModal(false) }
    window.addEventListener("keydown", onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [showBookingModal])

  // Loading state
  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-gradient-to-br from-[#D4AF37]/10 to-[#BFA181]/10">
        <div className="text-center p-8 rounded-3xl bg-white border border-gray-200">
          <div className="relative mx-auto mb-8 w-24 h-24">
            <div className="absolute inset-0 rounded-full border-t-4 border-b-4 border-[#D4AF37] animate-spin" />
            <div className="absolute inset-2 rounded-full border-r-4 border-l-4 border-[#BFA181]/30 animate-ping opacity-60" />
          </div>
          <p className="text-2xl text-gray-700 mb-2 font-bold">Loading Villa</p>
          <p className="text-gray-500">Fetching details for your dream stay...</p>
        </div>
      </div>
    )
  }


  if (error) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="text-center p-8 rounded-3xl bg-white border border-gray-200 max-w-md">
          <div className="mx-auto mb-6 w-24 h-24 rounded-full bg-red-50 flex items-center justify-center">
            <svg className="w-12 h-12 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <p className="text-2xl text-gray-700 mb-2 font-bold">{notFound ? "Villa Not Found" : "Unable to Load Villa"}</p>
          <p className="text-gray-500 mb-6">
            {notFound
              ? "This villa may have been removed or the link is incorrect. Browse our other villas to find your stay."
              : "We encountered a problem while fetching villa data. Please check your connection and try again."}
          </p>
          <div className="flex gap-4 justify-center">
            <button
              onClick={() => navigate("/")}
              className="bg-gradient-to-r from-[#D4AF37] to-[#BFA181] text-white px-6 py-3 rounded-2xl hover:from-[#BFA181] hover:to-[#D4AF37] transition-all font-medium"
            >
              Back to Villas
            </button>
            <button
              onClick={() => { setError(null); setNotFound(false); fetchVillaDetails() }}
              className="bg-gray-200 text-gray-800 px-6 py-3 rounded-2xl hover:bg-gray-300 transition-colors font-medium"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Main render
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Villa Header Banner - Sits naturally below Navbar */}
      <div className="w-full bg-gray-900 border-b border-gray-800" inert={showBookingModal}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 md:py-5">
          {/* Navigation & Actions */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <button
              onClick={() => navigate(-1)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#D4AF37] transition-all duration-200 group text-sm"
              >
                <ArrowLeft className="h-4 w-4 text-[#D4AF37] group-hover:-translate-x-1 transition-transform" />
                <span className="hidden sm:inline font-medium">Back</span>
              </button>

              {/* Breadcrumb */}
              <div className="hidden md:flex items-center gap-2 text-sm text-gray-400">
                <button onClick={() => navigate("/home")} className="hover:text-[#D4AF37] transition-colors">
                  Home
                </button>
                <ChevronRight className="h-3.5 w-3.5 text-gray-500" />
                <button onClick={() => navigate("/")} className="hover:text-[#D4AF37] transition-colors">
                  Villas
                </button>
                <ChevronRight className="h-3.5 w-3.5 text-gray-500" />
                <span className="text-[#D4AF37] font-medium truncate max-w-[240px]">{villa.name}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveVilla}
                aria-label={isSaved ? "Remove from favorites" : "Save to favorites"}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 transition-all duration-200 text-sm cursor-pointer"
              >
                <Heart className={isSaved ? "h-4 w-4 text-red-500 fill-red-500" : "h-4 w-4 text-[#D4AF37]"} />
                <span className="font-medium text-white hidden sm:inline">{isSaved ? "Saved" : "Save"}</span>
              </button>
              <button
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 transition-all duration-200 text-sm cursor-pointer"
                onClick={async () => {
                  const shareData = {
                    title: `${villa.name} - LuxorStay Holiday Homes`,
                    text: `Check out this amazing villa: ${villa.name} in ${villa.location}. Starting from ₹${Number(villa.price || 0).toLocaleString("en-IN")}/night`,
                    url: window.location.href,
                  };

                  let canShare = false
                  try { canShare = Boolean(navigator.share && navigator.canShare && navigator.canShare(shareData)) } catch { canShare = false }
                  if (canShare) {
                    try {
                      await navigator.share(shareData);
                    } catch (err) {
                      if (err.name !== 'AbortError') {
                        try {
                          await navigator.clipboard.writeText(window.location.href);
                          toast.success("Villa link copied to clipboard!");
                        } catch {
                          toast.info(`Villa: ${villa.name}`);
                        }
                      }
                    }
                  } else {
                    try {
                      await navigator.clipboard.writeText(window.location.href);
                      toast.success("Villa link copied to clipboard!");
                    } catch {
                      toast.info("Share URL: " + window.location.href);
                    }
                  }
                }}
              >
                <Share className="h-4 w-4 text-[#D4AF37]" />
                <span className="font-medium text-white hidden sm:inline">Share</span>
              </button>
            </div>
          </div>

          {/* Villa Title & Info */}
          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold font-serif text-[#D4AF37] leading-tight">{villa.name}</h1>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <div className="flex items-center gap-1 bg-white/10 rounded-lg px-2.5 py-1 backdrop-blur-sm">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    className={`h-3.5 w-3.5 ${i < Math.floor(villa.rating || 0) ? "text-yellow-400 fill-current" : "text-gray-500"
                      }`}
                  />
                ))}
                {/* Real rating only; a random review count and a default 4.5 made
                    every villa look rated when none had been. */}
                <span className="font-semibold ml-1 text-white">{villa.rating ? Number(villa.rating).toFixed(1) : "New"}</span>
              </div>
              {villa.location && (
                <div className="text-gray-300 bg-white/10 rounded-lg px-2.5 py-1 flex items-center gap-1.5 backdrop-blur-sm">
                  <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>{villa.location}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white z-40" inert={showBookingModal}>
        <VillaGallery villa={villa} />
      </div>


      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4" inert={showBookingModal}>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center">
              <Users className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Guests</p>
              <p className="font-bold text-gray-900">{villa.capacity || villa.guests || "—"}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center">
              <Bed className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Bedrooms</p>
              <p className="font-bold text-gray-900">{villa.bedrooms || "—"}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10  rounded-lg flex items-center justify-center">
              <Bath className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Bathrooms</p>
              <p className="font-bold text-gray-900">{villa.bathrooms || "—"}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 shrink-0 rounded-lg flex items-center justify-center">
              <span className="text-[#D4AF37] font-bold text-sm">₹</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-gray-500">From</p>
              {!(Number(villa.price) > 0) ? (
                <p className="font-bold text-gray-900">Price on request</p>
              ) : headerOfferPrice > 0 && headerOfferPrice < Number(villa.price) ? (
                <p className="font-bold flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span className="line-through text-gray-400 font-normal text-sm">₹{Number(villa.price).toLocaleString("en-IN")}</span>
                  <span className="text-green-600">₹{headerOfferPrice.toLocaleString("en-IN")}</span>
                  <span className="align-middle text-[10px] font-semibold text-green-600 bg-green-50 border border-green-200 rounded px-1 py-0.5">Offer</span>
                </p>
              ) : (
                <p className="font-bold text-gray-900">₹{Number(villa.price).toLocaleString("en-IN")}</p>
              )}
            </div>
          </div>
        </div>
      </div>


      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8 min-h-[calc(100vh-4rem)]">

        <div className="lg:col-span-2 order-2 lg:order-1" inert={showBookingModal}>
          <VillaInfo
            villa={villa}
          />
        </div>

        {/* Booking Form Component (single responsive instance) */}
        <div className="lg:col-span-1 order-1 lg:order-2" inert={showBookingModal}>
          <div className="lg:sticky lg:top-[calc(4rem+2rem)] transition-all duration-300">
            <BookingForm
              villa={villa}
              checkInDate={checkInDate}
              checkOutDate={checkOutDate}
              onDateChange={handleDateChange}
              adults={adults}
              children={children}
              infants={infants}
              onGuestChange={handleGuestChange}
              isSignedIn={isSignedIn}
              userData={userData}
              blockedDates={blockedDates}
              blockedDatesError={blockedDatesError}
              onRetryBlockedDates={() => {
                const vid = villa?._id || villa?.id
                if (vid) fetchBlockedDates(vid, true)
              }}
              offersError={offersError}
              onRetryOffers={() => offersReloadRef.current?.()}
              villaOffers={villaOffers}
            />
          </div>
        </div>

        {/* Booking Form Modal */}
        {showBookingModal && (
          <div role="dialog" aria-modal="true" aria-label="Booking form" className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setShowBookingModal(false)}
            ></div>
            <div className="relative z-10 w-full max-w-xl animate-fadeIn">
              {/* Close button */}
              <button
                onClick={() => setShowBookingModal(false)}
                className="absolute -right-2 -top-2 z-50 bg-white text-gray-700 rounded-full p-2 border border-gray-200 hover:bg-gray-100 transition-all"
                aria-label="Close booking form"
              >
                <X className="h-5 w-5" />
              </button>

              {/* Modal content */}
              <div className="relative">
                <BookingForm
                  villa={villa}
                  checkInDate={checkInDate}
                  checkOutDate={checkOutDate}
                  onDateChange={handleDateChange}
                  adults={adults}
                  children={children}
                  infants={infants}
                  onGuestChange={handleGuestChange}
                  isSignedIn={isSignedIn}
                  userData={userData}
                  blockedDates={blockedDates}
                  blockedDatesError={blockedDatesError}
                  onRetryBlockedDates={() => {
                    const vid = villa?._id || villa?.id
                    if (vid) fetchBlockedDates(vid, true)
                  }}
                  offersError={offersError}
                  onRetryOffers={() => offersReloadRef.current?.()}
                  villaOffers={villaOffers}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
