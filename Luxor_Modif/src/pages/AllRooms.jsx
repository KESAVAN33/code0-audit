
import { useState, useEffect, useRef, useCallback, useMemo } from "react"
import { useServerRecovery } from "../context/ServerStatusContext"
import { ChevronDown, ChevronLeft, ChevronRight, Heart } from "lucide-react"
import PhotoGallery from "./PhotoGallery"
import { useNavigate, useSearchParams, useLocation } from "react-router-dom"
import { useAuth } from "../context/AuthContext"
import { API_BASE_URL } from "../config/api"
import { fetchVillasCached } from "../utils/apiClient"
import { toast } from "../utils/toast"
import { withCoverFirst, storageThumbUrl } from "../utils/villaImageUtils"
import { fetchAllActiveOffers, lowestOfferAmountForDate } from "../utils/offersApi"

// Custom CSS animations
const styles = `
  @keyframes fadeInUp {
    from {
      opacity: 0;
      transform: translateY(30px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  @keyframes slideInLeft {
    from {
      opacity: 0;
      transform: translateX(-30px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }
  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  @keyframes searchStretch {
    from {
      transform: scale(1);
    }
    to {
      transform: scale(1.02);
    }
  }
  .animate-fadeInUp {
    animation: fadeInUp 0.6s ease-out forwards;
  }
  .animate-slideInLeft {
    animation: slideInLeft 0.5s ease-out forwards;
  }
  .animate-fadeIn {
    animation: fadeIn 0.4s ease-out forwards;
  }
  .animate-searchStretch {
    animation: searchStretch 0.3s ease-out forwards;
  }
  .slider::-webkit-slider-thumb {
    appearance: none;
    height: 20px;
    width: 20px;
    border-radius: 50%;
    background: #000000;
    cursor: pointer;
    transition: all 0.3s ease;
  }
  .slider::-webkit-slider-thumb:hover {
    transform: scale(1.2);
  }
  .line-clamp-1 {
    overflow: hidden;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 1;
  }
  .search-bar:focus-within {
    transform: scale(1.02);
  }
  .filter-sidebar::-webkit-scrollbar {
    width: 0px;
    background: transparent;
  }
  .filter-sidebar::-webkit-scrollbar-track {
    background: transparent;
  }
  .filter-sidebar::-webkit-scrollbar-thumb {
    background: transparent;
  }
  .filter-sidebar::-webkit-scrollbar-thumb:hover {
    background: transparent;
  }
  .hide-scrollbar {
    -ms-overflow-style: none;
    scrollbar-width: none;
  }
  .hide-scrollbar::-webkit-scrollbar {
    display: none;
  }
`

// Inject styles
if (typeof document !== "undefined") {
  const styleSheet = document.createElement("style")
  styleSheet.innerText = styles
  document.head.appendChild(styleSheet)
}
import "react-date-range/dist/styles.css"
import "react-date-range/dist/theme/default.css"

