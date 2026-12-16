import { useState, useEffect, useCallback, useRef } from "react"
import { friendlyErrorMessage, fetchVillasCached } from "../../utils/apiClient"
import { formatTime12h } from "../../utils/time"
import { fetchAllActiveOffers, lowestOfferAmountForDate } from "../../utils/offersApi"
import { API_BASE_URL } from "../../config/api"
import { useServerRecovery } from "../../context/ServerStatusContext"
import { villaCoverImage } from "../../utils/villaImageUtils"
import {
  MapPin, Clock,
  ChevronDown,
  Star,
  Users,
  Bed,
  Bath,
  Tv,
  Wifi,
  Wind,
  Car,
  Waves,
  Zap,
  Coffee,
  UtensilsCrossed,
  Shield,
  MessageSquare,
  Share2,
  Heart,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Calendar,
  X
} from "lucide-react"
import { Link, useNavigate } from "react-router-dom"
import AmenitiesSection from "./AmenitiesSection"

// Default villa descriptions based on name
const villaDescriptions = {
  "Amrith Palace": `Amrith Palace is an exquisite 9BHK private luxury villa strategically located in Pattipulam ECR, just 45 minutes from Chennai city. This magnificent property spans across 8000 sq. ft., featuring 9 spacious air-conditioned bedrooms, each with en-suite bathrooms, and a grand air-conditioned hall perfect for indoor gatherings. The crown jewel of the property is its pristine private swimming pool surrounded by lush tropical landscaping.

  Located just 800 meters from the beach, guests can enjoy the perfect balance of privacy and sea proximity. The villa boasts ample parking space for up to 10 vehicles, high-speed Wi-Fi coverage throughout the property, and comprehensive kitchen facilities including modern appliances, cookware, and utensils.`,

  "Ram Water Villa": `Ram Water Villa is a stunning 5BHK private luxury property situated in the serene coastal area of Perur ECR, offering the perfect blend of modern amenities and natural beauty. This two-story villa features 5 meticulously designed air-conditioned bedrooms with premium mattresses and linens, plus a spacious air-conditioned hall ideal for indoor gatherings or relaxation.

  The villa's centerpiece is its crystal-clear private swimming pool with adjacent sun loungers and outdoor seating, perfect for soaking up the sunshine.`,

  "East Coast Villa": `East Coast Villa is a charming and compact 3BHK property in Perur ECR that offers an intimate, cozy atmosphere without compromising on luxury or amenities. This single-story villa spans approximately 2,500 sq. ft. and features three well-appointed air-conditioned bedrooms with quality furnishings, as well as a comfortable air-conditioned living room perfect for relaxation.`,

  "Empire Anand Villa Samudra": `Empire Anand Villa Samudra is a prestigious 6BHK beachfront luxury villa situated in the coveted Kovalam area of ECR, offering an unparalleled coastal living experience with direct sea views. This magnificent three-level property spans over 5,500 sq. ft. of thoughtfully designed living space that seamlessly blends indoor and outdoor environments.
 
   The villa features six luxurious en-suite bedrooms, each uniquely decorated with designer furnishings, premium bedding, and large windows that frame spectacular ocean views. The master suite includes a private balcony overlooking the sea, a walk-in closet, and a spa-like bathroom with both shower and soaking tub.`,

  "Opal Villa": `Opal Villa is an ultra-luxurious 4BHK private sanctuary located along the scenic East Coast Road (ECR), Chennai. Featuring cutting-edge contemporary architecture, the villa boasts a stunning private swimming pool, sun-drenched deck, spacious air-conditioned living areas, and en-suite designer bedrooms.

  With lush private landscaped gardens, gourmet kitchen amenities, and close proximity to the beach, Opal Villa is the quintessential luxury haven for family retreats, celebrations, and peaceful weekends.`,

  "Hermes Villa 4Bhk": `Hermes Villa is an exclusive 1-acre private luxury 4BHK beach house located in Akkarai, ECR, just a 200-metre walk from the famous Kaka Beach. Perfect for family vacations, friends' get-togethers, corporate gatherings, and intimate celebrations, Hermes Villa offers a spacious and relaxing atmosphere surrounded by beautiful outdoor spaces.

  Features 4 spacious bedrooms, 5 bathrooms, accommodation for up to 15 guests, private swimming pool (4–5 feet depth), a massive landscaped lawn ideal for outdoor celebrations, and parking for up to 10 cars with 24/7 caretaker service.`,

  "Ram New Water Villa 5Bhk": `Ram New Water Villa is a magnificent newly constructed 5BHK private luxury villa situated in the coastal beauty of Nemmeli, Chennai ECR. Designed with modern architecture and premium comfort, this villa offers 5 air-conditioned bedrooms, a spacious air-conditioned hall, and top-tier amenities.

  The villa features a crystal-clear private swimming pool, fully equipped kitchen, power backup, and peaceful beachside surroundings, accommodating up to 15 guests with comfort.`,

  "Rooftop Villa 2Bhk": `Rooftop 2BHK Private Villa by Luxor Holiday Home Stays is an exclusive rooftop retreat located in Nemmeli, Chennai ECR. Perfect for couples, small families, and friends looking for a peaceful getaway.

  Features 2 spacious AC bedrooms with Hall AC, an exclusive rooftop private swimming pool experience, party speaker, TV, free Wi-Fi, basic kitchen amenities, refrigerator, inverter power backup, and dedicated caretaker service for up to 6 guests.`
}


