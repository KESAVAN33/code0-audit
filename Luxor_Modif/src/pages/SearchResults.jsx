import { useState, useEffect, useRef, useCallback } from "react"
import { useLocation, Link } from "react-router-dom"
import { motion } from "framer-motion"
import { FaMapMarkerAlt, FaRegCalendar, FaSwimmingPool, FaWifi, FaStar, FaUsers, FaBed, FaBath } from "react-icons/fa"
import { MdOutlineBeachAccess, MdHotTub } from "react-icons/md"
import { LuChefHat } from "react-icons/lu"
import { API_BASE_URL } from "../config/api"
import { withCoverFirst, storageThumbUrl } from "../utils/villaImageUtils"
import { fetchAllActiveOffers, lowestOfferAmountForDate } from "../utils/offersApi"
import { useServerRecovery } from "../context/ServerStatusContext"

// Animation variants for framer-motion
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
}

const itemVariants = {
  hidden: { y: 20, opacity: 0 },
  visible: {
    y: 0,
    opacity: 1,
    transition: {
      type: "spring",
      stiffness: 100,
      damping: 12
    }
  }
}

const PAGE_SIZE = 9
const MAX_GUESTS_PER_FIELD = 50

// Accept only real calendar dates in YYYY-MM-DD form. The regex alone lets
// through impossible dates like 2028-13-45 (which crash date formatting) and
// roll-over dates like 2028-02-30 (which silently become Mar 1 and then get
// rejected by the availability API).
const parseISODate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [y, m, d] = value.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return value
}

// Guest counts come from the URL, so they can be negative, non-numeric or
// absurd (1e21 rendered as "1e+21 Guests"). Keep only sane integers.
const parseGuestCount = (value) => {
  if (value == null) return null
  const raw = String(value).trim()
  if (!/^\d+$/.test(raw)) return null
  const n = Number(raw)
  if (!Number.isSafeInteger(n)) return null
  return Math.min(n, MAX_GUESTS_PER_FIELD)
}

const getVillaAmenities = (villa) => {
  if (Array.isArray(villa.amenities)) return villa.amenities;
  if (Array.isArray(villa.facilities)) return villa.facilities.map((item) => item.name || item).filter(Boolean);
  return [];
}

