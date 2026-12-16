import { useState, useEffect, useRef, useLayoutEffect, useMemo } from "react"
import { ChevronLeft, ChevronRight, X } from "lucide-react"
import { useNavigate, useParams, useLocation } from "react-router-dom"
import { API_BASE_URL } from "../config/api"
import { withCoverFirst, storageThumbUrl } from "../utils/villaImageUtils"
import { useServerRecovery } from "../context/ServerStatusContext"

// Props are documented here for reference:
// images?: string[]
// villaName?: string
// isOpen?: boolean
// onClose?: () => void
// backTo?: string
// villa?: any

// Villa image collections (same as VillaDetail)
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

// LavishVilla 1 Images
import lvone2 from "/LavishVilla 1/lvone2.jpg"
import lvone3 from "/LavishVilla 1/lvone3.jpg"
import lvone4 from "/LavishVilla 1/lvone4.jpg"
import lvone5 from "/LavishVilla 1/lvone5.jpg"
import lvone6 from "/LavishVilla 1/lvone6.jpg"
import lvone7 from "/LavishVilla 1/lvone7.jpg"
import lvone8 from "/LavishVilla 1/lvone8.jpg"
import lvone9 from "/LavishVilla 1/lvone9.jpg"
import lvone10 from "/LavishVilla 1/lvone10.jpg"
import lvone11 from "/LavishVilla 1/lvone11.jpg"
import lvone12 from "/LavishVilla 1/lvone12.jpg"
import lvone13 from "/LavishVilla 1/lvone13.jpg"
import lvone14 from "/LavishVilla 1/lvone14.jpg"
import lvone15 from "/LavishVilla 1/lvone15.jpg"
import lvone16 from "/LavishVilla 1/lvone16.jpg"
import lvone17 from "/LavishVilla 1/lvone17.jpg"
import lvone18 from "/LavishVilla 1/lvone18.jpg"
import lvone19 from "/LavishVilla 1/lvone19.jpg"
import lvone20 from "/LavishVilla 1/lvone20.jpg"
import lvone21 from "/LavishVilla 1/lvone21.jpg"
import lvone22 from "/LavishVilla 1/lvone22.jpg"

// LavishVilla 2 Images
import lvtwo1 from "/LavishVilla 2/lvtwo1.jpg"
import lvtwo2 from "/LavishVilla 2/lvtwo2.jpg"
import lvtwo3 from "/LavishVilla 2/lvtwo3.jpg"
import lvtwo4 from "/LavishVilla 2/lvtwo4.jpg"
import lvtwo5 from "/LavishVilla 2/lvtwo5.jpg"
import lvtwo6 from "/LavishVilla 2/lvtwo6.jpg"
import lvtwo7 from "/LavishVilla 2/lvtwo7.jpg"
import lvtwo8 from "/LavishVilla 2/lvtwo8.jpg"
import lvtwo9 from "/LavishVilla 2/lvtwo9.jpg"
import lvtwo10 from "/LavishVilla 2/lvtwo10.jpg"
import lvtwo11 from "/LavishVilla 2/lvtwo11.jpg"
import lvtwo12 from "/LavishVilla 2/lvtwo12.jpg"
import lvtwo13 from "/LavishVilla 2/lvtwo13.jpg"
import lvtwo14 from "/LavishVilla 2/lvtwo14.jpg"
import lvtwo15 from "/LavishVilla 2/lvtwo15.jpg"
import lvtwo16 from "/LavishVilla 2/lvtwo16.jpg"
import lvtwo17 from "/LavishVilla 2/lvtwo17.jpg"
import lvtwo18 from "/LavishVilla 2/lvtwo18.jpg"
import lvtwo19 from "/LavishVilla 2/lvtwo19.jpg"
import lvtwo20 from "/LavishVilla 2/lvtwo20.jpg"
import lvtwo21 from "/LavishVilla 2/lvtwo21.jpg"
import lvtwo22 from "/LavishVilla 2/lvtwo22.jpg"