const villaLocations = {
  "Amrith Palace": {
    address: "Pattipulam, East Coast Road, Chennai, Tamil Nadu",
    coordinates: "12.8046° N, 80.2329° E",
    description: "Located just 800m from Pattipulam Beach, 45 minutes from Chennai city center",
    mapUrl: "https://maps.app.goo.gl/zgKn8G6c7q3zXaNK9",
    nearbyAttractions: ["Kovalam Beach - 15 min drive", "Mahabalipuram - 25 min drive", "Dakshina Chitra Museum - 20 min drive"]
  },
  "Ram Water Villa": {
    address: "Perur, East Coast Road, Chennai, Tamil Nadu",
    coordinates: "12.7985° N, 80.2456° E",
    description: "Peaceful location in Perur with just 5 minutes walk to a secluded beach",
    mapUrl: "https://maps.app.goo.gl/T42kAzGFteVLF7Ry7?g_st=ac",
    nearbyAttractions: ["Perur Beach - 5 min walk", "Local seafood hub - 10 min drive", "ECR scenic viewpoints - 15 min drive"]
  },
  "East Coast Villa": {
    address: "Perur, East Coast Road, Chennai, Tamil Nadu",
    coordinates: "12.8025° N, 80.2515° E",
    description: "Conveniently located on the East Coast Road with easy access to beaches and attractions",
    mapUrl: "https://maps.app.goo.gl/KbUjnyUxBeSNf3Yh8",
    nearbyAttractions: ["Nettukuppam Beach - 10 min drive", "Muttukadu Boat House - 20 min drive", "VGP Kingdom - 25 min drive"]
  },
  "Empire Anand Villa Samudra": {
    address: "Kovalam, East Coast Road, Chennai, Tamil Nadu",
    coordinates: "12.7879° N, 80.2483° E",
    description: "Premium beachfront location in Kovalam with direct sea views and private beach access",
    mapUrl: "https://maps.app.goo.gl/D1iCT5tYpnmbuHQr7",
    nearbyAttractions: ["Kovalam Beach - Direct access", "Crocodile Bank - 10 min drive", "Mahabalipuram Shore Temple - 20 min drive"]
  },
  "Opal Villa": {
    address: "East Coast Road, Chennai, Tamil Nadu",
    coordinates: "12.8210° N, 80.2415° E",
    description: "Scenic and serene location along ECR with private pool and quick beach access",
    mapUrl: "https://maps.google.com/?q=ECR+Chennai",
    nearbyAttractions: ["ECR Beach - 5 min walk", "Muttukadu Backwaters - 10 min drive", "Covelong Beach - 12 min drive"]
  },
  "Hermes Villa 4Bhk": {
    address: "Akkarai, East Coast Road, Chennai, Tamil Nadu",
    coordinates: "12.8710° N, 80.2460° E",
    description: "Exclusive 1-acre property in Akkarai, 200m walk from Kaka Beach",
    mapUrl: "https://maps.google.com/?q=Akkarai+ECR+Chennai",
    nearbyAttractions: ["Kaka Beach - 200m walk", "Sholinganallur - 10 min drive", "VGP Universal Kingdom - 5 min drive"]
  },
  "Ram New Water Villa 5Bhk": {
    address: "Nemmeli, East Coast Road, Chennai, Tamil Nadu",
    coordinates: "12.7215° N, 80.2010° E",
    description: "Serene coastal setting in Nemmeli with pristine beaches and tranquility",
    mapUrl: "https://maps.google.com/?q=Nemmeli+ECR+Chennai",
    nearbyAttractions: ["Nemmeli Beach - 5 min walk", "Mahabalipuram - 15 min drive", "Crocodile Bank - 8 min drive"]
  },
  "Rooftop Villa 2Bhk": {
    address: "Nemmeli, East Coast Road, Chennai, Tamil Nadu",
    coordinates: "12.7215° N, 80.2010° E",
    description: "Relaxing private rooftop pool villa in Nemmeli along scenic ECR",
    mapUrl: "https://maps.google.com/?q=Nemmeli+ECR+Chennai",
    nearbyAttractions: ["Nemmeli Beach - 5 min walk", "Mahabalipuram - 15 min drive", "Muttukadu Boat House - 15 min drive"]
  }
}