const SearchResults = () => {
  const location = useLocation()
  const resultsRef = useRef(null)

  // Extract search parameters from the URL and validate them: invalid,
  // reversed or past ranges are ignored (with a notice) instead of marking
  // every villa "Available" and showing a bogus night count.
  const searchParams = new URLSearchParams(location.search)
  const destination = searchParams.get("location")
  const rawCheckIn = searchParams.get("checkIn") || ""
  const rawCheckOut = searchParams.get("checkOut") || ""
  const todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
  let checkIn = null
  let checkOut = null
  let searchNotice = ""
  if (rawCheckIn || rawCheckOut) {
    if (!rawCheckIn || !rawCheckOut) {
      searchNotice = "Please pick both a check-in and check-out date — showing all matching villas instead."
    } else if (!parseISODate(rawCheckIn) || !parseISODate(rawCheckOut)) {
      searchNotice = "Those dates look invalid — showing all matching villas instead."
    } else if (rawCheckOut <= rawCheckIn) {
      searchNotice = "Check-out must be after check-in — showing all matching villas instead."
    } else if (rawCheckIn < todayIST) {
      searchNotice = "Those dates are in the past — showing all matching villas instead."
    } else {
      checkIn = rawCheckIn
      checkOut = rawCheckOut
    }
  }
  const adults = parseGuestCount(searchParams.get("adults"))
  const children = parseGuestCount(searchParams.get("children"))
  const guestsTotal = (adults ?? 0) + (children ?? 0)
  const hasGuestFilter = guestsTotal > 0
  const hasSearchParams = Boolean(
    (destination && destination.trim()) || rawCheckIn || rawCheckOut || adults != null || children != null
  )

  const [villas, setVillas] = useState([])
  const [activeOffers, setActiveOffers] = useState([])
  const loadOffers = useCallback(async () => {
    const res = await fetchAllActiveOffers()
    if (res.offers) setActiveOffers(res.offers)
  }, [])
  useEffect(() => { loadOffers() }, [loadOffers])
  // Offers price against the searched check-in date when present, else today (IST).
  const offerPriceFor = (villa) => lowestOfferAmountForDate(activeOffers, villa.name, checkIn || todayIST)

  // Refetch automatically when the server recovers from an outage (no hard
  // refresh needed); the loader ref always points at the latest closure.
  const reloadRef = useRef(null);
  useServerRecovery(() => reloadRef.current?.());

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [sortBy, setSortBy] = useState("recommended")
  const [viewType, setViewType] = useState("grid")
  const [currentImage, setCurrentImage] = useState({})
  const [availabilityFailed, setAvailabilityFailed] = useState(false)
  const [page, setPage] = useState(1)
  const villasRef = useRef([])
  const requestSeqRef = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    const fetchVillas = async () => {
      reloadRef.current = () => { fetchVillas(); loadOffers() }
      const seq = ++requestSeqRef.current
      if (villasRef.current.length === 0) setLoading(true)
      setError(null)
      setAvailabilityFailed(false)
      try {
        // Villas and availability are independent — fetch them in parallel.
        // An availability request failure (network or non-OK) must not hide
        // the villas: it degrades to the "Availability unknown" state.
        const [villaRes, bookingRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/villas`, { signal: controller.signal }),
          checkIn && checkOut
            ? fetch(`${API_BASE_URL}/api/bookings/search?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}`, { signal: controller.signal })
                .catch((err) => {
                  if (err?.name === "AbortError") throw err
                  return { ok: false }
                })
            : Promise.resolve(null),
        ])
        if (seq !== requestSeqRef.current) return // stale response; a newer fetch owns the UI
        if (!villaRes.ok) {
          throw new Error(`Failed to fetch villas (${villaRes.status})`)
        }
        const villaData = await villaRes.json()
        const rawList = Array.isArray(villaData) ? villaData : (villaData.villas || villaData.data || [])

        let filteredList = rawList
        if (destination && destination.trim()) {
          const term = destination.toLowerCase().trim()
          filteredList = filteredList.filter(v =>
            (v.location || '').toLowerCase().includes(term) ||
            (v.name || '').toLowerCase().includes(term)
          )
        }
        // Capacity: villas that cannot fit the searched party are excluded,
        // matching the listing page (the guest count was previously display-only).
        if (hasGuestFilter) {
          filteredList = filteredList.filter(v => Number(v.guests || 0) >= guestsTotal)
        }

        let bookedVillaIds = new Set()
        let availabilityUnknown = false
        if (bookingRes) {
          if (bookingRes.ok) {
            const bookingData = await bookingRes.json()
            if (bookingData.unavailableVillaIds) {
              bookedVillaIds = new Set(bookingData.unavailableVillaIds.map(id => String(id)))
            } else if (bookingData.bookings) {
              bookedVillaIds = new Set(bookingData.bookings.map((b) => String(b.villaId)))
            }
          } else {
            // Availability unknown: say so instead of marking all Available.
            availabilityUnknown = true
          }
        }

        const villaList = filteredList.map((villa) => {
          const villaId = villa.id || villa._id
          if (!villaId) return null
          const isOpal = (villa.name || "").trim().toLowerCase() === "opal villa"
          const images = withCoverFirst(
            (Array.isArray(villa.images) ? villa.images : []).filter(Boolean),
            villa.mainImage
          )
          return {
            ...villa,
            id: villaId,
            _id: villaId,
            images,
            // Opal charges hardcoded tiers, not the DB seed price (see listing).
            price: isOpal ? 40000 : Number(villa.price) || 0,
            rating: Number(villa.rating) || 0,
            amenities: getVillaAmenities(villa),
            bedrooms: villa.bedrooms || 0,
            bathrooms: villa.bathrooms || 0,
          }
        }).filter(Boolean)

        const results = villaList.map((villa) => ({
          ...villa,
          isBooked: bookedVillaIds.has(String(villa._id)) || bookedVillaIds.has(String(villa.id)),
        }))

        if (seq !== requestSeqRef.current) return
        setAvailabilityFailed(availabilityUnknown)
        villasRef.current = results
        setVillas(results)
        setLoading(false)
      } catch (err) {
        if (err.name === "AbortError" || seq !== requestSeqRef.current) return
        setError("Our server is temporarily unavailable — we will be back soon! Please try again in a moment.")
        setLoading(false)
      }
    }

    fetchVillas()
    return () => controller.abort()
  }, [destination, checkIn, checkOut, hasGuestFilter, guestsTotal, loadOffers])

  // Calculate nights of stay
  const calculateNights = () => {
    if (!checkIn || !checkOut) return 0
    const startDate = new Date(checkIn)
    const endDate = new Date(checkOut)
    const diffTime = endDate.getTime() - startDate.getTime()
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24))
  }
  const nights = calculateNights()

  // Format date for display. Search dates are calendar dates (YYYY-MM-DD), so
  // format them in UTC — parsing as local time shifted them a day back for
  // users west of UTC (e.g. "Dec 9" instead of "Dec 10" in New York).
  const formatDate = (dateString) => {
    if (!dateString) return ""
    const date = new Date(`${dateString}T00:00:00Z`)
    if (Number.isNaN(date.getTime())) return ""
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC"
    }).format(date)
  }

  // Sort villas based on selected option
  const sortedVillas = [...villas].sort((a, b) => {
    switch (sortBy) {
      case "price-low":
        return a.price - b.price
      case "price-high":
        return b.price - a.price
      case "rating":
        return b.rating - a.rating
      default:
        return 0 // recommended/default
    }
  })

  const totalPages = Math.max(1, Math.ceil(sortedVillas.length / PAGE_SIZE))
  // Clamp during render too so a new, shorter result set never flashes an
  // empty grid before the page-reset effect runs.
  const currentPage = Math.min(Math.max(1, page), totalPages)
  const pagedVillas = sortedVillas.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const pageItems = (() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1)
    if (currentPage <= 3) return [1, 2, 3, 4, "…", totalPages]
    if (currentPage >= totalPages - 2) return [1, "…", totalPages - 3, totalPages - 2, totalPages - 1, totalPages]
    return [1, "…", currentPage - 1, currentPage, currentPage + 1, "…", totalPages]
  })()
  const goToPage = (n) => {
    setPage(Math.min(Math.max(1, n), totalPages))
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }
  useEffect(() => { setPage(1) }, [destination, checkIn, checkOut, guestsTotal, sortBy, viewType])
  useEffect(() => { if (page > totalPages) setPage(totalPages) }, [page, totalPages])

  // Handle villa image cycling
  const cycleImage = (villaId, direction) => {
    setCurrentImage(prev => {
      const villa = villas.find(v => v._id === villaId)
      if (!villa || !villa.images || villa.images.length <= 1) return prev
      
      const currentIndex = prev[villaId] || 0
      let newIndex
      
      if (direction === 'next') {
        newIndex = (currentIndex + 1) % villa.images.length
      } else {
        newIndex = (currentIndex - 1 + villa.images.length) % villa.images.length
      }
      
      return { ...prev, [villaId]: newIndex }
    })
  }

  // Get current image index for a villa
  const getCurrentImageIndex = (villaId) => {
    return currentImage[villaId] || 0
  }

  return (
    <div className="pt-16 sm:pt-20 min-h-screen bg-white">
      {/* Hero Banner */}
      <div className=" py-8 sm:py-10 md:py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-serif font-light mb-4 sm:mb-6 text-gray-900">
              Luxury Villas in <span className="font-semibold text-yellow-600">{destination || "All Locations"}</span>
            </h1>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-gray-600">
              <div className="flex items-center text-sm sm:text-base">
                <FaRegCalendar className="mr-2 text-yellow-600" />
                <span>
                  {checkIn && checkOut ? (
                    <>
                      {formatDate(checkIn)} — {formatDate(checkOut)}
                      <span className="ml-2 bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full text-xs sm:text-sm font-medium">
                        {nights} Night{nights !== 1 ? "s" : ""}
                      </span>
                    </>
                  ) : (
                    "Any dates"
                  )}
                </span>
              </div>
              
              {hasGuestFilter && (
                <div className="flex items-center ml-4">
                  <FaUsers className="mr-2" />
                  <span>
                    {guestsTotal} Guest{guestsTotal !== 1 ? "s" : ""}
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </div>

      {(searchNotice || availabilityFailed) && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 mb-2">
          <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm flex flex-wrap items-center justify-between gap-3" role="status">
            <span>{searchNotice || `We couldn't verify availability for ${formatDate(checkIn)} — ${formatDate(checkOut)} — showing matching villas without availability filtering.`}</span>
            <Link to="/search-results" className="font-semibold text-yellow-700 underline underline-offset-2 hover:text-yellow-800">
              Clear search
            </Link>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8" ref={resultsRef}>
        {loading ? (
          <div className="flex flex-col justify-center items-center py-20 sm:py-32" role="status" aria-live="polite">
            <div className="relative">
              <div className="animate-spin rounded-full h-16 w-16 sm:h-20 sm:w-20 border-4 border-yellow-100"></div>
              <div className="absolute top-0 left-0 h-16 w-16 sm:h-20 sm:w-20 border-t-4 border-yellow-600 rounded-full animate-spin"></div>
            </div>
            <p className="mt-6 text-gray-600 font-light text-base sm:text-lg">Discovering your perfect villa...</p>
          </div>
        ) : error && villas.length === 0 ? (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-red-50 text-red-700 p-8 rounded-xl my-8 shadow-sm border border-red-200"
            role="alert"
          >
            <h3 className="text-2xl font-serif mb-3">We Encountered an Issue</h3>
            <p className="text-lg">{error}</p>
            <button 
              type="button"
              className="mt-4 px-6 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
              onClick={() => reloadRef.current?.()}
            >
              Try Again
            </button>
          </motion.div>
        ) : villas.length === 0 ? (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-24 bg-white rounded-xl shadow-sm border border-yellow-100"
          >
            <h2 className="text-3xl font-serif font-light mb-4 text-yellow-700">No Villas Available</h2>
            <p className="text-gray-600 mb-8 max-w-lg mx-auto text-lg">
              We couldn't find any available villas matching your search criteria. Try adjusting your dates, location or guests.
            </p>
            <Link 
              to="/" 
              className="inline-block px-8 py-3 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 transition-all shadow-md hover:shadow-lg"
            >
              Browse All Villas
            </Link>
            {hasSearchParams && !searchNotice && !availabilityFailed && (
              <div className="mt-4">
                <Link
                  to="/search-results"
                  className="inline-block px-6 py-2 border border-yellow-300 text-yellow-700 rounded-md hover:bg-yellow-50 transition-colors"
                >
                  Clear search
                </Link>
              </div>
            )}
          </motion.div>
        ) : (
          <>
            {error && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm mb-6 flex flex-wrap items-center justify-between gap-3" role="alert">
                <span>{error}</span>
                <button type="button" onClick={() => reloadRef.current?.()} className="font-semibold underline underline-offset-2 hover:text-amber-900">Retry</button>
              </div>
            )}

            {/* Controls */}
            <div className="flex flex-col md:flex-row justify-between items-center mb-8">
              <div className="text-xl font-serif text-yellow-700 mb-4 md:mb-0">
                Found <span className="font-semibold">{villas.length}</span> luxury villas
              </div>
              
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <div className="relative">
                  <select 
                    aria-label="Sort villas"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="appearance-none bg-white border border-yellow-100 text-sm sm:text-base rounded-lg px-3 sm:px-4 py-2 pr-10 focus:outline-none focus:ring-2 focus:ring-yellow-200 focus:border-yellow-200 text-gray-700"
                  >
                    <option value="recommended">Recommended</option>
                    <option value="price-low">Price: Low to High</option>
                    <option value="price-high">Price: High to Low</option>
                    <option value="rating">Top Rated</option>
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-yellow-700">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                    </svg>
                  </div>
                </div>
                
                <div className="flex border border-yellow-200 rounded-md overflow-hidden">
                  <button 
                    type="button" aria-label="Grid view" aria-pressed={viewType === 'grid'}
                    onClick={() => setViewType('grid')} 
                    className={`px-3 py-2 flex items-center ${viewType === 'grid' ? 'bg-yellow-100 text-yellow-700' : 'bg-white text-gray-600'}`}
                  >
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">
                      <path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"></path>
                    </svg>
                  </button>
                  <button 
                    type="button" aria-label="List view" aria-pressed={viewType === 'list'}
                    onClick={() => setViewType('list')} 
                    className={`px-3 py-2 flex items-center ${viewType === 'list' ? 'bg-yellow-100 text-yellow-700' : 'bg-white text-gray-600'}`}
                  >
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">
                      <path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd"></path>
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            {/* Villa Results */}
            <motion.div 
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              className={viewType === 'grid' 
                ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 md:gap-8" 
                : "flex flex-col space-y-4 sm:space-y-6 md:space-y-8"
              }
            >
              {pagedVillas.map((villa) => (
                <motion.div 
                  key={villa._id} 
                  variants={itemVariants}
                  className={`group bg-white rounded-xl overflow-hidden shadow-lg hover:shadow-xl transition-shadow duration-300 border border-yellow-50 flex ${viewType === 'list' ? 'flex-col sm:flex-row' : 'flex-col'}`}
                >
                  {/* Image Container */}
                  <div 
                    className={`relative overflow-hidden ${viewType === 'list' ? 'w-full sm:w-2/5' : 'w-full'}`}
                    style={{ height: viewType === 'list' ? '280px' : '220px' }}
                  >
                    {villa.images.length > 0 ? (
                      <img
                        src={storageThumbUrl(villa.images[getCurrentImageIndex(villa._id)])}
                        alt={villa.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        onError={(e) => {
                          if (e.currentTarget.dataset.fbk) return
                          e.currentTarget.dataset.fbk = "1"
                          e.currentTarget.src = "/placeholder.svg"
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-400 bg-gray-100">No Image Available</div>
                    )}

                    {/* Image Navigation */}
                    {villa.images.length > 1 && (
                      <>
                        <button 
                          type="button" aria-label={`Previous image of ${villa.name}`}
                          onClick={() => cycleImage(villa._id, 'prev')}
                          className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/80 rounded-full p-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-300"
                        >
                          <svg className="w-4 h-4 text-gray-800" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"></path>
                          </svg>
                        </button>
                        <button 
                          type="button" aria-label={`Next image of ${villa.name}`}
                          onClick={() => cycleImage(villa._id, 'next')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/80 rounded-full p-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-300"
                        >
                          <svg className="w-4 h-4 text-gray-800" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
                          </svg>
                        </button>
                      </>
                    )}
                    
                    {/* Image Indicators */}
                    {villa.images.length > 1 && (
                      <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5">
                        {villa.images.map((_, index) => (
                          <div 
                            key={index} 
                            className={`h-1.5 w-1.5 rounded-full ${getCurrentImageIndex(villa._id) === index ? 'bg-white' : 'bg-white/40'}`}
                          ></div>
                        ))}
                      </div>
                    )}
                    
                    {/* Rating Badge (only when actually rated) */}
                    {villa.rating > 0 && (
                      <div className="absolute top-3 right-3 bg-white/90 rounded-full px-2 py-1 flex items-center shadow-md">
                        <FaStar className="text-yellow-600 mr-1" />
                        <span className="font-medium text-sm">{villa.rating}</span>
                      </div>
                    )}

                    {/* Availability Badge — asserted only when dates were checked */}
                    {villa.isBooked ? (
                      <div className="absolute top-3 left-3 px-3 py-1 rounded-full text-xs font-medium shadow-md bg-red-100 text-red-800 border border-red-200">
                        Not Available
                      </div>
                    ) : checkIn && checkOut ? (
                      availabilityFailed ? (
                        <div className="absolute top-3 left-3 px-3 py-1 rounded-full text-xs font-medium shadow-md bg-amber-100 text-amber-800 border border-amber-200">
                          Availability unknown
                        </div>
                      ) : (
                        <div className="absolute top-3 left-3 px-3 py-1 rounded-full text-xs font-medium shadow-md bg-green-100 text-green-800 border border-green-200">
                          Available
                        </div>
                      )
                    ) : null}
                  </div>
                  
                  {/* Content */}
                  <div className={`p-4 sm:p-6 flex flex-col ${viewType === 'list' ? 'w-full sm:w-3/5' : 'w-full'}`}>
                    <div className="flex justify-between items-start mb-2 sm:mb-3">
                      <h3 className="text-lg sm:text-xl font-serif font-medium text-gray-900">{villa.name}</h3>
                    </div>
                    
                    {villa.location && (
<div className="flex items-center text-gray-500 mb-3 sm:mb-4 text-sm sm:text-base">
                      <FaMapMarkerAlt className="mr-1 text-yellow-600" />
                      <span>{villa.location}</span>
                    </div>
                    )}
                    
                    <div className={`flex gap-2 sm:gap-3 mb-3 sm:mb-4 flex-wrap ${viewType === 'list' ? 'mb-auto' : ''}`}>
                      {villa.bedrooms > 0 && (
<div className="flex items-center bg-yellow-50/50 px-2 py-1 rounded-md border border-yellow-100/50">
                        <FaBed className="mr-1 text-yellow-600" />
                        <span className="text-xs sm:text-sm text-gray-700">{villa.bedrooms} Bedrooms</span>
                      </div>
                      )}
                      {villa.bathrooms > 0 && (
<div className="flex items-center bg-yellow-50/50 px-2 py-1 rounded-md border border-yellow-100/50">
                        <FaBath className="mr-1 text-yellow-600" />
                        <span className="text-xs sm:text-sm text-gray-700">{villa.bathrooms} Bathrooms</span>
                      </div>
                      )}
                    </div>
                    
                    {villa.description && (
                      <div className="text-gray-600 mb-4 line-clamp-2">{villa.description}</div>
                    )}
                    
                    {/* Amenities */}
                    <div className="flex flex-wrap gap-2 sm:gap-3 mb-3 sm:mb-4">
                      {villa.amenities.map((amenity, index) => {
                        const label = typeof amenity === "string"
                          ? amenity
                          : amenity?.label || amenity?.name || ""
                        if (!label) return null
                        return (
                          <div key={`${label}-${index}`} className="flex items-center text-xs sm:text-sm text-gray-600">
                            {typeof amenity === "object" && amenity.icon && (
                              <span className="text-yellow-600">{amenity.icon}</span>
                            )}
                            <span className="ml-1">{label}</span>
                          </div>
                        )
                      })}
                    </div>
                    
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                      <div>
                        {!(Number(villa.price) > 0) ? (
                          <span className="text-sm sm:text-base font-semibold text-gray-500">Price on request</span>
                        ) : offerPriceFor(villa) > 0 && offerPriceFor(villa) < Number(villa.price) ? (
                          <>
                            <span className="text-sm sm:text-base text-gray-400 line-through mr-2">₹{Number(villa.price || 0).toLocaleString('en-IN')}</span>
                            <span className="text-xl sm:text-2xl font-semibold text-green-600">₹{offerPriceFor(villa).toLocaleString('en-IN')}</span>
                            <span className="ml-2 align-middle text-[10px] font-semibold text-green-600 bg-green-50 border border-green-200 rounded px-1 py-0.5">Offer Price</span>
                          </>
                        ) : (
                          <span className="text-xl sm:text-2xl font-semibold text-yellow-600">₹{Number(villa.price || 0).toLocaleString('en-IN')}</span>
                        )}
                        {Number(villa.price) > 0 && <span className="text-gray-500 text-xs sm:text-sm"> / night</span>}
                      </div>
                      
                      {villa.isBooked ? (
                        <span className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-sm sm:text-base bg-gray-100 text-gray-500 cursor-not-allowed" aria-disabled="true">
                          Not Available
                        </span>
                      ) : (
                        <Link
                          to={`/villa/${villa._id}`}
                          className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg transition-all text-sm sm:text-base bg-yellow-600 hover:bg-yellow-700 text-white shadow hover:shadow-md hover:shadow-yellow-100"
                        >
                          View Details
                        </Link>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </motion.div>

            {/* Pagination */}
            {totalPages > 1 && (
              <nav className="flex flex-wrap items-center justify-center gap-2 mt-10" aria-label="Search results pages">
                <button type="button" disabled={currentPage <= 1} onClick={() => goToPage(currentPage - 1)} className="px-4 py-2 rounded-lg border border-yellow-200 text-sm font-semibold text-gray-700 hover:border-yellow-500 hover:text-yellow-700 disabled:opacity-40 disabled:pointer-events-none transition-colors">
                  Previous
                </button>
                {pageItems.map((item, i) =>
                  item === "…" ? (
                    <span key={`ellipsis-${i}`} className="px-1 text-gray-400">…</span>
                  ) : (
                    <button key={item} type="button" onClick={() => goToPage(item)} aria-current={item === currentPage ? "page" : undefined} className={`min-w-[2.5rem] px-3 py-2 rounded-lg border text-sm font-semibold transition-colors ${item === currentPage ? "bg-yellow-600 border-yellow-600 text-white" : "border-yellow-200 text-gray-700 hover:border-yellow-500 hover:text-yellow-700"}`}>
                      {item}
                    </button>
                  ),
                )}
                <button type="button" disabled={currentPage >= totalPages} onClick={() => goToPage(currentPage + 1)} className="px-4 py-2 rounded-lg border border-yellow-200 text-sm font-semibold text-gray-700 hover:border-yellow-500 hover:text-yellow-700 disabled:opacity-40 disabled:pointer-events-none transition-colors">
                  Next
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default SearchResults