// LavishVilla 3 Images
import lvthree1 from "/LavishVilla 3/lvthree1.jpg"
import lvthree2 from "/LavishVilla 3/lvthree2.jpg"
import lvthree3 from "/LavishVilla 3/lvthree3.jpg"
import lvthree4 from "/LavishVilla 3/lvthree4.jpg"
import lvthree5 from "/LavishVilla 3/lvthree5.jpg"
import lvthree6 from "/LavishVilla 3/lvthree6.jpg"
import lvthree7 from "/LavishVilla 3/lvthree7.jpg"
import lvthree8 from "/LavishVilla 3/lvthree8.jpg"
import lvthree9 from "/LavishVilla 3/lvthree9.jpg"
import lvthree10 from "/LavishVilla 3/lvthree10.jpg"
import lvthree12 from "/LavishVilla 3/lvthree12.jpg"
import lvthree13 from "/LavishVilla 3/lvthree13.jpg"
import lvthree14 from "/LavishVilla 3/lvthree14.jpg"
import lvthree15 from "/LavishVilla 3/lvthree15.jpg"
import lvthree16 from "/LavishVilla 3/lvthree16.jpg"
import lvthree17 from "/LavishVilla 3/lvthree17.jpg"
import lvthree18 from "/LavishVilla 3/lvthree18.jpg"

// Opal Villa Images
import opal1 from "/opal/opal1.jpg"
import opal2 from "/opal/opal2.jpg"
import opal3 from "/opal/opal3.jpg"
import opal4 from "/opal/opal4.jpg"
import opal5 from "/opal/opal5.jpg"
import opal6 from "/opal/opal6.jpg"
import opal7 from "/opal/opal7.jpg"
import opal8 from "/opal/opal8.jpg"
import opal9 from "/opal/opal9.jpg"
import opal10 from "/opal/opal10.jpg"
import opal11 from "/opal/opal11.jpg"
import opal12 from "/opal/opal12.jpg"
import opal13 from "/opal/opal13.jpg"
import opal14 from "/opal/opal14.jpg"
import opal15 from "/opal/opal15.jpg"
import opal16 from "/opal/opal16.jpg"
import opal17 from "/opal/opal17.jpg"
import opal18 from "/opal/opal18.jpg"
import opal19 from "/opal/opal19.jpg"
import opal20 from "/opal/opal20.jpg"
import opal21 from "/opal/opal21.jpg"
import opal22 from "/opal/opal22.jpg"