// Builds the map embed for THIS villa. Both branches of the previous ternary
// hardcoded the same Kovalam latitude/longitude, so every villa showed the same
// map regardless of where it actually stands.
function mapEmbedSrc(location, villaName) {
  const match = /([\d.]+)\s*°?\s*([NS]),\s*([\d.]+)\s*°?\s*([EW])/i.exec(location?.coordinates || "")
  if (match) {
    const lat = parseFloat(match[1]) * (match[2].toUpperCase() === "S" ? -1 : 1)
    const lng = parseFloat(match[3]) * (match[4].toUpperCase() === "W" ? -1 : 1)
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return `https://maps.google.com/maps?q=${lat},${lng}&z=15&output=embed`
    }
  }

  const query = [villaName, location?.address].filter(Boolean).join(", ")
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=14&output=embed`
}

export default function VillaInfo({ villa }) {
  const [activeTab, setActiveTab] = useState("overview")
  const [showFullDescription, setShowFullDescription] = useState(false)
  const navigate = useNavigate()

  // Live VillaInfo row (description/address/times/map) — DB values win over
  // the hardcoded name-keyed maps below, which remain only as fallbacks.
  const [villaInfoData, setVillaInfoData] = useState(null)
  useEffect(() => {
    if (!villa?.id) return
    let alive = true
    fetch(`${API_BASE_URL}/api/villa-info/villa/${villa.id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("villa-info fetch failed"))))
      .then((j) => { if (alive) setVillaInfoData(j.villaInfo || j.data || null) })
      .catch(() => {})
    return () => { alive = false }
  }, [villa?.id])

  const villaLocation = villaLocations[villa?.name] || {
    address: villa?.location || "",
    coordinates: "",
    description: "",
    nearbyAttractions: []
  }
  // (effectiveAddress/effectiveMapLocation are derived from the API row above)

  // Seeded rows carry placeholder text ("Seeded villa info for …") which
  // must never win over the villa's real long description.
  const rawInfoDescription = (villaInfoData?.description || "").trim();
  const infoDescription = /^seeded villa info for\b/i.test(rawInfoDescription) ? "" : rawInfoDescription;
  const defaultDescription =
    infoDescription ||
    villa?.longDescription ||
    villaDescriptions[villa?.name] ||
    villa?.description ||
    ""

  const scrollToSection = (id) => {
    setActiveTab(id)
    const element = document.getElementById(id)
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }

  // DB-first similar villas (real UUIDs, real prices, Supabase cover thumbs).
  // Clicking a card navigates to that villa's own /villa/<uuid> page.
  const [apiSimilarVillas, setApiSimilarVillas] = useState(null)
  const [activeOffers, setActiveOffers] = useState([])
  const offersReloadRef = useRef(null)
  const similarReloadRef = useRef(null)
  useEffect(() => {
    let cancelled = false
    const loadOffers = () => {
      fetchAllActiveOffers().then((res) => {
        if (!cancelled) setActiveOffers(res.offers || [])
      })
    }
    offersReloadRef.current = loadOffers
    loadOffers()
    return () => { cancelled = true; offersReloadRef.current = null }
  }, [])
  const offerPriceForSimilar = (item) => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
    const offer = lowestOfferAmountForDate(activeOffers, item?.name, today)
    return offer > 0 && offer < Number(item?.price || 0) ? offer : 0
  }
  useEffect(() => {
    let alive = true
    // Shared, deduped list fetch (the footer/home already request the same
    // list); force=true on server recovery so stale data is replaced.
    const loadSimilar = (force = false) => {
      fetchVillasCached(force)
        .then((j) => {
          const list = j.villas || j.data || []
          if (!alive || !Array.isArray(list)) return
          const mapped = list
            .filter((v) => v.id && String(v.id) !== String(villa?.id || "") && v.name?.toLowerCase() !== (villa?.name || "").toLowerCase())
            .map((v) => ({
              id: v.id,
              name: v.name,
              location: v.location || "",
              price: (v.name || "").trim().toLowerCase() === "opal villa" ? 40000 : Number(v.weekdayPrice || v.price) || 0,
              rating: Number(v.rating) || 0,
              image: villaCoverImage(v, { thumb: true }),
              fullImage: villaCoverImage(v),
              specs: `${v.bedrooms || "—"} Beds · ${v.guests || "—"} Guests`,
            }))
          if (mapped.length) setApiSimilarVillas(mapped)
        })
        .catch(() => {})
    }
    similarReloadRef.current = () => loadSimilar(true)
    loadSimilar()
    return () => {
      alive = false
      similarReloadRef.current = null
    }
  }, [villa?.id, villa?.name])
  const displaySimilarVillas = apiSimilarVillas || []


  const effectiveAddress = villaInfoData?.address || villa?.location || villaLocation.address
  const effectiveMapLocation = villaInfoData?.mapLocation || ""

  // --- Reviews (live API) ---
  const [reviewsList, setReviewsList] = useState([])
  const [reviewsTotal, setReviewsTotal] = useState(0)
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [reviewsFailed, setReviewsFailed] = useState(false)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewText, setReviewText] = useState("")
  const [reviewSubmitting, setReviewSubmitting] = useState(false)
  const [reviewError, setReviewError] = useState("")
  const [reviewSuccess, setReviewSuccess] = useState("")

  const loadReviews = useCallback(async () => {
    if (!villa?.id) return
    setReviewsLoading(true)
    try {
      // No page/pageSize: the backend returns every review for this villa in
      // one response. We only render the newest five, but need all ratings to
      // build the Google-style star distribution below.
      const res = await fetch(`${API_BASE_URL}/api/reviews?villaId=${villa.id}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Failed to load reviews")
      const allReviews = data.reviews || data.data || []
      setReviewsList(allReviews)
      setReviewsTotal(data.pagination?.total ?? allReviews.length)
      setReviewsFailed(false)
    } catch {
      setReviewsList([])
      setReviewsTotal(0)
      setReviewsFailed(true)
    } finally {
      setReviewsLoading(false)
    }
  }, [villa?.id])

  useEffect(() => { loadReviews() }, [loadReviews])
  useServerRecovery(() => {
    offersReloadRef.current?.();
    if (!apiSimilarVillas?.length) similarReloadRef.current?.();
    if (reviewsFailed) loadReviews();
  })

  // Google-style rating breakdown. Counts come from every review, not just the
  // five shown below, so the bars always match the displayed total.
  const ratingBreakdown = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviewsList.filter((r) => Number(r.rating) === star).length,
  }))
  const maxRatingCount = Math.max(1, ...ratingBreakdown.map((b) => b.count))
  const topReviews = reviewsList.slice(0, 5)

  const submitReview = async (e) => {
    e.preventDefault()
    setReviewError("")
    setReviewSuccess("")
    const token = localStorage.getItem("authToken")
    if (!token) {
      navigate("/sign-in", { state: { from: window.location.pathname } })
      return
    }
    if (!reviewText.trim()) {
      setReviewError("Please write a few words about your stay.")
      return
    }
    setReviewSubmitting(true)
    try {
      const res = await fetch(`${API_BASE_URL}/api/reviews`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ villaId: villa.id, rating: reviewRating, comment: reviewText.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success === false) throw new Error(data.error || "Could not submit your review. Please try again.")
      setReviewText("")
      setReviewRating(5)
      setReviewSuccess("Thank you! Your review has been published.")
      loadReviews()
    } catch (err) {
      setReviewError(friendlyErrorMessage(err, "Could not submit your review. Please try again."))
    } finally {
      setReviewSubmitting(false)
    }
  }

  return (
    <div className="space-y-8 text-gray-900">
      {/* Sub-Navigation Tabs (Image 2 style) */}
      <div className="border-b border-gray-200">
        <div role="tablist" aria-label="Villa sections" className="flex gap-8 overflow-x-auto scrollbar-none py-1">
          {[
            { id: "overview", label: "Overview" },
            { id: "amenities", label: "Amenities" },
            { id: "map", label: "Map" },
            { id: "reviews", label: "Reviews" }
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => scrollToSection(tab.id)}
              className={`pb-3 text-sm font-semibold whitespace-nowrap transition-colors relative ${
                activeTab === tab.id
                  ? "text-gray-900 border-b-2 border-gray-900 -mb-[1px]"
                  : "text-gray-500 hover:text-gray-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Villa Title & Specs Header */}
      <div id="overview" className="space-y-3 pt-2 scroll-mt-28">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-gray-900">
          {villa?.name || "Luxury Villa"}
        </h1>

        {/* Specs Badges Row */}
        <div className="flex flex-wrap items-center gap-4 text-sm text-gray-700 font-medium">
          {(villa?.capacity || villa?.guests) > 0 && (
            <div className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-gray-500" />
              <span>{villa.capacity || villa.guests} Guests</span>
            </div>
          )}
          {Number(villa?.bedrooms) > 0 && (
            <>
              <span>•</span>
              <div className="flex items-center gap-1.5">
                <Bed className="w-4 h-4 text-gray-500" />
                <span>{villa.bedrooms} Bedroom{villa.bedrooms !== 1 ? "s" : ""}</span>
              </div>
            </>
          )}
          {Number(villa?.bathrooms) > 0 && (
            <>
              <span>•</span>
              <div className="flex items-center gap-1.5">
                <Bath className="w-4 h-4 text-gray-500" />
                <span>{villa.bathrooms} Bathroom{villa.bathrooms !== 1 ? "s" : ""}</span>
              </div>
            </>
          )}
        </div>

        {/* Rating & Location */}
        <div className="flex items-center gap-2 text-sm text-gray-700 pt-1">
          <div className="flex items-center gap-1">
            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            {/* Show the stored rating, or nothing. A hardcoded 4.7 made every
                unrated villa look good. */}
            <span className="font-bold text-gray-900">{villa?.rating ? Number(villa.rating).toFixed(1) : "—"}</span>
          </div>
          <span className="text-gray-400">·</span>
          <div className="flex items-center gap-1 text-gray-600">
            <MapPin className="w-3.5 h-3.5 text-gray-400" />
            <span>{villa?.location || "Location on request"}</span>
          </div>
          {(villaInfoData?.checkIn || villaInfoData?.checkOut) && (
            <div className="flex items-center gap-1 text-gray-600">
              <Clock className="w-3.5 h-3.5 text-gray-400" />
              <span>Check-in {formatTime12h(villaInfoData.checkIn) || "—"} · Check-out {formatTime12h(villaInfoData.checkOut) || "—"}</span>
            </div>
          )}
        </div>
      </div>

      {/* Divider */}
      <hr className="border-gray-200" />

      {/* About this Property Section */}
{defaultDescription && (
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-gray-900">About this Property</h2>
        <div className="text-gray-700 leading-relaxed text-sm sm:text-base space-y-3">
          <p className="whitespace-pre-line">
            {showFullDescription
              ? defaultDescription
              : defaultDescription.substring(0, 320) + (defaultDescription.length > 320 ? "..." : "")}
          </p>
          {defaultDescription.length > 320 && (
            <button
              onClick={() => setShowFullDescription(!showFullDescription)}
              className="font-semibold text-gray-900 hover:text-black underline flex items-center gap-1 text-sm mt-2"
            >
              {showFullDescription ? "Show less" : "Show more"}
              <ChevronDown className={`w-4 h-4 transition-transform ${showFullDescription ? "rotate-180" : ""}`} />
            </button>
          )}
        </div>
      </div>
      )}

      {/* Opal Villa Pricing Structure & Terms Section */}
      {(villa?.name || "").trim().toLowerCase() === "opal villa" && (
        <div className="space-y-4 pt-2">
          <hr className="border-gray-200" />
          <h2 className="text-xl font-bold text-gray-900">Villa Opul Pricing & Packages</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-gray-200 rounded-2xl p-4 bg-gray-50/70 space-y-2">
              <span className="text-xs font-bold text-[#ca8a04] uppercase tracking-wider">Standard Nightly Rates</span>
              <ul className="text-xs text-gray-700 space-y-1.5 pt-1">
                <li className="flex justify-between"><span>Monday – Thursday:</span> <strong className="text-gray-900">₹40,000 / night</strong></li>
                <li className="flex justify-between"><span>Friday:</span> <strong className="text-gray-900">₹45,000 / night</strong></li>
                <li className="flex justify-between"><span>Saturday:</span> <strong className="text-gray-900">₹65,000 / night</strong></li>
                <li className="flex justify-between"><span>Sunday:</span> <strong className="text-gray-900">₹45,000 / night</strong></li>
                <li className="pt-1 text-[11px] text-gray-500 italic">• Minimum stay: 2 nights across all dates</li>
              </ul>
            </div>

            <div className="border border-gray-200 rounded-2xl p-4 bg-gray-50/70 space-y-2">
              <span className="text-xs font-bold text-green-700 uppercase tracking-wider">Length-of-Stay Discounts</span>
              <ul className="text-xs text-gray-700 space-y-1.5 pt-1">
                <li className="flex justify-between"><span>2 – 3 nights:</span> <span>No discount</span></li>
                <li className="flex justify-between"><span>4 – 6 nights:</span> <strong className="text-green-700">5% discount</strong></li>
                <li className="flex justify-between"><span>7 – 13 nights:</span> <strong className="text-green-700">10% discount</strong></li>
                <li className="flex justify-between"><span>14 – 27 nights:</span> <strong className="text-green-700">15% discount (Approval req.)</strong></li>
                <li className="flex justify-between"><span>28+ nights:</span> <strong className="text-blue-700">Custom quotation</strong></li>
                <li className="pt-1 text-[11px] text-gray-500 italic">• Applied on standard villa accommodation</li>
              </ul>
            </div>
          </div>

          <div className="border border-amber-200 rounded-2xl p-4 bg-amber-50/40 text-xs text-gray-700 space-y-1.5">
            <div className="font-bold text-gray-900 flex items-center gap-1.5">
              <span>Horizon Suite Add-On:</span>
              <span className="text-[#ca8a04]">₹25,000 / night</span>
            </div>
            <p className="text-gray-600">Available exclusively with a full-villa reservation. Adds 2 additional guest capacity (up to 12 registered guests total).</p>
          </div>
        </div>
      )}

      {/* Divider */}
      <hr className="border-gray-200" />

      {/* Amenities Section */}
      <div id="amenities" className="pt-2 scroll-mt-28">
        <AmenitiesSection amenities={villa?.amenities || []} villaName={villa?.name} />
      </div>

      {/* Divider */}
      <hr className="border-gray-200" />

      {/* Explore the area (Map) Section */}
      <div id="map" className="space-y-4 pt-2 scroll-mt-28">
        <h2 className="text-xl font-bold text-gray-900">Explore the area</h2>
        <div className="rounded-2xl overflow-hidden border border-gray-200 h-[280px] sm:h-[350px] bg-gray-100">
          <iframe
            src={mapEmbedSrc({ ...villaLocation, address: effectiveAddress, coordinates: effectiveMapLocation || villaLocation.coordinates }, villa?.name)}
            width="100%"
            height="100%"
            style={{ border: 0 }}
            allowFullScreen=""
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            title="Villa Location Map"
          />
        </div>
        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-2 text-gray-700 text-sm font-medium">
            <MapPin className="w-4 h-4 text-gray-500 flex-shrink-0" />
            <span>{effectiveAddress}</span>
          </div>
          {villaLocation.nearbyAttractions && villaLocation.nearbyAttractions.length > 0 && (
            <div className="text-xs sm:text-sm text-gray-500 pl-6 space-y-1">
              {villaLocation.nearbyAttractions.map((item, index) => (
                <div key={index}>• {item}</div>
              ))}
            </div>
          )}
        </div>
      </div>



      {/* Divider */}
      <hr className="border-gray-200" />

      {/* Reviews Section — live from /api/reviews */}
      <div id="reviews" className="space-y-5 pt-2 scroll-mt-28">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Reviews</h2>
            <div className="flex items-center gap-1.5 text-sm text-gray-700 mt-1">
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
              <span className="font-bold text-gray-900">{villa?.rating ? Number(villa.rating).toFixed(1) : "—"}</span>
              <span className="text-gray-400">·</span>
              <span className="text-gray-600 font-medium">{reviewsTotal} total review{reviewsTotal === 1 ? "" : "s"}</span>
            </div>
          </div>
        </div>

        {reviewsLoading ? (
          <div className="flex items-center gap-3 text-gray-500 text-sm py-4">
            <div className="w-5 h-5 border-2 border-gray-300 border-t-[#D4AF37] rounded-full animate-spin" />
            Loading reviews…
          </div>
        ) : reviewsFailed ? (
          <div className="border border-red-200 rounded-xl p-6 text-center bg-red-50/60" role="alert">
            <p className="text-red-700 text-sm sm:text-base">We couldn't load reviews right now.</p>
            <button type="button" onClick={() => loadReviews()} className="mt-3 px-5 py-2 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700 transition-colors">
              Retry
            </button>
          </div>
        ) : reviewsList.length === 0 ? (
          <div className="border border-gray-200 rounded-xl p-6 text-center bg-gray-50/50">
            <p className="text-gray-600 text-sm sm:text-base">No reviews yet. Be the first to share your experience below.</p>
          </div>
        ) : (
          <>
            {/* Google-style distribution: how many reviews gave each star rating */}
            <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 sm:p-5 space-y-2">
              {ratingBreakdown.map(({ star, count }) => (
                <div key={star} className="flex items-center gap-2 sm:gap-3">
                  <span className="w-8 shrink-0 text-xs sm:text-sm text-gray-700 font-medium text-right">{star} ★</span>
                  <div className="flex-1 h-2 sm:h-2.5 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all"
                      style={{ width: `${(count / maxRatingCount) * 100}%` }}
                      role="progressbar"
                      aria-label={`${count} reviews with ${star} stars`}
                      aria-valuenow={count}
                      aria-valuemin={0}
                      aria-valuemax={maxRatingCount}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-xs sm:text-sm text-gray-600 text-right">{count}</span>
                </div>
              ))}
            </div>

            {/* Only the five most recent reviews are shown; the bars above and
                the total cover the rest. */}
            <div className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Recent reviews</p>
              {topReviews.map((r) => (
                <div key={r.id} className="border-b border-gray-100 pb-4 last:border-b-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-gray-900">{r.author || "Guest"}</span>
                    <span className="text-amber-500 text-sm" aria-label={`${r.rating} out of 5 stars`}>{"★".repeat(Math.max(0, Math.min(5, r.rating || 0)))}{"☆".repeat(Math.max(0, 5 - (r.rating || 0)))}</span>
                    {r.createdAt && <span className="text-xs text-gray-400">{new Date(r.createdAt).toLocaleDateString("en-IN")}</span>}
                  </div>
                  <p className="text-sm text-gray-700 mt-1">{r.comment}</p>
                </div>
              ))}
            </div>
          </>
        )}

        <form onSubmit={submitReview} className="border border-gray-200 rounded-xl p-4 space-y-3 bg-gray-50/60">
          <h3 className="font-semibold text-sm text-gray-900">Write a Review</h3>
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={reviewRating === n}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
                onClick={() => setReviewRating(n)}
                className={reviewRating >= n ? "text-amber-500 text-2xl leading-none" : "text-gray-300 text-2xl leading-none"}
              >
                ★
              </button>
            ))}
          </div>
          <textarea
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Share your experience at this villa…"
            aria-label="Your review"
            className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
          />
          {reviewError && <p className="text-sm text-red-600" role="alert">{reviewError}</p>}
          {reviewSuccess && <p className="text-sm text-green-600" role="status">{reviewSuccess}</p>}
          <button
            type="submit"
            disabled={reviewSubmitting}
            className="px-5 py-2.5 bg-gradient-to-r from-[#D4AF37] to-[#BFA181] text-white rounded-xl text-sm font-semibold transition-all hover:brightness-105 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {reviewSubmitting ? "Submitting…" : "Submit Review"}
          </button>
          <p className="text-[11px] text-gray-400">Reviews require a booking for this villa. One review per guest per villa.</p>
        </form>
      </div>

      {/* Divider */}
      <hr className="border-gray-200" />

      {/* Similar Properties Section (DB-backed; hidden when unavailable) */}
      {displaySimilarVillas.length > 0 && (
      <div className="space-y-4 pt-2">
        <h2 className="text-xl font-bold text-gray-900">Similar properties</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displaySimilarVillas.map((item) => (
            <Link
              key={item.id || item.name}
              to={`/villa/${item.id}`}
              onClick={() => window.scrollTo(0, 0)}
              className="block cursor-pointer group border border-gray-200 rounded-2xl overflow-hidden hover:border-gray-300 transition-all bg-white"
            >
              <div className="h-44 w-full overflow-hidden bg-gray-100 relative">
                <img
                  src={item.image}
                  alt={item.name}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  onError={(e) => {
                    if (e.currentTarget.dataset.fbk === "1" && item.fullImage && item.fullImage !== item.image) {
                      e.currentTarget.dataset.fbk = "2"
                      e.currentTarget.src = item.fullImage
                      return
                    }
                    if (e.currentTarget.dataset.fbk) return
                    e.currentTarget.dataset.fbk = "1"
                    e.currentTarget.src = item.fullImage || item.image || "/placeholder.svg"
                  }}
                />
              </div>
              <div className="p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-gray-900 text-base truncate">{item.name}</h3>
                  {Number(item.rating) > 0 && (
                    <div className="flex items-center gap-1 text-xs font-semibold text-gray-800">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      <span>{item.rating}</span>
                    </div>
                  )}
                </div>
                <p className="text-xs text-gray-500">{item.location} • {item.specs}</p>
                <div className="pt-1">
                  {!(Number(item.price) > 0) ? (
                    <span className="font-bold text-gray-900 text-sm">Price on request</span>
                  ) : offerPriceForSimilar(item) > 0 ? (
                    <>
                      <span className="line-through text-gray-400 text-xs mr-1.5">₹{Number(item.price).toLocaleString("en-IN")}</span>
                      <span className="font-bold text-green-600 text-sm">₹{offerPriceForSimilar(item).toLocaleString("en-IN")}</span>
                      <span className="ml-1.5 align-middle text-[10px] font-semibold text-green-600 bg-green-50 border border-green-200 rounded px-1 py-0.5">Offer</span>
                    </>
                  ) : (
                    <span className="font-bold text-gray-900 text-sm">₹{Number(item.price).toLocaleString("en-IN")}</span>
                  )}
                  <span className="text-xs text-gray-500"> for 1 night</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
      )}

      {/* Write Review Modal */}
    </div>
  )
}