// Villa image collections (keeping your existing image imports)
const villaImageCollections = {
  "Amrith Palace": [
    "/AmrithPalace/AP8.jpg",
    "/AmrithPalace/AP2.jpg",
    "/AmrithPalace/AP3.jpg",
    "/AmrithPalace/AP4.jpg",
    "/AmrithPalace/AP5.jpg",
    "/AmrithPalace/AP6.jpg",
    "/AmrithPalace/AP7.jpg",
    "/AmrithPalace/AP1.jpg",
    "/AmrithPalace/AP9.jpg",
    "/AmrithPalace/AP10.jpg",
    "/AmrithPalace/AP11.jpg",
    "/AmrithPalace/AP12.jpg",
    "/AmrithPalace/AP13.jpg",
    "/AmrithPalace/AP14.jpg",
    "/AmrithPalace/AP15.jpg",
    "/AmrithPalace/AP16.jpg",
    "/AmrithPalace/AP17.jpg",
    "/AmrithPalace/AP18.jpg",
    "/AmrithPalace/AP19.jpg",
    "/AmrithPalace/AP20.jpg",
    "/AmrithPalace/AP21.jpg",
    "/AmrithPalace/AP22.jpg",
    "/AmrithPalace/AP23.jpg",
    "/AmrithPalace/AP24.jpg",
    "/AmrithPalace/AP25.jpg",
    "/AmrithPalace/AP26.jpg",
    "/AmrithPalace/AP27.jpg",
    "/AmrithPalace/AP28.jpg",
    "/AmrithPalace/AP29.jpg",
    "/AmrithPalace/AP30.jpg",
  ],
  "East Coast Villa": [
    "/eastcoastvilla/EC1.jpg",
    "/eastcoastvilla/EC2.jpg",
    "/eastcoastvilla/EC3.jpg",
    "/eastcoastvilla/EC4.jpg",
    "/eastcoastvilla/EC5.jpg",
    "/eastcoastvilla/EC6.jpg",
    "/eastcoastvilla/EC7.jpg",
    "/eastcoastvilla/EC8.jpg",
    "/eastcoastvilla/EC9.jpg",
    "/eastcoastvilla/EC10.jpg",
    "/eastcoastvilla/EC11.jpg",
    "/eastcoastvilla/EC12.jpg",
    "/eastcoastvilla/EC13.jpg",
    "/eastcoastvilla/EC14.jpg",
    "/eastcoastvilla/EC15.jpg",
  ],
  "Ram Water Villa": [
    "/ramwatervilla/RW19.jpg",
    "/ramwatervilla/RW2.jpg",
    "/ramwatervilla/RW3.jpg",
    "/ramwatervilla/RW4.jpg",
    "/ramwatervilla/RW5.jpg",
    "/ramwatervilla/RW6.jpg",
    "/ramwatervilla/RW7.jpg",
    "/ramwatervilla/RW8.jpg",
    "/ramwatervilla/RW9.jpg",
    "/ramwatervilla/RW10.jpg",
    "/ramwatervilla/RW11.jpg",
    "/ramwatervilla/RW13.jpg",
    "/ramwatervilla/RW14.jpg",
    "/ramwatervilla/RW15.jpg",
    "/ramwatervilla/RW16.jpg",
    "/ramwatervilla/RW17.jpg",
    "/ramwatervilla/RW18.jpg",
    "/ramwatervilla/RW1.jpg",
  ],
  "Empire Anand Villa Samudra": [
    "/empireanandvillasamudra/anandvilla1.jpg",
    "/empireanandvillasamudra/anandvilla2.jpg",
    "/empireanandvillasamudra/anandvilla3.jpg",
    "/empireanandvillasamudra/anandvilla4.jpg",
    "/empireanandvillasamudra/anandvilla5.jpg",
    "/empireanandvillasamudra/anandvilla6.jpg",
    "/empireanandvillasamudra/anandvilla7.jpg",
    "/empireanandvillasamudra/anandvilla8.jpg",
    "/empireanandvillasamudra/anandvilla9.jpg",
    "/empireanandvillasamudra/anandvilla10.jpg",
    "/empireanandvillasamudra/anandvilla11.jpg",
    "/empireanandvillasamudra/anandvilla12.jpg",
    "/empireanandvillasamudra/anandvilla13.jpg",
    "/empireanandvillasamudra/anandvilla14.jpg",
    "/empireanandvillasamudra/anandvilla15.jpg",
    "/empireanandvillasamudra/anandvilla16.jpg",
  ],
  "Lavish Villa I": [
    "/LavishVilla 1/lvone18.jpg",
    "/LavishVilla 1/lvone2.jpg",
    "/LavishVilla 1/lvone3.jpg",
    "/LavishVilla 1/lvone4.jpg",
    "/LavishVilla 1/lvone5.jpg",
    "/LavishVilla 1/lvone6.jpg",
    "/LavishVilla 1/lvone7.jpg",
    "/LavishVilla 1/lvone8.jpg",
    "/LavishVilla 1/lvone9.jpg",
    "/LavishVilla 1/lvone10.jpg",
    "/LavishVilla 1/lvone11.jpg",
    "/LavishVilla 1/lvone12.jpg",
    "/LavishVilla 1/lvone13.jpg",
    "/LavishVilla 1/lvone14.jpg",
    "/LavishVilla 1/lvone15.jpg",
    "/LavishVilla 1/lvone16.jpg",
    "/LavishVilla 1/lvone17.jpg",
    "/LavishVilla 1/lvone1.jpg",
    "/LavishVilla 1/lvone19.jpg",
    "/LavishVilla 1/lvone20.jpg",
    "/LavishVilla 1/lvone21.jpg",
    "/LavishVilla 1/lvone22.jpg",
  ],
  "Lavish Villa II": [
    "/LavishVilla 2/lvtwo4.jpg",
    "/LavishVilla 2/lvtwo2.jpg",
    "/LavishVilla 2/lvtwo3.jpg",
    "/LavishVilla 2/lvtwo1.jpg",
    "/LavishVilla 2/lvtwo5.jpg",
    "/LavishVilla 2/lvtwo6.jpg",
    "/LavishVilla 2/lvtwo7.jpg",
    "/LavishVilla 2/lvtwo8.jpg",
    "/LavishVilla 2/lvtwo9.jpg",
    "/LavishVilla 2/lvtwo10.jpg",
    "/LavishVilla 2/lvtwo11.jpg",
    "/LavishVilla 2/lvtwo12.jpg",
    "/LavishVilla 2/lvtwo13.jpg",
    "/LavishVilla 2/lvtwo14.jpg",
    "/LavishVilla 2/lvtwo15.jpg",
    "/LavishVilla 2/lvtwo16.jpg",
    "/LavishVilla 2/lvtwo17.jpg",
    "/LavishVilla 2/lvtwo18.jpg",
    "/LavishVilla 2/lvtwo19.jpg",
    "/LavishVilla 2/lvtwo20.jpg",
    "/LavishVilla 2/lvtwo21.jpg",
    "/LavishVilla 2/lvtwo22.jpg",
  ],
  "Lavish Villa III": [
    "/LavishVilla 3/lvthree17.jpg",
    "/LavishVilla 3/lvthree2.jpg",
    "/LavishVilla 3/lvthree3.jpg",
    "/LavishVilla 3/lvthree4.jpg",
    "/LavishVilla 3/lvthree5.jpg",
    "/LavishVilla 3/lvthree6.jpg",
    "/LavishVilla 3/lvthree7.jpg",
    "/LavishVilla 3/lvthree8.jpg",
    "/LavishVilla 3/lvthree9.jpg",
    "/LavishVilla 3/lvthree10.jpg",
    "/LavishVilla 3/lvthree12.jpg",
    "/LavishVilla 3/lvthree13.jpg",
    "/LavishVilla 3/lvthree14.jpg",
    "/LavishVilla 3/lvthree15.jpg",
    "/LavishVilla 3/lvthree16.jpg",
    "/LavishVilla 3/lvthree11.jpg",
    "/LavishVilla 3/lvthree18.jpg",
  ],
  "Opal Villa": [
    "/opal/opal5.jpg",
    "/opal/opal1.jpg",
    "/opal/opal2.jpg",
    "/opal/opal3.jpg",
    "/opal/opal4.jpg",
    "/opal/opal6.jpg",
    "/opal/opal7.jpg",
    "/opal/opal8.jpg",
    "/opal/opal9.jpg",
    "/opal/opal10.jpg",
    "/opal/opal11.jpg",
    "/opal/opal12.jpg",
    "/opal/opal13.jpg",
    "/opal/opal14.jpg",
    "/opal/opal15.jpg",
    "/opal/opal16.jpg",
    "/opal/opal17.jpg",
    "/opal/opal18.jpg",
    "/opal/opal19.jpg",
    "/opal/opal20.jpg",
    "/opal/opal21.jpg",
    "/opal/opal22.jpg",
  ],
  "Hermes Villa 4Bhk": [
    "/hermesvilla/hermes1.jpg", "/hermesvilla/hermes2.jpg", "/hermesvilla/hermes3.jpg", "/hermesvilla/hermes4.jpg",
    "/hermesvilla/hermes5.jpg", "/hermesvilla/hermes6.jpg", "/hermesvilla/hermes7.jpg", "/hermesvilla/hermes8.jpg",
    "/hermesvilla/hermes9.jpg", "/hermesvilla/hermes10.jpg", "/hermesvilla/hermes11.jpg", "/hermesvilla/hermes12.jpg",
    "/hermesvilla/hermes13.jpg", "/hermesvilla/hermes14.jpg", "/hermesvilla/hermes15.jpg", "/hermesvilla/hermes16.jpg",
    "/hermesvilla/hermes17.jpg", "/hermesvilla/hermes18.jpg", "/hermesvilla/hermes19.jpg", "/hermesvilla/hermes20.jpg",
    "/hermesvilla/hermes21.jpg",
  ],
  "Ram New Water Villa 5Bhk": [
    "/ramnewwatervilla/ramnew1.jpg", "/ramnewwatervilla/ramnew2.jpg", "/ramnewwatervilla/ramnew3.jpg", "/ramnewwatervilla/ramnew4.jpg",
    "/ramnewwatervilla/ramnew5.jpg", "/ramnewwatervilla/ramnew6.jpg", "/ramnewwatervilla/ramnew7.jpg", "/ramnewwatervilla/ramnew8.jpg",
    "/ramnewwatervilla/ramnew9.jpg", "/ramnewwatervilla/ramnew10.jpg", "/ramnewwatervilla/ramnew11.jpg", "/ramnewwatervilla/ramnew12.jpg",
    "/ramnewwatervilla/ramnew13.jpg", "/ramnewwatervilla/ramnew14.jpg", "/ramnewwatervilla/ramnew15.jpg", "/ramnewwatervilla/ramnew16.jpg",
    "/ramnewwatervilla/ramnew17.jpg", "/ramnewwatervilla/ramnew18.jpg", "/ramnewwatervilla/ramnew19.jpg", "/ramnewwatervilla/ramnew20.jpg",
    "/ramnewwatervilla/ramnew21.jpg",
  ],
  "Rooftop Villa 2Bhk": [
    "/rooftopvilla/rooftop1.jpg", "/rooftopvilla/rooftop2.jpg", "/rooftopvilla/rooftop3.jpg", "/rooftopvilla/rooftop4.jpg",
    "/rooftopvilla/rooftop5.jpg", "/rooftopvilla/rooftop6.jpg", "/rooftopvilla/rooftop7.jpg", "/rooftopvilla/rooftop8.jpg",
    "/rooftopvilla/rooftop9.jpg", "/rooftopvilla/rooftop10.jpg", "/rooftopvilla/rooftop11.jpg", "/rooftopvilla/rooftop12.jpg",
    "/rooftopvilla/rooftop13.jpg", "/rooftopvilla/rooftop14.jpg", "/rooftopvilla/rooftop15.jpg", "/rooftopvilla/rooftop16.jpg",
    "/rooftopvilla/rooftop17.jpg", "/rooftopvilla/rooftop18.jpg", "/rooftopvilla/rooftop19.jpg", "/rooftopvilla/rooftop20.jpg",
    "/rooftopvilla/rooftop21.jpg", "/rooftopvilla/rooftop22.jpg", "/rooftopvilla/rooftop23.jpg",
  ],
}