// Villa image collections
const villaImageCollections = {
"Amrith Palace": [
AP1,
AP2,
AP3,
AP4,
AP5,
AP6,
AP7,
AP8,
AP9,
AP10,
AP11,
AP12,
AP13,
AP14,
AP15,
AP16,
AP17,
AP18,
AP19,
AP20,
AP21,
AP22,
AP23,
AP24,
AP25,
AP26,
AP27,
AP28,
AP29,
AP30,
],
"East Coast Villa": [EC1, EC2, EC3, EC4, EC5, EC6, EC7, EC8, EC9, EC10, EC11, EC12, EC13, EC14, EC15],
"Ram Water Villa": [
RW1,
RW2,
RW3,
RW4,
RW5,
RW6,
RW7,
RW8,
RW9,
RW10,
RW11,
RW13,
RW14,
RW15,
RW16,
RW17,
RW18,
RW19,
],
"Empire Anand Villa Samudra": [
anandvilla1,
anandvilla2,
anandvilla3,
anandvilla4,
anandvilla5,
anandvilla6,
anandvilla7,
anandvilla8,
anandvilla9,
anandvilla10,
anandvilla11,
anandvilla12,
anandvilla13,
anandvilla14,
anandvilla15,
anandvilla16,
],
"Lavish Villa 1": [
lvone2,
lvone3,
lvone4,
lvone5,
lvone6,
lvone7,
lvone8,
lvone9,
lvone10,
lvone11,
lvone12,
lvone13,
lvone14,
lvone15,
lvone16,
lvone17,
lvone18,
lvone19,
lvone20,
lvone21,
lvone22,
],
"Lavish Villa 2": [
lvtwo1,
lvtwo2,
lvtwo3,
lvtwo4,
lvtwo5,
lvtwo6,
lvtwo7,
lvtwo8,
lvtwo9,
lvtwo10,
lvtwo11,
lvtwo12,
lvtwo13,
lvtwo14,
lvtwo15,
lvtwo16,
lvtwo17,
lvtwo18,
lvtwo19,
lvtwo20,
lvtwo21,
lvtwo22,
],
"Lavish Villa 3": [
lvthree1,
lvthree2,
lvthree3,
lvthree4,
lvthree5,
lvthree6,
lvthree7,
lvthree8,
lvthree9,
lvthree10,
lvthree12,
lvthree13,
lvthree14,
lvthree15,
lvthree16,
lvthree17,
lvthree18,
],
"Opal Villa": [
opal5,
opal1,
opal2,
opal3,
opal4,
opal6,
opal7,
opal8,
opal9,
opal10,
opal11,
opal12,
opal13,
opal14,
opal15,
opal16,
opal17,
opal18,
opal19,
opal20,
opal21,
opal22,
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

const EMPTY_GALLERY_IMAGES = []
const escapeRegExpForGallery = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const normalizeVillaKey = (name) =>
  String(name || "")
    .toLowerCase()
    .trim()
    .replace(/\biii\b/g, "3")
    .replace(/\bii\b/g, "2")
    .replace(/\bi\b/g, "1")
const findVillaByName = (list, name) => {
  const n = normalizeVillaKey(name)
  if (!n) return null
  const exact = list.find((v) => normalizeVillaKey(v.name) === n)
  if (exact) return exact
  return list.find((v) => {
    const vn = normalizeVillaKey(v.name)
    return new RegExp(`(?<![a-z0-9])${escapeRegExpForGallery(vn)}(?![a-z0-9])`).test(n)
      || new RegExp(`(?<![a-z0-9])${escapeRegExpForGallery(n)}(?![a-z0-9])`).test(vn)
  }) || null
}

const safeDecodeParam = (value) => {
  if (!value) return ""
  try {
    return decodeURIComponent(value)
  } catch {
    return String(value)
  }
}

const PhotoGallery = ({ images: propImages, villaName: propVillaName, isOpen, onClose, backTo, villa }) => {
const navigate = useNavigate()
const { villaname } = useParams()
const location = useLocation()

const [selectedImageIndex, setSelectedImageIndex] = useState(0)
const [lightboxIndex, setLightboxIndex] = useState(null)
const [sourceRoute, setSourceRoute] = useState("")

// If component is used as modal (with props), use those, otherwise use URL params
const isModal = propImages && propVillaName && isOpen !== undefined

// Decode villa name from URL. useParams already decodes once, and a malformed
// percent sequence (e.g. /photogallery/%E0%A4%A) must not blank the page.
const decodedVillaName = safeDecodeParam(villaname || "")

// DB/Supabase-first: fetch this villa's stored images (cover = order 1)
const [apiImages, setApiImages] = useState(null)
// idle | loading | done | notfound | error. "done" means the villa was found
// (possibly with zero images); "notfound" means no DB match for this name.
const [apiStatus, setApiStatus] = useState(() => (isModal ? "done" : "loading"))
const apiImagesAliveRef = useRef(true)
const lightboxTriggerRef = useRef(null)
const lightboxCloseRef = useRef(null)

// The Navbar is fixed and its height changes between breakpoints and when the
// logo/fonts settle. Measuring it keeps this full-screen page flush beneath the
// bar instead of hiding its own Back/Close row under it.
const [navHeight, setNavHeight] = useState(0)
useLayoutEffect(() => {
  const measure = () => {
    const nav = document.querySelector("nav")
    if (nav) {
      const h = Math.round(nav.getBoundingClientRect().height)
      setNavHeight((prev) => (prev === h ? prev : h))
    }
  }
  measure()
  window.addEventListener("resize", measure)
  const nav = document.querySelector("nav")
  let observer
  if (nav && typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(measure)
    observer.observe(nav)
  }
  return () => {
    window.removeEventListener("resize", measure)
    if (observer) observer.disconnect()
  }
}, [])

useEffect(() => {
  apiImagesAliveRef.current = true
  return () => { apiImagesAliveRef.current = false }
}, [])

const loadApiImages = () => {
  if (isModal) return
  if (!decodedVillaName) {
    setApiStatus("notfound")
    return
  }
  setApiStatus("loading")
  fetch(`${API_BASE_URL}/api/villas`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("fetch failed"))))
    .then((j) => {
      if (!apiImagesAliveRef.current) return
      const list = j.villas || j.data || []
      const found = findVillaByName(list, decodedVillaName)
      if (found) {
        setApiImages(withCoverFirst(found.images || [], found.mainImage))
        setApiStatus("done")
      } else {
        setApiImages(null)
        setApiStatus("notfound")
      }
    })
    .catch(() => {
      if (apiImagesAliveRef.current) setApiStatus((s) => (s === "loading" ? "error" : s))
    })
}

useEffect(() => {
  if (!isModal) loadApiImages()
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [decodedVillaName, isModal])

// A hung request (offline, stalled proxy) must not leave a spinner forever.
useEffect(() => {
  if (apiStatus !== "loading") return undefined
  const timer = setTimeout(() => {
    setApiStatus((s) => (s === "loading" ? "error" : s))
  }, 8000)
  return () => clearTimeout(timer)
}, [apiStatus])

// Server recovery: retry the DB lookup if it failed at first load.
useServerRecovery(() => {
  if (apiStatus !== "done") loadApiImages()
})

// Store source route when component mounts
useEffect(() => {
  if (isModal) {
    // For modal usage, set source route from backTo prop or default to rooms
    setSourceRoute(backTo || "/")
  } else {
    // For URL-based usage, extract the referring path from location state if available
    if (location.state?.from) {
      setSourceRoute(location.state.from)
    } else {
      // Default to the villa listing if no specific source is known
      setSourceRoute(`/`)
    }
  }
}, [location.state, villaname, isModal, backTo])

// Resolve the static local collection for this villa name, if one exists.
const normalizedVillaName = normalizeVillaKey(decodedVillaName)
const staticCollectionKey = normalizedVillaName
  ? Object.keys(villaImageCollections).find((key) => normalizeVillaKey(key) === normalizedVillaName) ||
    Object.keys(villaImageCollections).find((key) => {
      const nk = normalizeVillaKey(key)
      return new RegExp(`(?<![a-z0-9])${escapeRegExpForGallery(nk)}(?![a-z0-9])`).test(normalizedVillaName)
        || new RegExp(`(?<![a-z0-9])${escapeRegExpForGallery(normalizedVillaName)}(?![a-z0-9])`).test(nk)
    })
  : null
const staticImages = staticCollectionKey ? villaImageCollections[staticCollectionKey] : EMPTY_GALLERY_IMAGES
const stateImages = Array.isArray(location.state?.images) ? location.state.images : EMPTY_GALLERY_IMAGES

// Get images from props (modal), location state, DB/Supabase, or local
// collections. No default villa: an unmatched name honestly yields an empty
// gallery, never another villa's photos mislabelled as this one's.
const images = useMemo(() => (
  isModal
    ? (propImages || EMPTY_GALLERY_IMAGES)
    : (stateImages.length > 0
      ? stateImages
      : (apiImages && apiImages.length > 0 ? apiImages : staticImages))
), [isModal, propImages, stateImages, apiImages, staticImages])
const villaName = isModal ? propVillaName : (location.state?.villaName || decodedVillaName || "Villa")
const isKnownVilla = Boolean(isModal || staticCollectionKey || apiStatus === "done" || stateImages.length > 0)

useEffect(() => {
  setSelectedImageIndex(0)
  setLightboxIndex(null)
}, [images])

// Clean up body styles when unmounting, restoring whatever was there before.
useEffect(() => {
  const previous = {
    overflow: document.body.style.overflow,
    position: document.body.style.position,
    top: document.body.style.top,
    width: document.body.style.width,
  }
  // When component mounts, prevent scrolling on the body
  document.body.style.overflow = 'hidden';

  // When component unmounts, restore scrolling
  return () => {
    // In modal mode the page that opened us owns its own scroll lock and
    // clears it in its close handler; restoring our captured "hidden" value
    // would re-lock the listing after the modal is gone.
    document.body.style.overflow = isModal ? '' : previous.overflow;
    document.body.style.position = previous.position;
    document.body.style.top = previous.top;
    document.body.style.width = previous.width;
  };
  // Mount-only: the scroll lock should not re-capture on prop changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

const handleBackClick = () => {
  if (isModal && onClose) {
    // For modal usage, call the onClose callback
    onClose()
  } else {
    // For URL-based usage, navigate to the source route
    if (sourceRoute) {
      navigate(sourceRoute)
    } else {
      // Fallback to previous page if no specific source route is known
      navigate(-1)
    }
  }
}

const closeLightbox = () => {
  setLightboxIndex(null)
  const trigger = lightboxTriggerRef.current
  lightboxTriggerRef.current = null
  if (trigger && typeof trigger.focus === "function") {
    // Return keyboard users to the photo they opened.
    setTimeout(() => trigger.focus(), 0)
  }
}

const openLightbox = (idx, triggerEl) => {
  if (!images[idx]) return
  lightboxTriggerRef.current = triggerEl || null
  setSelectedImageIndex(idx)
  setLightboxIndex(idx)
}

const stepLightbox = (delta) => {
  if (images.length === 0) return
  setLightboxIndex((prev) => {
    if (prev === null) return prev
    const next = (prev + delta + images.length) % images.length
    setSelectedImageIndex(next)
    return next
  })
}

// Escape closes the lightbox first (or leaves the page when it is closed);
// arrow keys browse photos while the lightbox is open.
useEffect(() => {
  const onKey = (e) => {
    if (lightboxIndex !== null) {
      if (e.key === "Escape") { e.preventDefault(); closeLightbox(); return }
      if (e.key === "ArrowRight") { e.preventDefault(); stepLightbox(1); return }
      if (e.key === "ArrowLeft") { e.preventDefault(); stepLightbox(-1); return }
      return
    }
    if (e.key === "Escape") handleBackClick()
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [lightboxIndex, isModal, onClose, sourceRoute, images.length]);

useEffect(() => {
  if (lightboxIndex !== null && lightboxCloseRef.current) {
    lightboxCloseRef.current.focus()
  }
}, [lightboxIndex]);

const getGalleryRows = (imgCount) => {
if (!imgCount) return []

const rows = []
let i = 0
let big = true

while (i < imgCount) {
if (big) {
rows.push([i])
i += 1
} else {
const row = []
for (let k = 0; k < 3 && i < imgCount; k++, i++) row.push(i)
if (row.length > 0) rows.push(row)
}
big = !big
}
return rows
}

const galleryRows = getGalleryRows(images.length)

const showLoading = images.length === 0 && apiStatus === "loading"
const showLoadError = images.length === 0 && apiStatus === "error"
const showEmpty = images.length === 0 && !showLoading && !showLoadError
const showUnknownVilla = showEmpty && !isKnownVilla

// If not open (modal usage), don't render
if (isModal && !isOpen) {
return null
}

const content = (
<div
  className={`fixed left-0 right-0 bottom-0 bg-white flex flex-col ${lightboxIndex !== null ? "z-[70]" : "z-40"}`}
  style={navHeight ? { top: `${navHeight}px` } : undefined}
>
{/* Header */}
<div className="w-full bg-white border-b border-gray-200 shadow-sm">
  <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 p-4 md:px-8">
    <div className="shrink-0">
      <button
        onClick={handleBackClick}
        className="flex items-center gap-2 text-gray-700 hover:text-[#D4AF37] font-medium transition-colors"
      >
        <ChevronLeft className="h-5 w-5" />
        <span>Back</span>
      </button>
    </div>
    <div className="text-center flex-1 min-w-0 px-1">
      <h2 className="text-lg md:text-xl font-bold text-gray-900 break-words">{villaName} Photos</h2>
    </div>
    <div className="flex items-center gap-4 shrink-0">
      <button
        onClick={handleBackClick}
        className="flex items-center gap-2 text-gray-700 hover:text-[#D4AF37] font-medium transition-colors"
      >
        <X className="h-5 w-5" />
        <span>Close</span>
      </button>
    </div>
  </div>
</div>

{/* Main Content Area */}
<div className="flex-1 overflow-y-auto overscroll-contain bg-gray-50 pb-12">
  <div className="max-w-7xl mx-auto p-4 sm:p-6 md:p-8">
    {showLoading ? (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-center text-gray-900" role="status">
          <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-[#D4AF37] mx-auto mb-4"></div>
          <p className="text-lg font-medium">Loading photos...</p>
        </div>
      </div>
    ) : showLoadError ? (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-center max-w-md px-2" role="alert">
          <p className="text-lg font-medium text-gray-900">We couldn't load these photos right now.</p>
          <p className="mt-2 text-sm text-gray-600">Please check your connection and try again.</p>
          <button
            type="button"
            onClick={loadApiImages}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#D4AF37] hover:bg-[#E5C048] px-6 py-2 font-semibold text-black transition-colors"
          >
            Try again
          </button>
        </div>
      </div>
    ) : showEmpty ? (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-center max-w-md px-2" role="status">
          <p className="text-lg font-medium text-gray-900">
            {showUnknownVilla
              ? `We couldn't find a villa called “${villaName}”.`
              : "No photos available for this villa yet."}
          </p>
          {showUnknownVilla && (
            <p className="mt-2 text-sm text-gray-600">No photos available for this villa yet.</p>
          )}
          <button
            type="button"
            onClick={() => navigate("/")}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#D4AF37] hover:bg-[#E5C048] px-6 py-2 font-semibold text-black transition-colors"
          >
            Browse villas
          </button>
        </div>
      </div>
    ) : (
      <div className="space-y-8 md:space-y-12">
        {/* Alternating Gallery Rows */}
        {galleryRows.map((row, rowIdx) => (
          <div key={rowIdx} className={`flex flex-col md:flex-row gap-6 ${row.length === 1 ? "" : "justify-between"}`}>
            {row.length === 1 ? (
              // Big Featured Image
              <div
                className={`w-full relative cursor-pointer bg-white rounded-2xl shadow-md overflow-hidden hover:shadow-xl transition-all duration-300 group ${
                  selectedImageIndex === row[0] ? "ring-4 ring-[#D4AF37]" : ""
                }`}
                style={{ minHeight: "480px", maxHeight: "720px" }}
                role="button"
                tabIndex={0}
                aria-pressed={selectedImageIndex === row[0]}
                aria-label={`View photo ${row[0] + 1} of ${villaName}`}
                onClick={(e) => openLightbox(row[0], e.currentTarget)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLightbox(row[0], e.currentTarget) } }}
              >
                <img
                  src={storageThumbUrl(images[row[0]]) || "/placeholder.svg"}
                  alt={`${villaName} ${row[0] + 1}`}
                  loading="eager"
                  className="w-full h-[480px] md:h-[680px] object-cover group-hover:scale-102 transition-transform duration-300"
                  onError={(e) => {
                    const target = e.target
                    target.onerror = null
                    target.src = "/placeholder.svg"
                  }}
                />
                {selectedImageIndex === row[0] && <div className="absolute inset-0 bg-[#D4AF37]/10"></div>}
              </div>
            ) : (
              // Three Large Thumbnail Images
              row.map((imgIdx) => {
                const img = images[imgIdx]
                return (
                  <div
                    key={imgIdx}
                    className={`flex-1 relative cursor-pointer bg-white rounded-2xl shadow-md overflow-hidden hover:shadow-xl transition-all duration-300 group ${
                      selectedImageIndex === imgIdx ? "ring-4 ring-[#D4AF37]" : ""
                    }`}
                    style={{ minHeight: "240px", maxHeight: "360px" }}
                    role="button"
                    tabIndex={0}
                    aria-pressed={selectedImageIndex === imgIdx}
                    aria-label={`View photo ${imgIdx + 1} of ${villaName}`}
                    onClick={(e) => openLightbox(imgIdx, e.currentTarget)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLightbox(imgIdx, e.currentTarget) } }}
                  >
                    <img
                      src={storageThumbUrl(img) || "/placeholder.svg"}
                      alt={`${villaName} ${imgIdx + 1}`}
                      loading="lazy"
                      className="w-full h-64 md:h-80 object-cover group-hover:scale-105 transition-transform duration-300"
                      onError={(e) => {
                        const target = e.target
                        target.onerror = null
                        target.src = "/placeholder.svg"
                      }}
                    />
                    {selectedImageIndex === imgIdx && <div className="absolute inset-0 bg-[#D4AF37]/10"></div>}
                  </div>
                )
              })
            )}
          </div>
        ))}

                {/* Image counter */}
        {images.length > 0 && (
          <div className="text-center font-medium text-gray-600 text-sm py-4">
            {selectedImageIndex + 1} of {images.length} photos
          </div>
        )}
      </div>
    )}
  </div>
</div>

{/* Full-screen photo viewer: thumbnails and the big tiles open it. */}
{lightboxIndex !== null && images[lightboxIndex] && (
  <div
    role="dialog"
    aria-modal="true"
    aria-label={`${villaName} photo viewer`}
    className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95 p-4"
    onClick={(e) => { if (e.target === e.currentTarget) closeLightbox() }}
  >
    <button
      ref={lightboxCloseRef}
      type="button"
      aria-label="Close photo viewer"
      onClick={closeLightbox}
      className="absolute right-4 top-4 z-10 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
    >
      <X className="h-6 w-6" />
    </button>
    {images.length > 1 && (
      <button
        type="button"
        aria-label="Previous photo"
        onClick={() => stepLightbox(-1)}
        className="absolute left-2 md:left-6 z-10 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
      >
        <ChevronLeft className="h-8 w-8" />
      </button>
    )}
    <img
      src={images[lightboxIndex]}
      alt={`${villaName} ${lightboxIndex + 1}`}
      className="max-h-[85vh] max-w-full object-contain rounded-lg"
      onError={(e) => {
        const target = e.target
        target.onerror = null
        target.src = "/placeholder.svg"
      }}
    />
    {images.length > 1 && (
      <button
        type="button"
        aria-label="Next photo"
        onClick={() => stepLightbox(1)}
        className="absolute right-2 md:right-6 z-10 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
      >
        <ChevronRight className="h-8 w-8" />
      </button>
    )}
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-sm font-medium text-white" aria-live="polite">
      {lightboxIndex + 1} of {images.length} photos
    </div>
  </div>
)}

{/* Add a floating button to view villa details if we came from a specific villa */}{/* Add a floating button to view villa details if we came from a specific villa */}
{sourceRoute && sourceRoute.includes('/villa/') && (
<div className="fixed bottom-4 left-1/2 transform -translate-x-1/2 z-50">
  <button
    onClick={() => navigate(sourceRoute)}
    className="bg-[#D4AF37] hover:bg-[#E5C048] text-black font-semibold py-2 px-6 rounded-full shadow-lg transition-all duration-300 flex items-center gap-2"
  >
    <span>View Villa Details</span>
  </button>
</div>
)}
</div>
)

// Return content wrapped in modal overlay if used as modal, otherwise return as-is
return isModal ? (
  <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center">
    <div className="w-full h-full bg-white overflow-hidden">
      {content}
    </div>
  </div>
) : content

}

export default PhotoGallery