// Main Component
const PAGE_SIZE = 6

const AllRooms = () => {
  const [villas, setVillas] = useState([])
  const [activeOffers, setActiveOffers] = useState([])
  const [favorites, setFavorites] = useState(new Set())
  const [sortBy, setSortBy] = useState("Featured")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [availabilityFailed, setAvailabilityFailed] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { isAuthenticated, authToken } = useAuth()
  const guestsParam = searchParams.get("guests")

  // Hero search params: validate once here. Invalid, reversed or past ranges
  // are ignored (with a notice) instead of silently showing every villa as
  // "available" for those dates.
  const rawCheckIn = searchParams.get("checkIn") || ""
  const rawCheckOut = searchParams.get("checkOut") || ""
  const todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
  let validCheckIn = null
  let validCheckOut = null
  let searchNotice = ""
  const isValidIsoDate = (str) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false
    const [y, m, d] = str.split("-").map(Number)
    const dt = new Date(Date.UTC(y, m - 1, d))
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
  }
  if (rawCheckIn || rawCheckOut) {
    if (!isValidIsoDate(rawCheckIn) || !isValidIsoDate(rawCheckOut)) {
      searchNotice = "Those dates look invalid — showing all villas instead."
    } else if (rawCheckOut <= rawCheckIn) {
      searchNotice = "Check-out must be after check-in — showing all villas instead."
    } else if (rawCheckIn < todayIST) {
      searchNotice = "Those dates are in the past — showing all villas instead."
    } else {
      validCheckIn = rawCheckIn
      validCheckOut = rawCheckOut
    }
  }
  const guestsNumber = Number(guestsParam)
  const guestsFilter = guestsParam && guestsParam !== "Any" && Number.isInteger(guestsNumber) && guestsNumber > 0 ? guestsNumber : null
  const guestsInvalid = Boolean(guestsParam && guestsParam !== "Any" && guestsFilter === null)
  // Offers are priced for the searched check-in date when present, else today (IST).
  const offerDateStr = validCheckIn || todayIST
  const offerPriceFor = (villa) => lowestOfferAmountForDate(activeOffers, villa.name, offerDateStr)
  const formatChipDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })

  // Filter states
  const [priceRange, setPriceRange] = useState([0, null])
  const [selectedTypes, setSelectedTypes] = useState([])
  const [selectedBedrooms, setSelectedBedrooms] = useState("Any")
  const [selectedAmenities, setSelectedAmenities] = useState([])

  // UI states
  const [showTypeFilter, setShowTypeFilter] = useState(true)
  const [cardImageIndexes, setCardImageIndexes] = useState({})
  const [showPhotoGallery, setShowPhotoGallery] = useState(false)
  const [selectedVilla, setSelectedVilla] = useState(null)
  const [page, setPage] = useState(1)

  const villasRef = useRef([])
  const requestSeqRef = useRef(0)

  // Local image collections are only a fallback when the DB has no images.
  const getBestMatchingVillaImages = (villaName) => {
    if (villaImageCollections[villaName]) {
      return villaImageCollections[villaName]
    }
    const lowercaseVillaName = (villaName || "").toLowerCase().trim()
    for (const [key, imageArray] of Object.entries(villaImageCollections)) {
      if (key.toLowerCase().trim() === lowercaseVillaName) {
        return imageArray
      }
    }
    for (const [key, imageArray] of Object.entries(villaImageCollections)) {
      if (lowercaseVillaName.includes(key.toLowerCase()) || key.toLowerCase().includes(lowercaseVillaName)) {
        return imageArray
      }
    }
    const nameKeywords = {
      hermes: "Hermes Villa 4Bhk",
      rooftop: "Rooftop Villa 2Bhk",
      "ram new": "Ram New Water Villa 5Bhk",
      "new ram": "Ram New Water Villa 5Bhk",
      ramnew: "Ram New Water Villa 5Bhk",
      opal: "Opal Villa",
      amrith: "Amrith Palace",
      palace: "Amrith Palace",
      "east coast": "East Coast Villa",
      eastcoast: "East Coast Villa",
      "ram water": "Ram Water Villa",
      ramwater: "Ram Water Villa",
      empire: "Empire Anand Villa Samudra",
      anand: "Empire Anand Villa Samudra",
      samudra: "Empire Anand Villa Samudra",
    }
    for (const [keyword, villaKey] of Object.entries(nameKeywords)) {
      if (lowercaseVillaName.includes(keyword)) {
        return villaImageCollections[villaKey]
      }
    }
    return null
  }

  const fetchVillas = useCallback(async (force = false) => {
    const seq = ++requestSeqRef.current
    if (villasRef.current.length === 0) setLoading(true)
    setAvailabilityFailed(false)
    try {
      const [data, availabilityResponse] = await Promise.all([
        fetchVillasCached(force),
        validCheckIn && validCheckOut
          ? fetch(`${API_BASE_URL}/api/bookings/search?checkIn=${encodeURIComponent(validCheckIn)}&checkOut=${encodeURIComponent(validCheckOut)}`).catch(() => null)
          : Promise.resolve(null),
      ])
      if (seq !== requestSeqRef.current) return // stale response; a newer fetch owns the UI
      const villaList = Array.isArray(data) ? data : (data.villas || data.data || [])

      let unavailableIds = new Set()
      if (validCheckIn && validCheckOut) {
        if (availabilityResponse && availabilityResponse.ok) {
          const availabilityData = await availabilityResponse.json().catch(() => null)
          if (availabilityData) {
            unavailableIds = new Set(availabilityData.unavailableVillaIds || [])
          } else {
            setAvailabilityFailed(true)
          }
        } else {
          // Availability unknown: show everything, but say so (see the
          // notice under the toolbar) rather than implying every villa is
          // free for those dates.
          setAvailabilityFailed(true)
        }
      }

      // DB/Supabase images first (cover = order 1); local collections only as fallback
      const transformedData = villaList.filter((villa) => !unavailableIds.has(String(villa.id || villa._id))).map((villa, index) => {
        let images
        const villaName = villa.name || ""
        if (Array.isArray(villa.images) && villa.images.length > 0) {
          images = withCoverFirst(villa.images, villa.mainImage)
        } else if (villa.mainImage) {
          images = [villa.mainImage]
        } else {
          images = getBestMatchingVillaImages(villaName) || []
        }
        const generatedId = villa.id || villa._id || `villa-${(villa.name || "").toLowerCase().replace(/\s+/g, "-")}-${index}`
        const isOpal = (villa.name || "").trim().toLowerCase() === "opal villa"
        let price = Number(villa.price) || 0
        let weekdayPrice = Number(villa.weekdayPrice) || price
        let weekendPrice = Number(villa.weekendPrice) || Number(villa.weekendprice) || 0
        if (isOpal) {
          price = 40000
          weekdayPrice = 40000
          weekendPrice = 45000
        }
        let amenities = []
        if (Array.isArray(villa.amenities)) {
          amenities = villa.amenities
        } else if (villa.facilities && Array.isArray(villa.facilities)) {
          amenities = villa.facilities.map((facility) => facility.name || facility)
        }
        return {
          id: generatedId,
          _id: villa._id,
          name: villa.name || `Villa ${index + 1}`,
          location: villa.location || "",
          price: price,
          weekdayPrice: weekdayPrice,
          weekendPrice: weekendPrice,
          description: villa.description || "",
          images: images,
          mainImage: villa.mainImage || images[0] || null,
          guests: villa.guests || 0,
          bedrooms: villa.bedrooms || 0,
          bathrooms: villa.bathrooms || villa.bedrooms || 0,
          rating: Number(villa.rating) || 0,
          amenities: amenities.length > 0 ? amenities : [],
          type: villa.type || "VILLA",
          createdAt: villa.createdAt || "",
        }
      })

      villasRef.current = transformedData
      setVillas(transformedData)
      setError(null)
      setLoading(false)
    } catch (err) {
      if (seq !== requestSeqRef.current) return
      console.error("Error fetching villas:", err)
      setError(new Error(err instanceof TypeError
        ? "Cannot reach the server. Please check your connection and try again."
        : "We couldn't load the villas right now. Please try again in a moment."))
      setLoading(false)
    }
  }, [validCheckIn, validCheckOut])

  const loadOffers = useCallback(async (force = false) => {
    const res = await fetchAllActiveOffers(force ? { force: true } : undefined)
    if (res.offers) setActiveOffers(res.offers)
  }, [])

  useEffect(() => {
    fetchVillas()
    loadOffers()
  }, [fetchVillas, loadOffers])

  // Refetch automatically when the server recovers from an outage (no hard
  // refresh needed); the ref always points at the latest loaders.
  const reloadRef = useRef(null)
  useEffect(() => {
    reloadRef.current = () => { fetchVillas(true); loadOffers(true) }
  })
  useServerRecovery(() => reloadRef.current?.())

  // Favorite villa IDs for the signed-in user (cleared on sign-out).
  // Deduped per token while in flight: React StrictMode runs mount effects
  // twice in dev, and the same request must not fire twice.
  const favoritesReqRef = useRef({ token: null, promise: null })
  useEffect(() => {
    if (!isAuthenticated || !authToken) {
      favoritesReqRef.current = { token: null, promise: null }
      setFavorites(new Set())
      return
    }
    let cancelled = false
    if (!favoritesReqRef.current.promise || favoritesReqRef.current.token !== authToken) {
      const promise = fetch(`${API_BASE_URL}/api/users/favorites`, { headers: { Authorization: `Bearer ${authToken}` } })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
      favoritesReqRef.current = { token: authToken, promise }
    }
    favoritesReqRef.current.promise.then((data) => {
      if (!cancelled && data?.success) {
        setFavorites(new Set((data.favorites || []).map((f) => String(f.villaId || f.villa_id || "")).filter(Boolean)))
      }
    })
    return () => { cancelled = true }
  }, [isAuthenticated, authToken])

  const clearSearchParams = () => {
    const params = new URLSearchParams(searchParams)
    params.delete("checkIn")
    params.delete("checkOut")
    params.delete("guests")
    setSearchParams(params, { replace: true })
  }

  // Close handler for photo gallery. Deliberately does NOT navigate: the
  // gallery never pushed a history entry, and navigating to the bare
  // pathname would strip ?checkIn/?guests from the URL.
  const closePhotoGallery = (e) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    setShowPhotoGallery(false)
    setSelectedVilla(null)
    document.body.style.overflow = "unset"
    document.body.classList.remove("modal-open")
  }

  // Featured order: exact name match first, then whole-phrase match, so
  // "Lavish Villa I" never claims "Lavish Villa II/III".
  function sortVillasByPreferredOrder(list) {
    const preferredOrder = [
      "Empire Anand Villa Samudra",
      "Amrith Palace",
      "East Coast Villa",
      "Ram Water Villa",
      "Lavish Villa I",
      "Lavish Villa II",
      "Lavish Villa III",
      "Opal Villa",
      "Hermes Villa 4Bhk",
      "Ram New Water Villa 5Bhk",
      "Rooftop Villa 2Bhk",
    ]
    const rank = (villa) => {
      const n = (villa.name || "").toLowerCase().trim()
      for (let i = 0; i < preferredOrder.length; i++) {
        if (n === preferredOrder[i].toLowerCase()) return i
      }
      for (let i = 0; i < preferredOrder.length; i++) {
        const p = preferredOrder[i].toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        if (new RegExp(`(?<![a-z])${p}(?![a-z])`).test(n)) return i
      }
      return preferredOrder.length
    }
    return [...list].sort((a, b) => rank(a) - rank(b))
  }

  const maxPriceCeil = useMemo(() => {
    const max = villas.reduce((mx, v) => Math.max(mx, Number(v.price) || 0), 0)
    return Math.max(10000, Math.ceil(max / 5000) * 5000)
  }, [villas])
  const maxBedrooms = useMemo(() => villas.reduce((mx, v) => Math.max(mx, v.bedrooms || 0), 0), [villas])
  const allAmenities = useMemo(
    () => [...new Set(villas.flatMap((v) => v.amenities || []))].sort((a, b) => a.localeCompare(b)),
    [villas],
  )

  // Single derived pipeline: every filter/sort/search combines here, so no
  // two effects can overwrite each other's results.
  const filteredVillas = useMemo(() => {
    const searchLower = searchTerm.toLowerCase().trim()
    const filtered = villas.filter((villa) => {
      const upperPrice = priceRange[1] == null ? Infinity : priceRange[1]
      if (villa.price < priceRange[0] || villa.price > upperPrice) return false
      if (selectedTypes.length > 0 && !selectedTypes.some((type) => (villa.location || "").toLowerCase().includes(type.toLowerCase()))) return false
      if (selectedBedrooms !== "Any" && villa.bedrooms !== Number.parseInt(selectedBedrooms)) return false
      if (guestsFilter !== null && (villa.guests || 0) < guestsFilter) return false
      if (selectedAmenities.length > 0) {
        const hasAll = selectedAmenities.every((amenity) => villa.amenities.some((a) => a.toLowerCase().includes(amenity.toLowerCase())))
        if (!hasAll) return false
      }
      if (searchLower) {
        const hit = villa.name.toLowerCase().includes(searchLower)
          || (villa.location || "").toLowerCase().includes(searchLower)
          || (villa.description || "").toLowerCase().includes(searchLower)
          || (villa.amenities || []).some((a) => a.toLowerCase().includes(searchLower))
        if (!hit) return false
      }
      return true
    })

    const sorted = [...filtered]
    if (sortBy === "Price: Low to High") sorted.sort((a, b) => a.price - b.price)
    else if (sortBy === "Price: High to Low") sorted.sort((a, b) => b.price - a.price)
    else if (sortBy === "Rating") sorted.sort((a, b) => b.rating - a.rating)
    else if (sortBy === "Recently Added") sorted.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
    else return sortVillasByPreferredOrder(sorted) // Featured
    return sorted
  }, [villas, priceRange, selectedTypes, selectedBedrooms, selectedAmenities, searchTerm, sortBy, guestsFilter])

  const totalPages = Math.max(1, Math.ceil(filteredVillas.length / PAGE_SIZE))
  const pagedVillas = filteredVillas.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const pageItems = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1)
    const pages = new Set([1, totalPages])
    if (page <= 3) {
      pages.add(2); pages.add(3); pages.add(4)
    } else if (page >= totalPages - 2) {
      pages.add(totalPages - 3); pages.add(totalPages - 2); pages.add(totalPages - 1)
    } else {
      pages.add(page - 1); pages.add(page); pages.add(page + 1)
    }
    const sorted = [...pages].sort((a, b) => a - b)
    const items = []
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && sorted[i] - sorted[i - 1] > 1) items.push("…")
      items.push(sorted[i])
    }
    return items
  }, [page, totalPages])

  const goToPage = (n) => {
    setPage(n)
    document.getElementById("villa-results-top")?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  // Any filter/search/sort change returns to the first page.
  useEffect(() => {
    setPage(1)
  }, [priceRange, selectedTypes, selectedBedrooms, selectedAmenities, sortBy, searchTerm, guestsParam, validCheckIn, validCheckOut])

  // Keep the current page valid when the list shrinks (e.g. after a reload).
  // Functional update so it can never override the filter-change reset to 1
  // when both effects run in the same commit.
  useEffect(() => {
    setPage((p) => (p > totalPages ? totalPages : p))
  }, [totalPages])

  const clearFilters = () => {
    setPriceRange([0, null])
    setSelectedTypes([])
    setSelectedBedrooms("Any")
    setSelectedAmenities([])
    setSearchTerm("")
    setSortBy("Featured")
  }

  const clearDestination = () => setSelectedTypes([])

  const favoriteBusyRef = useRef(new Set())
  const toggleFavorite = async (e, villa) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isAuthenticated || !authToken) {
      toast.info("Please log in to save this villa to your favorites.")
      navigate("/sign-in?redirect=" + encodeURIComponent(location.pathname + location.search))
      return
    }
    const busyKey = String(villa.id || villa._id || "")
    if (favoriteBusyRef.current.has(busyKey)) return // ignore rapid double-clicks
    favoriteBusyRef.current.add(busyKey)
    const villaId = String(villa.id || villa._id || "")
    const isFav = favorites.has(villaId)
    try {
      if (isFav) {
        const r = await fetch(`${API_BASE_URL}/api/users/favorites/${villaId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${authToken}` },
        })
        if (!r.ok) throw new Error("delete failed")
        setFavorites((prev) => { const next = new Set(prev); next.delete(villaId); return next })
        toast.success("Villa removed from your favorites.")
      } else {
        const r = await fetch(`${API_BASE_URL}/api/users/favorites`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({
            villaId: villa._id || villa.id,
            villaName: villa.name,
            villaLocation: villa.location,
            villaPrice: villa.price,
            villaImage: villa.images && villa.images.length > 0 ? villa.images[0] : null,
          }),
        })
        if (!r.ok) throw new Error("add failed")
        setFavorites((prev) => new Set(prev).add(villaId))
        toast.success("Villa added to your favorites!")
      }
    } catch (err) {
      console.error("Error updating favorites:", err)
      toast.error("There was a problem updating your favorites. Please try again.")
    } finally {
      favoriteBusyRef.current.delete(busyKey)
    }
  }

  const handleTypeChange = (type) => {
    if (selectedTypes.includes(type)) {
      setSelectedTypes(selectedTypes.filter((t) => t !== type))
    } else {
      setSelectedTypes([...selectedTypes, type])
    }
  }

  const handleAmenityChange = (amenity) => {
    if (selectedAmenities.includes(amenity)) {
      setSelectedAmenities(selectedAmenities.filter((a) => a !== amenity))
    } else {
      setSelectedAmenities([...selectedAmenities, amenity])
    }
  }

  const handleViewVilla = (e, villa, isDetailsView = false) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    if (isDetailsView) {
      // Navigate to details page
      const villaId = villa._id || villa.id
      navigate(`/villa/${villaId}`, { state: { villa: villa } })
    } else {
      // Show photo gallery
      setSelectedVilla(villa)
      setShowPhotoGallery(true)
      // Prevent body scroll when modal opens
      document.body.style.overflow = "hidden"
      document.body.classList.add("modal-open")
    }
  }

  // Show loading state
  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[60vh] bg-white px-4">
        <div className="text-center p-6 sm:p-8 rounded-2xl bg-white border border-gray-200 max-w-sm w-full">
          <div className="relative mx-auto mb-6 w-16 h-16 sm:w-20 sm:h-20">
            <div className="absolute inset-0 rounded-full border-t-4 border-b-4 border-[#D4AF37] animate-spin"></div>
            <div className="absolute inset-2 rounded-full border-r-4 border-l-4 border-amber-200 animate-ping opacity-60"></div>
          </div>
          <p className="text-lg sm:text-xl text-gray-800 mb-1 font-semibold">Loading Villas</p>
          <p className="text-xs sm:text-sm text-gray-500">Fetching the best stays for you...</p>
        </div>
      </div>
    )
  }

  // Show error state with retry option (only when there is nothing to show;
    // with fallback data present we render the list under a warning banner)
  if (error && villas.length === 0) {
    return (
      <div className="flex justify-center items-center min-h-[60vh] bg-white px-4">
        <div className="text-center p-6 sm:p-8 rounded-2xl bg-white border border-gray-200 max-w-md w-full">
          <div className="mx-auto mb-4 w-16 h-16 rounded-full bg-red-50 flex items-center justify-center">
            <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <p className="text-lg sm:text-xl text-gray-800 mb-1 font-semibold">Unable to Load Villas</p>
          <p className="text-xs sm:text-sm text-gray-500 mb-4">We encountered a problem while fetching villa data.</p>
          <div className="bg-gray-50 p-3 rounded-xl text-left mb-5 overflow-auto max-h-24 border border-gray-100">
            <p className="text-sm text-gray-600">{error.message || "Please try again in a moment."}</p>
          </div>
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              onClick={() => { fetchVillas(true); loadOffers(true) }}
              className="bg-[#D4AF37] text-white px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl hover:bg-[#c5a028] transition-colors font-medium text-xs sm:text-sm"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Show villa listing page
  return (
    <div className="min-h-screen bg-white">
      {error && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-800 text-sm px-4 py-3 text-center" role="alert">
          We couldn&apos;t reach the server — showing the last loaded villas. Prices may be stale.{" "}
          <button type="button" className="underline font-semibold" onClick={() => { fetchVillas(true); loadOffers(true) }}>Retry</button>
        </div>
      )}
      {/* Clean Header Section */}
      <div className="bg-gradient-to-r from-amber-50/40 via-white to-amber-50/20 border-b border-gray-100 py-6 sm:py-8 lg:py-10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 sm:space-y-1.5">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#D4AF37]">Luxury Villas</h1>
            <p className="text-xs sm:text-sm md:text-base text-gray-600">
              Discover your perfect getaway in our handpicked collection
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:gap-6 text-xs sm:text-sm text-gray-600 font-medium">
            <span className="flex items-center bg-white/80 px-3 py-1.5 rounded-full border border-gray-200/80">
              <svg className="w-4 h-4 mr-1.5 text-[#D4AF37]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
              Verified Properties
            </span>
            <span className="flex items-center bg-white/80 px-3 py-1.5 rounded-full border border-gray-200/80">
              <svg className="w-4 h-4 mr-1.5 text-[#D4AF37]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              24/7 Support
            </span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
          {/* Sidebar Filters - Responsive & Clean Border Design */}
          <div className="w-full lg:w-72 xl:w-80 flex-shrink-0 lg:sticky lg:top-24">
            <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5">
              {/* Destination Filter */}
              {/* Search by name / location / amenity */}
              <div>
                <label htmlFor="villa-search" className="block text-base sm:text-lg text-gray-900 font-bold mb-3">Search Villas</label>
                <div className="relative">
                  <input
                    id="villa-search"
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Name, location, amenity..."
                    className="w-full rounded-xl border border-gray-200 bg-gray-50/50 px-3.5 py-2.5 pr-16 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:border-transparent"
                  />
                  {searchTerm && (
                    <button type="button" onClick={() => setSearchTerm("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#D4AF37] hover:text-[#b39023] px-2 py-1">
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-6 border-t border-gray-100 pt-5">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    aria-expanded={showTypeFilter}
                    onClick={() => setShowTypeFilter(!showTypeFilter)}
                    className="flex items-center justify-between w-full text-left font-semibold group"
                  >
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <div className="p-1.5 bg-[#D4AF37] rounded-lg">
                        <svg
                          className="w-4 h-4 text-white"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                          />
                        </svg>
                      </div>
                      <span className="text-base sm:text-lg text-gray-900 font-bold">Destination</span>
                    </div>
                    <div className={`transform transition-transform duration-200 ${showTypeFilter ? "rotate-180" : ""}`}>
                      <ChevronDown className="h-4 w-4 sm:h-5 sm:w-5 text-gray-500 group-hover:text-[#D4AF37]" />
                    </div>
                  </button>
                </div>

                {/* Filter Options */}
                <div
                  className={`transition-all duration-300 ease-in-out overflow-hidden ${
                    showTypeFilter ? "max-h-96 opacity-100 mt-4" : "max-h-0 opacity-0"
                  }`}
                >
                  <div className="space-y-2.5">
                    <label
                      className={`flex items-center justify-between cursor-pointer p-2.5 sm:p-3 rounded-xl border transition-all ${
                        selectedTypes.includes("Pondicherry")
                          ? "border-[#D4AF37] bg-amber-50/40"
                          : "border-gray-100 bg-gray-50/50 hover:border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3">
                        <input
                          type="checkbox"
                          checked={selectedTypes.includes("Pondicherry")}
                          onChange={() => handleTypeChange("Pondicherry")}
                          className="w-4 h-4 rounded border-gray-300 text-[#D4AF37] focus:ring-[#D4AF37]"
                        />
                        <div className="w-7 h-7 sm:w-8 sm:h-8 bg-amber-100/70 border border-amber-200/80 rounded-full flex items-center justify-center">
                          <span className="text-[#D4AF37] text-xs font-bold">P</span>
                        </div>
                        <span className="text-xs sm:text-sm font-semibold text-gray-800">
                          Pondicherry
                        </span>
                      </div>
                    </label>

                    <label
                      className={`flex items-center justify-between cursor-pointer p-2.5 sm:p-3 rounded-xl border transition-all ${
                        selectedTypes.includes("Chennai")
                          ? "border-[#D4AF37] bg-amber-50/40"
                          : "border-gray-100 bg-gray-50/50 hover:border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3">
                        <input
                          type="checkbox"
                          checked={selectedTypes.includes("Chennai")}
                          onChange={() => handleTypeChange("Chennai")}
                          className="w-4 h-4 rounded border-gray-300 text-[#D4AF37] focus:ring-[#D4AF37]"
                        />
                        <div className="w-7 h-7 sm:w-8 sm:h-8 bg-amber-100/70 border border-amber-200/80 rounded-full flex items-center justify-center">
                          <span className="text-[#D4AF37] text-xs font-bold">C</span>
                        </div>
                        <span className="text-xs sm:text-sm font-semibold text-gray-800">
                          Chennai
                        </span>
                      </div>
                    </label>
                  </div>

                  {/* Reset filter button if any destination is active */}
                  {selectedTypes.length > 0 && (
                    <button
                      onClick={clearDestination}
                      className="mt-3.5 w-full py-2 text-xs font-semibold text-[#D4AF37] hover:text-[#b39023] border border-dashed border-[#D4AF37]/40 hover:border-[#D4AF37] rounded-xl bg-amber-50/30 transition-colors"
                    >
                      Clear Destination Filter ({selectedTypes.length})
                    </button>
                  )}
                </div>
              </div>

              {/* Price Filter */}
              <div className="mt-6 border-t border-gray-100 pt-5">
                <h2 className="text-base sm:text-lg text-gray-900 font-bold mb-3">Price</h2>
                <p className="text-xs sm:text-sm text-gray-600 mb-2">
                  {priceRange[1] == null || priceRange[1] >= maxPriceCeil ? "Any price" : `Up to ₹${Number(priceRange[1]).toLocaleString("en-IN")}`}
                </p>
                <input
                  type="range"
                  min="0"
                  max={maxPriceCeil}
                  step="5000"
                  value={Math.min(priceRange[1] == null ? maxPriceCeil : priceRange[1], maxPriceCeil)}
                  onChange={(e) => setPriceRange([0, Number(e.target.value)])}
                  aria-label="Maximum price per night"
                  className="slider w-full accent-[#D4AF37]"
                />
                <div className="flex justify-between text-[11px] text-gray-400 mt-1">
                  <span>₹0</span>
                  <span>₹{maxPriceCeil.toLocaleString("en-IN")}</span>
                </div>
              </div>

              {/* Bedrooms Filter */}
              <div className="mt-6 border-t border-gray-100 pt-5">
                <h2 className="text-base sm:text-lg text-gray-900 font-bold mb-3">Bedrooms</h2>
                <select
                  value={selectedBedrooms}
                  onChange={(e) => setSelectedBedrooms(e.target.value)}
                  aria-label="Bedrooms"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50/50 px-3.5 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:border-transparent"
                >
                  <option value="Any">Any</option>
                  {Array.from({ length: maxBedrooms }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={String(n)}>{n}</option>
                  ))}
                </select>
              </div>

              {/* Amenities Filter (derived from live villa data) */}
              {allAmenities.length > 0 && (
                <div className="mt-6 border-t border-gray-100 pt-5">
                  <h2 className="text-base sm:text-lg text-gray-900 font-bold mb-3">Amenities</h2>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {allAmenities.map((amenity) => (
                      <label key={amenity} className="flex items-center gap-2.5 cursor-pointer text-sm text-gray-700 hover:text-gray-900">
                        <input
                          type="checkbox"
                          checked={selectedAmenities.includes(amenity)}
                          onChange={() => handleAmenityChange(amenity)}
                          className="w-4 h-4 rounded border-gray-300 text-[#D4AF37] focus:ring-[#D4AF37]"
                        />
                        <span>{amenity}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Villa Grid - Fully Responsive & Clean Modern Cards */}
          <div className="flex-1 w-full min-w-0">
            {/* Results toolbar: count + sort */}
            <div id="villa-results-top" className="flex flex-wrap items-center justify-between gap-3 mb-4 scroll-mt-28">
              <p className="text-sm text-gray-600" aria-live="polite">
                {filteredVillas.length} {filteredVillas.length === 1 ? "villa" : "villas"} found
                {filteredVillas.length > 0 && (searchTerm || selectedTypes.length > 0 || selectedAmenities.length > 0 || selectedBedrooms !== "Any" || (priceRange[1] != null && priceRange[1] < maxPriceCeil)) && (
                  <>
                    {" · "}
                    <button type="button" onClick={clearFilters} className="font-semibold text-[#D4AF37] hover:text-[#b39023] underline underline-offset-2">
                      Clear all filters
                    </button>
                  </>
                )}
              </p>
              <label className="flex items-center gap-2 text-sm text-gray-700 font-medium">
                Sort by
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort villas" className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]">
                  <option>Featured</option>
                  <option>Recently Added</option>
                  <option>Price: Low to High</option>
                  <option>Price: High to Low</option>
                  <option>Rating</option>
                </select>
              </label>
            </div>

            {/* Active Hero-search context (dates / guests) or a notice about it */}
            {(validCheckIn || guestsFilter !== null || guestsInvalid || searchNotice || availabilityFailed) && (
              <div className={`mb-5 rounded-xl border px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3 ${availabilityFailed || searchNotice || guestsInvalid ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-amber-50/60 border-[#D4AF37]/30 text-gray-700"}`} role="status">
                <span>
                  {searchNotice
                    ? searchNotice
                    : guestsInvalid
                      ? "Those guest details look invalid — showing all villas instead."
                      : availabilityFailed
                        ? `We couldn't verify availability for ${formatChipDate(validCheckIn)} → ${formatChipDate(validCheckOut)} — showing all villas.`
                        : `Showing ${[validCheckIn ? `villas available for ${formatChipDate(validCheckIn)} → ${formatChipDate(validCheckOut)}` : null, guestsFilter !== null ? `${guestsFilter} guests` : null].filter(Boolean).join(" · ")}`}
                </span>
                <button type="button" onClick={clearSearchParams} className="font-semibold text-[#D4AF37] hover:text-[#b39023] underline underline-offset-2">
                  Clear search
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-5 sm:gap-6 lg:gap-8">
              {filteredVillas &&
                pagedVillas.map((villa, idx) => {
                  const images = villa.images || []
                  const currentImageIndex = cardImageIndexes[villa.id] || 0

                  const handlePrev = (e) => {
                    e.stopPropagation()
                    setCardImageIndexes((prev) => ({
                      ...prev,
                      [villa.id]: (currentImageIndex - 1 + images.length) % images.length,
                    }))
                  }

                  const handleNext = (e) => {
                    e.stopPropagation()
                    setCardImageIndexes((prev) => ({
                      ...prev,
                      [villa.id]: (currentImageIndex + 1) % images.length,
                    }))
                  }

                  return (
                    <div
                      key={villa.id || villa._id}
                      className="bg-white rounded-2xl border border-gray-200 hover:border-[#D4AF37]
                      transition-all duration-300 cursor-pointer w-full overflow-hidden group flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
                      onClick={(e) => handleViewVilla(e, villa)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return
                        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleViewVilla(e, villa, true) }
                      }}
                    >
                      {/* Image Preview Container */}
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-gray-100">
                        {images.length > 0 ? (
                          <img
                            src={storageThumbUrl(images[currentImageIndex]) || "/placeholder.svg"}
                            alt={`${villa.name} ${currentImageIndex + 1}`}
                            loading="lazy"
                            decoding="async"
                            className="object-cover h-full w-full group-hover:scale-105 transition-transform duration-500 ease-out"
                            onError={(e) => {
                              if (e.target.dataset.fbk) return
                              e.target.dataset.fbk = "1"
                              e.target.src = "/placeholder.svg"
                            }}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-400">
                            No Image Available
                          </div>
                        )}

                        {/* Favorite toggle */}
                        <button
                          type="button"
                          onClick={(e) => toggleFavorite(e, villa)}
                          aria-label={favorites.has(String(villa.id)) ? `Remove ${villa.name} from favorites` : `Save ${villa.name} to favorites`}
                          aria-pressed={favorites.has(String(villa.id))}
                          className="absolute left-3 top-3 z-10 rounded-full bg-black/40 backdrop-blur-sm p-2 text-white hover:bg-black/70 active:scale-95 transition-all"
                        >
                          <Heart className={`h-4 w-4 sm:h-5 sm:w-5 ${favorites.has(String(villa.id)) ? "fill-red-500 text-red-500" : ""}`} />
                        </button>

                        {/* Navigation Arrows */}
                        {images.length > 1 && (
                          <>
                            <button
                              onClick={handlePrev}
                              aria-label="Previous Image"
                              className="absolute left-2.5 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/70
                              text-white rounded-full p-2 sm:p-2.5 transition-all
                              opacity-90 sm:opacity-0 sm:group-hover:opacity-100 backdrop-blur-sm active:scale-95"
                            >
                              <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                            </button>
                            <button
                              onClick={handleNext}
                              aria-label="Next Image"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/70
                              text-white rounded-full p-2 sm:p-2.5 transition-all
                              opacity-90 sm:opacity-0 sm:group-hover:opacity-100 backdrop-blur-sm active:scale-95"
                            >
                              <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
                            </button>
                            {/* Image Counter Badge */}
                            <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-sm text-white px-2.5 py-1 rounded-full text-xs font-medium">
                              {currentImageIndex + 1} / {images.length}
                            </div>
                          </>
                        )}
                      </div>

                      {/* Card Details */}
                      <div className="p-4 sm:p-5 flex flex-col flex-1 justify-between gap-3 sm:gap-4">
                        <div>
                          {/* Title & Price Row */}
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div className="min-w-0 flex-1">
                              <h3 className="font-bold text-base sm:text-lg lg:text-xl text-gray-900 group-hover:text-[#D4AF37] transition-colors truncate">
                                {villa.name}
                              </h3>
                              {villa.location && (
                                <p className="text-gray-500 text-xs sm:text-sm mt-0.5 flex items-center gap-1 truncate">
                                <svg
                                  className="w-3.5 h-3.5 text-[#D4AF37] flex-shrink-0"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                                  />
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                                  />
                                </svg>
                                <span>{villa.location}</span>
                              </p>
                              )}
                            </div>
                            <div className="text-right flex-shrink-0">
                              {!(Number(villa.price) > 0) ? (
                                <div className="text-xs sm:text-sm font-semibold text-gray-500">Price on request</div>
                              ) : offerPriceFor(villa) > 0 && offerPriceFor(villa) < Number(villa.price) ? (
                                <>
                                  <div className="text-xs sm:text-sm text-gray-400 line-through">₹{Number(villa.price).toLocaleString("en-IN")}</div>
                                  <div className="text-base sm:text-lg lg:text-xl font-bold text-green-600">
                                    ₹{offerPriceFor(villa).toLocaleString("en-IN")}
                                  </div>
                                  <div className="text-[10px] sm:text-[11px] font-semibold text-green-600 bg-green-50 border border-green-200 rounded px-1 inline-block">Offer Price</div>
                                </>
                              ) : (
                                <div className="text-base sm:text-lg lg:text-xl font-bold text-[#D4AF37]">
                                  ₹{Number(villa.price).toLocaleString("en-IN")}
                                </div>
                              )}
                              {Number(villa.price) > 0 && <div className="text-[11px] sm:text-xs text-gray-500">per night</div>}
                            </div>
                          </div>

                          {/* Guests & Bedrooms Badges */}
                          <div className="flex flex-wrap gap-1.5 sm:gap-2 mt-3">
                            {villa.guests > 0 && (
                              <span className="flex items-center bg-amber-50/80 text-amber-900 border border-amber-200/60 px-2.5 py-1 rounded-lg text-xs font-medium">
                              <svg
                                className="w-3.5 h-3.5 mr-1 text-[#D4AF37]"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                                />
                              </svg>
                              {villa.guests} Guests
                            </span>
                            )}
                            {villa.bedrooms > 0 && (
                              <span className="flex items-center bg-amber-50/80 text-amber-900 border border-amber-200/60 px-2.5 py-1 rounded-lg text-xs font-medium">
                              <svg
                                className="w-3.5 h-3.5 mr-1 text-[#D4AF37]"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                                />
                              </svg>
                              {villa.bedrooms} Bedrooms
                            </span>
                            )}
                          </div>
                        </div>

                        {/* Card Footer: Rating + View Details */}
                        <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                          {villa.rating > 0 && (
<div className="flex items-center gap-1">
                            <svg className="w-4 h-4 text-yellow-500 fill-current" viewBox="0 0 20 20">
                              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                            </svg>
                            <span className="text-xs sm:text-sm font-semibold text-gray-800">{villa.rating}</span>
                          </div>
                            )}

                          <button
                            type="button"
                            className="text-xs sm:text-sm font-semibold px-3.5 sm:px-4 py-2 sm:py-2.5
                            bg-[#D4AF37] text-white rounded-xl hover:bg-[#c5a028] active:bg-[#b08e26]
                            transition-colors duration-200 flex items-center gap-1 group/btn"
                            onClick={(e) => handleViewVilla(e, villa, true)}
                          >
                            <span>View Details</span>
                            <svg
                              className="w-3.5 h-3.5 transform group-hover/btn:translate-x-0.5 transition-transform"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && filteredVillas.length > 0 && (
              <nav className="flex flex-wrap items-center justify-center gap-2 mt-8" aria-label="Villa list pages">
                <button type="button" disabled={page <= 1} onClick={() => goToPage(page - 1)} className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:border-[#D4AF37] hover:text-[#D4AF37] disabled:opacity-40 disabled:pointer-events-none transition-colors">
                  Previous
                </button>
                {pageItems.map((item, i) =>
                  item === "…" ? (
                    <span key={`ellipsis-${i}`} className="px-1 text-gray-400">…</span>
                  ) : (
                    <button key={item} type="button" onClick={() => goToPage(item)} aria-current={item === page ? "page" : undefined} className={`min-w-[2.5rem] px-3 py-2 rounded-xl border text-sm font-semibold transition-colors ${item === page ? "bg-[#D4AF37] border-[#D4AF37] text-white" : "border-gray-200 text-gray-700 hover:border-[#D4AF37] hover:text-[#D4AF37]"}`}>
                      {item}
                    </button>
                  ),
                )}
                <button type="button" disabled={page >= totalPages} onClick={() => goToPage(page + 1)} className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:border-[#D4AF37] hover:text-[#D4AF37] disabled:opacity-40 disabled:pointer-events-none transition-colors">
                  Next
                </button>
              </nav>
            )}

            {/* Empty state: the catalogue itself is empty */}
            {!loading && villas.length === 0 && !error && (
              <div className="text-center py-12 px-4 rounded-2xl border border-gray-200 bg-white">
                <p className="text-gray-800 font-semibold text-base sm:text-lg mb-1">No villas available right now.</p>
                <p className="text-gray-500 text-xs sm:text-sm mb-5">Please check back soon — new villas are added regularly.</p>
                <button onClick={() => fetchVillas(true)} className="bg-[#D4AF37] text-white px-5 py-2.5 rounded-xl hover:bg-[#c5a028] transition-colors font-medium text-xs sm:text-sm">
                  Retry
                </button>
              </div>
            )}

            {/* Empty state when no villas match the active filters */}
            {villas.length > 0 && filteredVillas.length === 0 && (
              <div className="text-center py-12 px-4 rounded-2xl border border-gray-200 bg-white">
                <div className="mb-4 text-gray-400">
                  <svg className="w-12 h-12 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 01-1 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                    />
                  </svg>
                </div>
                <p className="text-gray-800 font-semibold text-base sm:text-lg mb-1">No villas found matching your criteria.</p>
                <p className="text-gray-500 text-xs sm:text-sm mb-5">Try adjusting or clearing your filters to see more villas.</p>
                <button
                  onClick={clearFilters}
                  className="bg-[#D4AF37] text-white px-5 py-2.5 rounded-xl hover:bg-[#c5a028]
                  transition-colors font-medium text-xs sm:text-sm"
                >
                  Clear all filters
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Photo Gallery Modal */}
        {showPhotoGallery && selectedVilla && (
          <PhotoGallery
            images={selectedVilla.images}
            villaName={selectedVilla.name}
            isOpen={showPhotoGallery}
            onClose={closePhotoGallery}
            backTo={location.pathname || "/"}
            villa={selectedVilla}
          />
        )}
      </div>
    </div>
  )
}

export default AllRooms