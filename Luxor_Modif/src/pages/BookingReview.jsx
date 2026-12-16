import React, { useEffect, useState, useRef } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { toast } from "../utils/toast"
import {
  Calendar,
  Users,
  MapPin,
  Phone,
  Clock,
  Mail,
  User,
  Shield,
  CreditCard,
  ArrowLeft,
  CheckCircle2,
  Lock,
} from "lucide-react"
import { useAuth } from "../context/AuthContext"
import { useServerRecovery } from "../context/ServerStatusContext"
import { api, friendlyErrorMessage } from "../utils/apiClient"
import { useVillaCoverMap, coverForName } from "../utils/villaImageUtils"
import { API_BASE_URL, requireApiBaseUrl } from "../config/api"
import { countryCodes } from "../utils/countryCodes"
import { parseDay } from "../utils/date"

const villaImageMap = {
  "Amrith Palace": "/AmrithPalace/AP8.jpg",
  "East Coast Villa": "/eastcoastvilla/EC1.jpg",
  "Empire Anand Villa Samudra": "/empireanandvillasamudra/anandvilla1.jpg",
  "Ram Water Villa": "/ramwatervilla/RW1.jpg",
  "Lavish Villa I": "/LavishVilla 1/lvone18.jpg",
  "Lavish Villa II": "/LavishVilla 2/lvtwo22.jpg",
  "Lavish Villa III": "/LavishVilla 3/lvthree5.jpg",
  "Opal Villa": "/opal/opal5.jpg",
  "Opal": "/opal/opal5.jpg",
  "Hermes Villa 4Bhk": "/hermesvilla/hermes1.jpg",
  "Ram New Water Villa 5Bhk": "/ramnewwatervilla/ramnew1.jpg",
  "Rooftop Villa 2Bhk": "/rooftopvilla/rooftop1.jpg",
  default: "/AmrithPalace/AP8.jpg",
}

const loadRazorpayScript = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      return resolve(true)
    }
    const script = document.createElement("script")
    script.src = "https://checkout.razorpay.com/v1/checkout.js"
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => {
      console.error("Failed to load Razorpay script")
      resolve(false)
    }
    document.body.appendChild(script)
  })
}

// Helper to clean & extract valid human name (not email address)
const getCleanName = (rawName, userObj) => {
  if (rawName && typeof rawName === "string" && !rawName.includes("@") && rawName.trim().length > 0) {
    return rawName.trim()
  }
  const uName = userObj?.name || userObj?.firstName || ""
  if (uName && typeof uName === "string" && !uName.includes("@") && uName.trim().length > 0) {
    return uName.trim()
  }
  // Check previous booking details from localStorage
  const lastGuest = localStorage.getItem("lastBookingGuest")
  if (lastGuest) {
    try {
      const parsed = JSON.parse(lastGuest)
      if (parsed.name && !parsed.name.includes("@") && parsed.name.trim().length > 0) {
        return parsed.name.trim()
      }
    } catch (_e) {
      /* ignore invalid JSON */
    }
  }
  return ""
}

const getCleanEmail = (rawEmail, userObj) => {
  if (rawEmail && typeof rawEmail === "string" && rawEmail.includes("@")) {
    return rawEmail.trim()
  }
  if (userObj?.email && typeof userObj.email === "string" && userObj.email.includes("@")) {
    return userObj.email.trim()
  }
  const lastGuest = localStorage.getItem("lastBookingGuest")
  if (lastGuest) {
    try {
      const parsed = JSON.parse(lastGuest)
      if (parsed.email && parsed.email.includes("@")) return parsed.email.trim()
    } catch (_e) {
      /* ignore invalid JSON */
    }
  }
  return ""
}

const getCleanPhone = (rawPhone, userObj) => {
  // Strip any international prefix (+91, +44, …), not just India's, so a
  // previously saved guest phone still fills this field correctly.
  const sanitize = (p) => (p ? String(p).replace(/^\+\d+\s*/, "").replace(/\D/g, "").slice(-10) : "")
  if (rawPhone && sanitize(rawPhone).length >= 10) return sanitize(rawPhone)
  const uPhone = userObj?.phoneNumber || userObj?.phone || ""
  if (uPhone && sanitize(uPhone).length >= 10) return sanitize(uPhone)
  const lastGuest = localStorage.getItem("lastBookingGuest")
  if (lastGuest) {
    try {
      const parsed = JSON.parse(lastGuest)
      if (parsed.phone && sanitize(parsed.phone).length >= 10) return sanitize(parsed.phone)
    } catch (_e) {
      /* ignore invalid JSON */
    }
  }
  return ""
}

// Money on this page must render exactly as the server quotes it. Falling back
// to a raw float produced totals like "₹195,142.5" (and disagreed with the
// paise amount Razorpay captures), so every amount goes through one formatter.
const formatMoney = (value) => {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return "0"
  return amount.toLocaleString("en-IN", { minimumFractionDigits: amount % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })
}

// Check-in/out times are stored as 24-hour "14:00" but guests read 12-hour
// clock times. Keep both in one place so the summary and the booking match.
const formatTime12h = (value, fallback) => {
  const [h, m] = String(value || fallback || "").split(":").map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return ""
  const suffix = h >= 12 ? "PM" : "AM"
  const hour = h % 12 || 12
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`
}

const PACKAGE_LABELS = {
  standard_full: "Full Villa",
  villa_horizon_suite: "Villa + Horizon Suite",
  midweek_couple_regular: "Midweek Couple's Retreat",
  midweek_couple_horizon: "Midweek Couple's + Horizon Suite",
  midweek_family: "Midweek Family Stay",
}

const formatStayDate = (value, options) => {
  const date = parseDay(value)
  return date ? date.toLocaleDateString("en-US", options) : ""
}

export default function BookingReview() {
  const location = useLocation()
  const navigate = useNavigate()
  const { authToken, isAuthenticated, user, logout } = useAuth()
  const coverMap = useVillaCoverMap()

  const [bookingData, setBookingData] = useState(null)
  const [paymentProcessing, setPaymentProcessing] = useState(false)

  // Guest details form state
  const [guestName, setGuestName] = useState("")
  const [guestEmail, setGuestEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [countryCode, setCountryCode] = useState("+91")
  // Guest address for this booking — stored per booking on the server and
  // shown on the booking details, admin view and tax invoice.
  const [address, setAddress] = useState({ street: "", city: "", state: "", country: "India", zipCode: "" })
  const setAddressField = (field) => (e) => setAddress((prev) => ({ ...prev, [field]: e.target.value }))

  // Hold Timer (5 minutes) and server-side booking lock.
  // The pill always shows "Slot reserved for: MM:SS" counting down to the
  // SERVER lock expiry. At zero the hold is over (slot released) and the red
  // expired state appears with an explicit Extend action — never an
  // automatic renewal.
  const [timeLeft, setTimeLeft] = useState(300)
  const [slotTaken, setSlotTaken] = useState(false)
  const [slotTakenReason, setSlotTakenReason] = useState("taken")
  const [holdRenewFailed, setHoldRenewFailed] = useState(false)
  const [holdConfirmed, setHoldConfirmed] = useState(false)
  const [renewingHold, setRenewingHold] = useState(false)
  const timerRef = useRef(null)
  const renewingRef = useRef(false)
  const holdKeyRef = useRef(null)
  const lockPayloadRef = useRef(null)
  const lockIdRef = useRef(null)
  const lockRetryRef = useRef(null)
  // One in-flight lock POST per villa+dates. StrictMode mounts the effect twice
  // in development; without this the page sent two identical hold requests.
  const lockCreatePromiseRef = useRef(null)
  const [bookingLockId, setBookingLockId] = useState(null)

  const rememberLockId = (id) => {
    lockIdRef.current = id
    setBookingLockId(id)
  }

  // Runs the MM:SS countdown to the SERVER lock expiry. At zero the hold is
  // genuinely over (slot released): show the expired state. A fresh hold is
  // only ever created by an explicit user action (new selection / Extend),
  // never silently by a refresh or by this timer.
  const startHoldCountdown = (expiryMs) => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.floor((expiryMs - Date.now()) / 1000))
      setTimeLeft(remaining)
      if (remaining <= 0) {
        clearInterval(timerRef.current)
        setHoldConfirmed(false)
        setHoldRenewFailed(true)
      }
    }, 1000)
  }

  // Creates a fresh 5-minute server lock and restarts the countdown in the
  // same pill. Returns false when the slot is gone (taken/offline).
  const renewHold = async () => {
    if (renewingRef.current) return false
    const payload = lockPayloadRef.current
    if (!payload) return false
    renewingRef.current = true
    setRenewingHold(true)
    try {
      requireApiBaseUrl()
      const token = localStorage.getItem("authToken")
      const lockResponse = await fetch(`${API_BASE_URL}/api/booking-locks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })
      if (!lockResponse.ok) {
        if (lockResponse.status === 401) {
          await handleSessionExpired()
          return false
        }
        const isConflict = lockResponse.status === 409
        setHoldConfirmed(false)
        setHoldRenewFailed(true)
        setSlotTaken(true)
        setSlotTakenReason(isConflict ? "taken" : "error")
        return false
      }
      const lockData = await lockResponse.json().catch(() => ({}))
      const newLockId = lockData.id || lockData.lock?.id
      if (newLockId && lockIdRef.current && newLockId !== lockIdRef.current) {
        try {
          await fetch(`${API_BASE_URL}/api/booking-locks/${lockIdRef.current}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          })
        } catch (e) {
          console.warn("Failed to release old lock:", e)
        }
      }
      if (newLockId) rememberLockId(newLockId)
      const serverExpiry = Date.parse(lockData.lock?.expiresAt || lockData.expiresAt || "")
      const expiry = !isNaN(serverExpiry) ? serverExpiry : Date.now() + 5 * 60 * 1000
      if (holdKeyRef.current) localStorage.setItem(holdKeyRef.current, String(expiry))
      setHoldRenewFailed(false)
      setSlotTaken(false)
      setSlotTakenReason("taken")
      setHoldConfirmed(true)
      setTimeLeft(Math.max(0, Math.floor((expiry - Date.now()) / 1000)))
      startHoldCountdown(expiry)
      return true
    } catch (e) {
      console.warn("Failed to renew booking hold:", e)
      setHoldConfirmed(false)
      setHoldRenewFailed(true)
      setSlotTaken(true)
      setSlotTakenReason("offline")
      return false
    } finally {
      renewingRef.current = false
      setRenewingHold(false)
    }
  }

  useEffect(() => {
    // Auth check
    const token = authToken || localStorage.getItem("authToken")
    if (!isAuthenticated && !token) {
      localStorage.setItem("authRedirectUrl", "/booking-review")
      if (location.state?.bookingData) {
        localStorage.setItem("pendingBookingReview", JSON.stringify(location.state.bookingData))
      }
      toast.warning("Please sign in to complete your booking.")
      navigate("/sign-in", { state: { from: "/booking-review" }, replace: true })
      return
    }

    // Load booking data from location state or localStorage
    let data = location.state?.bookingData
    if (!data) {
      const stored = localStorage.getItem("pendingBookingReview") || localStorage.getItem("pendingBookingData")
      if (stored) {
        try {
          data = JSON.parse(stored)
        } catch (e) {
          console.error("Failed to parse stored booking data:", e)
        }
      }
    }

    if (data) {
      setBookingData(data)
      setGuestName(getCleanName(data.guestName, user))
      setGuestEmail(getCleanEmail(data.email, user))
      setPhone(getCleanPhone(data.phone, user))
      if (data.countryCode) setCountryCode(data.countryCode)

      // Prefill the address: booking payload → last guest → profile address.
      const savedAddress = (() => {
        const candidates = [data.address, user?.address]
        try {
          const last = JSON.parse(localStorage.getItem("lastBookingGuest") || "{}")
          candidates.push(last.address)
        } catch { /* ignore */ }
        for (const c of candidates) {
          if (c && typeof c === "object" && (c.street || c.city)) return c
          if (typeof c === "string" && c.trim()) return { street: c }
        }
        return null
      })()
      if (savedAddress) {
        setAddress({
          street: savedAddress.street || "",
          city: savedAddress.city || "",
          state: savedAddress.state || "",
          country: savedAddress.country || "India",
          zipCode: savedAddress.zipCode || "",
        })
      }

      // Remember the lock payload so an expired hold can be renewed in place.
      lockPayloadRef.current = {
        villaId: data.villaId || data.id || data._id,
        villaName: data.villaName || "Villa",
        checkIn: data.checkInDate || data.checkIn,
        checkOut: data.checkOutDate || data.checkOut,
      }
      holdKeyRef.current = `bookingHoldExpiry:${lockPayloadRef.current.villaId}:${lockPayloadRef.current.checkIn}:${lockPayloadRef.current.checkOut}`

      // If this exact villa+dates hold already expired (e.g. refresh after
      // the 5 minutes ran out), do NOT silently create a fresh lock — the
      // slot was released; the guest re-selects dates to book again.
      const storedExpiry = Number(localStorage.getItem(holdKeyRef.current))
      const holdAlreadyExpired = !isNaN(storedExpiry) && storedExpiry > 0 && storedExpiry <= Date.now()

      // Create server-side booking lock when data loads
      const lockRequestKey = `${lockPayloadRef.current.villaId}|${lockPayloadRef.current.checkIn}|${lockPayloadRef.current.checkOut}`
      const createLockOnce = async () => {
        try {
          // Never silently create a fresh hold after the stored one expired
          // (e.g. the retry after a server outage happened minutes later).
          const storedNow = Number(localStorage.getItem(holdKeyRef.current))
          if (!isNaN(storedNow) && storedNow > 0 && storedNow <= Date.now()) {
            setTimeLeft(0)
            setHoldConfirmed(false)
            setHoldRenewFailed(true)
            lockRetryRef.current = null
            return
          }
          requireApiBaseUrl()
          const lockResponse = await fetch(`${API_BASE_URL}/api/booking-locks`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(lockPayloadRef.current),
          })
          if (lockResponse.ok) {
            const lockData = await lockResponse.json()
            const newLockId = lockData.id || lockData.lock?.id
            if (newLockId) rememberLockId(newLockId)
            setSlotTaken(false)
            setSlotTakenReason("taken")
            setHoldConfirmed(true)
            // Anchor to the SERVER lock expiry (source of truth). The backend
            // returns the existing lock unchanged on refresh within the
            // window, so the countdown continues seamlessly; after expiry we
            // never reach here because createLock is skipped below.
            const serverExpiry = Date.parse(lockData.lock?.expiresAt || lockData.expiresAt || "")
            const expiryMs = !isNaN(serverExpiry)
              ? serverExpiry
              : (storedExpiry > Date.now() ? storedExpiry : Date.now() + 5 * 60 * 1000)
            if (holdKeyRef.current) localStorage.setItem(holdKeyRef.current, String(expiryMs))
            setHoldRenewFailed(false)
            setTimeLeft(Math.max(0, Math.floor((expiryMs - Date.now()) / 1000)))
            startHoldCountdown(expiryMs)
          } else {
            if (lockResponse.status === 401) {
              await handleSessionExpired()
              return
            }
            const lockErr = await lockResponse.json().catch(() => ({}))
            const isConflict = lockResponse.status === 409
            setHoldConfirmed(false)
            setHoldRenewFailed(false)
            setSlotTaken(true)
            setSlotTakenReason(isConflict ? "taken" : "error")
            toast.error(
              isConflict
                ? (lockErr.error || "These dates were just taken by another guest. Please choose different dates.")
                : "We couldn't confirm your slot hold right now. Please check your connection and retry."
            )
          }
        } catch (e) {
          console.warn("Failed to create booking lock:", e)
          setHoldConfirmed(false)
          setHoldRenewFailed(false)
          setSlotTaken(true)
          setSlotTakenReason("offline")
          toast.error("Cannot reach the server — your slot hold could not be confirmed. Please check your connection.")
        }
      }
      const createLock = () => {
        const inFlight = lockCreatePromiseRef.current
        if (inFlight && inFlight.key === lockRequestKey) return inFlight.promise
        const promise = createLockOnce()
        lockCreatePromiseRef.current = { key: lockRequestKey, promise }
        promise.finally(() => {
          if (lockCreatePromiseRef.current?.promise === promise) lockCreatePromiseRef.current = null
        })
        return promise
      }
      lockRetryRef.current = createLock
      if (!holdAlreadyExpired) {
        createLock()
      }
    } else {
      toast.error("No active booking found. Please select a villa to book.")
      navigate("/")
    }

    // Countdown seeding: while the original hold is still valid, keep
    // counting from its stored expiry (createLock then re-anchors to the
    // server expiry). Once expired, stay expired until the guest picks
    // dates again (booking-form clears the key on a fresh selection) or
    // explicitly extends below.
    const holdKey = holdKeyRef.current || "bookingHoldExpiry"
    const seededExpiry = Number(localStorage.getItem(holdKey))
    if (!isNaN(seededExpiry) && seededExpiry > 0 && seededExpiry <= Date.now()) {
      setTimeLeft(0)
      setHoldConfirmed(false)
      setHoldRenewFailed(true)
    } else if (!isNaN(seededExpiry) && seededExpiry > Date.now()) {
      setHoldConfirmed(true)
      setTimeLeft(Math.max(0, Math.floor((seededExpiry - Date.now()) / 1000)))
      startHoldCountdown(seededExpiry)
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      lockRetryRef.current = null
      // Release server-side lock on unmount (ref: state here would be stale)
      const activeLockId = lockIdRef.current
      if (activeLockId) {
        fetch(`${API_BASE_URL}/api/booking-locks/${activeLockId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }).catch((e) => console.warn("Failed to release lock on unmount:", e))
      }
    }
  // Session-expiry helper is recreated per render; the lock effect reads it
  // only when a 401 actually comes back, so it must not retrigger lock creation.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state, isAuthenticated, authToken, user, navigate])

  // Guest edits are stored back into the pending booking for this villa/dates,
  // so a refresh (or returning from sign-in) keeps what the guest typed and the
  // address travels with the booking payload instead of only in a global
  // "last guest" blob. No payment/card data is ever written here.
  useEffect(() => {
    if (!bookingData) return
    const addressSnapshot = {
      street: address.street,
      city: address.city,
      state: address.state,
      country: address.country,
      zipCode: address.zipCode,
    }
    const guestSnapshot = {
      guestName,
      email: guestEmail,
      phone: phone.replace(/\D/g, ""),
      countryCode,
      address: addressSnapshot,
    }
    try {
      localStorage.setItem("pendingBookingReview", JSON.stringify({ ...bookingData, ...guestSnapshot }))
      const pendingData = localStorage.getItem("pendingBookingData")
      if (pendingData) {
        const parsed = JSON.parse(pendingData)
        if (parsed && typeof parsed === "object") {
          localStorage.setItem("pendingBookingData", JSON.stringify({ ...parsed, ...guestSnapshot }))
        }
      }
    } catch {
      /* storage unavailable — the form still works for this visit */
    }
  }, [bookingData, guestName, guestEmail, phone, countryCode, address])

  // Mobile UPI return handler: Razorpay redirects the browser back to
  // /booking-review?razorpay_payment_id=…&razorpay_order_id=…&razorpay_signature=…
  // after the guest pays in GPay/PhonePe/Paytm. Verify server-side (the
  // backend re-checks the signature and amount) and continue to My Bookings.
  const paymentReturnHandledRef = useRef(false)
  useEffect(() => {
    if (paymentReturnHandledRef.current) return
    const params = new URLSearchParams(location.search)
    const paymentId = params.get("razorpay_payment_id")
    const orderId = params.get("razorpay_order_id")
    const signature = params.get("razorpay_signature")
    if (!paymentId || !orderId || !signature) return
    paymentReturnHandledRef.current = true

    let context = null
    try { context = JSON.parse(sessionStorage.getItem("razorpayVerifyContext") || "null") } catch { context = null }
    window.history.replaceState({}, "", window.location.pathname)
    if (!context?.bookingId) {
      toast.error("We couldn't match this payment to a booking on this device. Please check My Bookings — if money was deducted, contact support with your payment ID.")
      return
    }
    sessionStorage.removeItem("razorpayVerifyContext")

    ;(async () => {
      try {
        requireApiBaseUrl()
        const token = localStorage.getItem("authToken")
        const res = await fetch(`${API_BASE_URL}/api/payments/verify`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            bookingId: String(context.bookingId),
            bookingData: { address: context.address },
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: signature,
          }),
        })
        const result = await res.json().catch(() => ({}))
        if (res.status === 401) {
          await handleSessionExpired()
          return
        }
        if (res.ok && result.success === true) {
          localStorage.removeItem("pendingBookingReview")
          localStorage.removeItem("pendingBookingData")
          toast.success("Payment successful! Your luxury stay is confirmed.")
          navigate("/my-bookings", { replace: true })
        } else {
          toast.error(result.error || result.message || "Payment verification failed. Please check My Bookings or contact support.")
        }
      } catch (err) {
        toast.error(friendlyErrorMessage(err, "Payment verification failed. Please check My Bookings or contact support."))
      }
    })()
    // Runs once on mount (payment return); navigate/toast are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Manual fallback (shown only if an automatic renewal failed): renew the
  // same 5-minute hold again. The pill design stays exactly the same.
  const handleExtendHold = async () => {
    if (renewingRef.current) return
    setHoldRenewFailed(false)
    const renewed = await renewHold()
    if (renewed) {
      toast.info("Reservation hold extended by 5 minutes.")
    } else {
      toast.error("Could not extend the reservation hold — the slot may have been taken or the server is unreachable. Please try again.")
    }
  }

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }

  const getVillaImage = (name) => {
    const cover = coverForName(coverMap, name)
    if (cover) return cover
    if (!name) return "/placeholder.svg"
    // Longest keys first so "Lavish Villa II" never matches "Lavish Villa I".
    const entries = Object.entries(villaImageMap)
      .filter(([k]) => k !== "default")
      .sort((a, b) => b[0].length - a[0].length)
    for (const [key, image] of entries) {
      if (name.toLowerCase().includes(key.toLowerCase())) {
        return image
      }
    }
    return "/placeholder.svg"
  }

  // The backend owns pricing: it charges the base nightly rate plus a 5% service
  // fee plus 18% GST, and stores that split on the booking. Deriving these numbers
  // here as well is how the page came to show a different total from the one
  // Razorpay captured, so the amounts now come from /api/quote and nothing is
  // computed locally.
  const [serverPricing, setServerPricing] = useState(null)
  const [pricingError, setPricingError] = useState("")
  const [pricingUnavailable, setPricingUnavailable] = useState(false)
  const [quoteRetry, setQuoteRetry] = useState(0)

  const quoteVillaId = bookingData?.villaId
  const quoteCheckIn = bookingData?.checkInDate || bookingData?.checkIn
  const quoteCheckOut = bookingData?.checkOutDate || bookingData?.checkOut
  const quotePackage = bookingData?.package
  const quoteHorizon = bookingData?.includeHorizonSuite

  useEffect(() => {
    let cancelled = false
    setServerPricing(null)
    setPricingError("")
    setPricingUnavailable(false)

    if (!quoteVillaId || !quoteCheckIn || !quoteCheckOut) {
      setPricingError("Select your dates to see the final price.")
      return
    }

    api("/api/quote", {
      method: "POST",
      auth: false,
      body: { villaId: quoteVillaId, checkIn: quoteCheckIn, checkOut: quoteCheckOut, package: quotePackage, includeHorizonSuite: quoteHorizon },
    })
      .then((data) => {
        if (cancelled) return
        if (data?.breakdown) {
          setServerPricing(data.breakdown)
          setPricingUnavailable(data.isAvailable === false)
        } else {
          setPricingError("We could not price these dates. Please try again.")
        }
      })
      .catch(() => {
        if (!cancelled) setPricingError("We could not reach the pricing service. Please retry.")
      })

    return () => {
      cancelled = true
    }
  }, [quoteVillaId, quoteCheckIn, quoteCheckOut, quotePackage, quoteHorizon, quoteRetry])

  // Server back after an outage: retry the price quote / slot hold
  // automatically instead of leaving the guest on an offline error panel.
  useServerRecovery(() => {
    if (pricingError) setQuoteRetry((r) => r + 1)
    if (slotTaken && (slotTakenReason === "offline" || slotTakenReason === "error") && !holdRenewFailed) {
      setSlotTaken(false)
      setSlotTakenReason("taken")
      lockRetryRef.current?.()
    }
  })

  const totalNights = serverPricing?.nights || 0
  const totalGuests = (Number(bookingData?.adults) || 1) + (Number(bookingData?.children) || 0)
  const baseAccommodation = serverPricing?.base || 0
  const serviceFee = serverPricing?.serviceFee || 0
  const taxAmount = serverPricing?.gstAmount || 0
  const offerDiscount = serverPricing?.offerDiscountAmount || 0
  const grandTotal = serverPricing?.total || 0
  const selectedPackage = bookingData?.package || ""
  const hasHorizonAddon =
    Boolean(bookingData?.includeHorizonSuite) ||
    selectedPackage === "villa_horizon_suite" ||
    selectedPackage === "midweek_couple_horizon"
  const checkInTimeLabel = formatTime12h(bookingData?.checkInTime, "14:00")
  const checkOutTimeLabel = formatTime12h(bookingData?.checkOutTime, "11:00")

  // Expired session mid-booking: preserve the pending booking for post-login
  // resume (booking-form already stored it; re-save the live state too),
  // clear the stale token, and send the guest to sign-in instead of dead-ending
  // on a raw error toast.
  const handleSessionExpired = async () => {
    // Capture the pending booking before logout() wipes booking state.
    const pending = bookingData
      ? JSON.stringify(bookingData)
      : localStorage.getItem("pendingBookingReview")
    // logout() clears BOTH storage and AuthContext state — clearing storage
    // alone left the in-memory session "authenticated", so /sign-in bounced
    // straight back here.
    await logout()
    localStorage.setItem("authRedirectUrl", "/booking-review")
    if (pending) localStorage.setItem("pendingBookingReview", pending)
    toast.warning("Your session has expired. Please sign in again to continue your booking.")
    navigate("/sign-in", { state: { from: "/booking-review" }, replace: true })
  }

  const paymentInFlightRef = useRef(false)
  const pendingBookingRef = useRef(null) // { id, key } — reused across payment retries
  const finishPayment = () => {
    paymentInFlightRef.current = false
    setPaymentProcessing(false)
  }

  const handleProceedPayment = async () => {
    requireApiBaseUrl()

    if ((timeLeft <= 0 && holdRenewFailed) || !holdConfirmed) {
      // Keep the guest on this page so they can tap Extend 5 Mins instead of
      // being bounced away with no way to recover their selection.
      if (timeLeft <= 0 && holdRenewFailed) {
        toast.warning("Your 5-minute reservation hold has expired. Tap Extend 5 Mins to hold this slot again, or re-select dates.")
      } else if (slotTaken) {
        toast.warning("Your slot hold isn't confirmed yet. Please retry the hold before paying.")
      }
      return
    }

    // Never start a payment we cannot price. Charging a locally computed total
    // against a server-side booking is what let the shown and captured amounts
    // disagree.
    if (!serverPricing || grandTotal <= 0) {
      toast.warning(pricingError || "The price for these dates is still loading. Please try again.")
      return
    }

    if (pricingUnavailable) {
      toast.warning("These dates are no longer available. Please go back and choose different dates.")
      return
    }

    const cleanName = guestName.trim()
    if (!cleanName || cleanName.includes("@") || cleanName.length < 2) {
      toast.warning("Please enter the primary guest's full name (not an email address).")
      return
    }

    const cleanEmail = guestEmail.trim()
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast.warning("Please enter a valid email address for booking confirmation.")
      return
    }

    const cleanDigits = phone.replace(/\D/g, "")
    const validPhone = countryCode === "+91"
      ? cleanDigits.length === 10
      : cleanDigits.length >= 7 && cleanDigits.length <= 15
    if (!validPhone) {
      toast.warning(
        countryCode === "+91"
          ? "Please enter a valid 10-digit mobile number."
          : "Please enter a valid mobile number (7 to 15 digits)."
      )
      return
    }

    const bookingAddress = {
      street: address.street.trim(),
      city: address.city.trim(),
      state: address.state.trim(),
      country: address.country.trim() || "India",
      zipCode: address.zipCode.trim(),
    }
    if (!bookingAddress.street || !bookingAddress.city) {
      toast.warning("Please enter your street address and city for this booking.")
      return
    }

    // Save for future pre-filling
    localStorage.setItem(
      "lastBookingGuest",
      JSON.stringify({
        name: cleanName,
        email: cleanEmail,
        phone: cleanDigits.slice(-10),
        countryCode: countryCode,
        address: bookingAddress,
      })
    )

    if (paymentInFlightRef.current) return
    paymentInFlightRef.current = true
    setPaymentProcessing(true)
    const token = authToken || localStorage.getItem("authToken")
    const idempotencyKey = pendingBookingRef.current?.key || crypto.randomUUID()

    try {
      const scriptReady = await loadRazorpayScript()
      if (!scriptReady) {
        throw new Error("Unable to load payment gateway. Please check your internet connection.")
      }

      const bookingPayload = {
        villaId: bookingData.villaId || bookingData.id || bookingData._id,
        villaName: bookingData.villaName || "Luxury Villa",
        checkIn: bookingData.checkInDate || bookingData.checkIn,
        checkOut: bookingData.checkOutDate || bookingData.checkOut,
        checkInTime: "14:00",
        checkOutTime: "11:00",
        guests: totalGuests,
        infants: Number(bookingData?.infants || 0),
        totalDays: totalNights,
        guestName: cleanName,
        email: cleanEmail,
        phone: `${countryCode} ${cleanDigits}`,
        address: bookingAddress,
        paymentMethod: "Razorpay",
        package: bookingData?.package,
        includeHorizonSuite: bookingData?.includeHorizonSuite,
        status: "pending",
        paymentStatus: "pending",
      }

      // 1. Create (or, on payment retry, reuse) the booking record. Reuse
      // keeps one pending booking + one idempotency key per checkout attempt
      // sequence instead of minting a duplicate pending booking per retry.
      let bookingId = pendingBookingRef.current?.id || null
      if (!bookingId) {
        const bookingRes = await fetch(`${API_BASE_URL}/api/bookings`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            "Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify(bookingPayload),
        })

        if (!bookingRes.ok) {
          if (bookingRes.status === 401) {
            await handleSessionExpired()
            return
          }
          const errorData = await bookingRes.json().catch(() => ({}))
          throw new Error(errorData.error || errorData.message || "Failed to initialize booking.")
        }

        const createdBookingData = await bookingRes.json()
        const bookingRecord = createdBookingData.booking || createdBookingData.data || createdBookingData
        bookingId = bookingRecord?.id || bookingRecord?._id || bookingRecord?.bookingId
        pendingBookingRef.current = { id: String(bookingId), key: idempotencyKey }

        // Release booking lock now that we have a booking record
        if (bookingLockId) {
          try {
            await fetch(`${API_BASE_URL}/api/booking-locks/${bookingLockId}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${token}` },
            })
            rememberLockId(null)
          } catch (e) {
            console.warn("Failed to release lock after booking:", e)
          }
        }
      }

      // 2. Create Razorpay order. The backend is the pricing authority: it ignores
      // any client-supplied amount and calculates the total from the booking record.
      const orderRes = await fetch(`${API_BASE_URL}/api/payments/create-order`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bookingId: String(bookingId),
          notes: {
            villaName: bookingPayload.villaName,
            guestName: bookingPayload.guestName,
          },
        }),
      })

      if (!orderRes.ok) {
        if (orderRes.status === 401) {
          await handleSessionExpired()
          return
        }
        const errorData = await orderRes.json().catch(() => ({}))
        throw new Error(errorData.error || errorData.message || "Failed to create payment order.")
      }

      const orderData = await orderRes.json()
      const order = orderData.order || orderData

      // 3. Launch Razorpay Checkout
      const keyId = orderData.keyId || orderData.key || import.meta.env.VITE_RAZORPAY_KEY
      if (!keyId) {
        throw new Error("The payment gateway is not configured for this site. Please contact us.")
      }

      // Remember which booking this checkout belongs to. On mobile, UPI
      // apps (GPay/PhonePe/Paytm) take the user out of the browser and
      // Razorpay redirects back via the backend callback with the payment
      // ids in the query string instead of calling `handler` — the return
      // handler on mount verifies the payment from this context. Desktop
      // uses the direct handler below and never redirects.
      const isMobileDevice =
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.maxTouchPoints > 0 && window.innerWidth < 1024)
      sessionStorage.setItem("razorpayVerifyContext", JSON.stringify({ bookingId: String(bookingId), address: bookingAddress }))

      const options = {
        key: keyId,
        amount: order.amount,
        currency: order.currency || "INR",
        name: "Luxor Holiday Homes Stays",
        description: `Reservation for ${bookingPayload.villaName}`,
        order_id: order.id,
        // Redirect ONLY on mobile: UPI apps (GPay/PhonePe/Paytm) take the
        // guest out of the browser, so Razorpay must redirect back via the
        // backend callback (which 302s here with the payment ids). On
        // desktop/web the direct `handler` below fires in-page — no redirect,
        // no full-page callback (which previously 404'd on the SPA host).
        ...(isMobileDevice
          ? { redirect: true, callback_url: `${API_BASE_URL}/api/payments/razorpay-callback` }
          : {}),
        prefill: {
          name: cleanName,
          email: cleanEmail,
          contact: `${countryCode}${cleanDigits}`,
        },
        theme: {
          color: "#D4AF37",
        },
        handler: async (response) => {
          try {
            // 4. Verify payment
            const verifyRes = await fetch(`${API_BASE_URL}/api/payments/verify`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                bookingId: String(bookingId),
                bookingData: { address: bookingAddress },
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            })

            if (verifyRes.status === 401) {
              await handleSessionExpired()
              return
            }
            const verifyResult = await verifyRes.json()

            if (verifyResult.success === true) {
              pendingBookingRef.current = null
              sessionStorage.removeItem("razorpayVerifyContext")
              localStorage.removeItem("pendingBookingReview")
              localStorage.removeItem("pendingBookingData")
              toast.success("Payment successful! Your luxury stay is confirmed.")
              navigate("/my-bookings", { replace: true })
            } else {
              throw new Error(verifyResult.error || verifyResult.message || "Payment verification failed.")
            }
          } catch (verifyErr) {
            console.error("Payment verification failed:", verifyErr)
            toast.error(friendlyErrorMessage(verifyErr, "Payment verification failed. Please contact customer support."))
          } finally {
            finishPayment()
          }
        },
        modal: {
          ondismiss: async () => {
            // Checkout closed without paying (modal flow). Clear the return
            // context so a stale redirect can never verify/abandon wrongly.
            // In the mobile UPI redirect flow Razorpay does not dismiss the
            // modal — the browser navigates away and back via callback_url.
            sessionStorage.removeItem("razorpayVerifyContext")
            finishPayment()
            // Release booking lock on payment dismissal (abandoned checkout)
            if (bookingLockId) {
              try {
                await fetch(`${API_BASE_URL}/api/booking-locks/${bookingLockId}`, {
                  method: "DELETE",
                  headers: { Authorization: `Bearer ${token}` },
                })
                rememberLockId(null)
              } catch (e) {
                console.warn("Failed to release lock on payment dismissal:", e)
              }
            }
          },
        },
      }

      const rzpInstance = new window.Razorpay(options)
      rzpInstance.open()

      rzpInstance.on("payment.failed", (err) => {
        toast.error(err.error?.description || "Payment was not completed.")
        finishPayment()
      })
    } catch (err) {
      console.error("Booking payment error:", err)
      toast.error(friendlyErrorMessage(err, "Something went wrong while processing your payment."))
      finishPayment()
    }
  }

  return (
    <div className="min-h-screen bg-[#faf8f5] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Navigation back */}
        <div className="mb-6 flex items-center justify-between">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-[#ca8a04] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Villa Details</span>
          </button>

          {/* Slot Reservation Hold Badge — amber MM:SS pill anchored to the
              server expiry; red expired/not-confirmed states are explicit and
              never fake a countdown. */}
          {renewingHold || (holdConfirmed && !holdRenewFailed) ? (
            <div className="flex items-center gap-2 bg-[#ca8a04]/10 text-[#ca8a04] px-3.5 py-1.5 rounded-full text-xs font-bold border border-[#ca8a04]/20 animate-pulse" role="status">
              <Clock className="w-3.5 h-3.5" />
              <span>Slot reserved for: {formatTimer(timeLeft)}</span>
            </div>
          ) : holdRenewFailed ? (
            <div className="flex items-center gap-2 bg-red-50 text-red-600 px-3.5 py-1.5 rounded-full text-xs font-bold border border-red-200" role="status">
              <Clock className="w-3.5 h-3.5" />
              <span>Hold expired</span>
              <button
                type="button"
                onClick={handleExtendHold}
                disabled={renewingHold}
                className="ml-1 underline font-semibold text-red-700 hover:text-red-900 cursor-pointer disabled:opacity-60"
              >
                Extend 5 Mins
              </button>
            </div>
          ) : slotTaken ? (
            <div className="flex items-center gap-2 bg-red-50 text-red-600 px-3.5 py-1.5 rounded-full text-xs font-bold border border-red-200" role="status">
              <Clock className="w-3.5 h-3.5" />
              <span>Hold not confirmed</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 bg-[#ca8a04]/10 text-[#ca8a04] px-3.5 py-1.5 rounded-full text-xs font-bold border border-[#ca8a04]/20" role="status">
              <Clock className="w-3.5 h-3.5 animate-spin" />
              <span>Reserving your slot…</span>
            </div>
          )}
        </div>

        <div className="text-center mb-8">
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Review & Confirm Stay</h1>
          <p className="text-gray-500 text-sm mt-1">
            Review your booking details and enter guest contact info
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Villa & Stay Summary (5 Cols) */}
          <div className="lg:col-span-5 bg-white rounded-3xl shadow-xl border border-gray-200/80 overflow-hidden">
            <div className="relative h-64 overflow-hidden">
              <img
                src={getVillaImage(bookingData?.villaName)}
                alt={bookingData?.villaName || "Villa"}
                className="w-full h-full object-cover"
                onError={(e) => {
                  if (e.currentTarget.dataset.fbk) return
                  e.currentTarget.dataset.fbk = "1"
                  e.currentTarget.src = "/placeholder.svg"
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <span className="text-[11px] font-bold uppercase tracking-wider bg-[#ca8a04] px-2.5 py-1 rounded-full">
                  Confirmed Selection
                </span>
                <h2 className="text-2xl font-bold mt-2">{bookingData?.villaName || "Luxury Villa"}</h2>
                <div className="flex items-center gap-1 text-xs text-white/80 mt-1">
                  <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{bookingData?.location || "Location on request"}</span>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="bg-gray-50/80 rounded-2xl p-4 border border-gray-100 space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-gray-200/60 gap-3">
                  <div className="flex items-center gap-2 text-gray-600 shrink-0">
                    <Calendar className="w-4 h-4 text-[#ca8a04]" />
                    <span>Dates</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-gray-900 block">
                      {bookingData?.checkInDate || bookingData?.checkIn
                        ? `${formatStayDate(bookingData.checkInDate || bookingData.checkIn, { month: "short", day: "numeric" })} — ${formatStayDate(bookingData.checkOutDate || bookingData.checkOut, { month: "short", day: "numeric", year: "numeric" })}`
                        : "Dates Selected"}
                    </span>
                    <span className="text-[11px] text-gray-500 block mt-0.5">
                      Check-in {checkInTimeLabel} · Check-out {checkOutTimeLabel}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pb-3 border-b border-gray-200/60">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Clock className="w-4 h-4 text-[#ca8a04]" />
                    <span>Duration</span>
                  </div>
                  <span className="font-bold text-gray-900">
                    {serverPricing ? `${totalNights} Night${totalNights > 1 ? "s" : ""}` : "—"}
                  </span>
                </div>

                <div className={`flex items-center justify-between ${selectedPackage || hasHorizonAddon ? "pb-3 border-b border-gray-200/60" : ""}`}>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Users className="w-4 h-4 text-[#ca8a04]" />
                    <span>Guests</span>
                  </div>
                  <span className="font-bold text-gray-900">
                    {bookingData?.adults || 1} Adult{bookingData?.adults > 1 ? "s" : ""}
                    {bookingData?.children > 0 && `, ${bookingData.children} Child${bookingData.children > 1 ? "ren" : ""}`}
                    {bookingData?.infants > 0 && `, ${bookingData.infants} Infant${bookingData.infants > 1 ? "s" : ""}`}
                  </span>
                </div>

                {(selectedPackage || hasHorizonAddon) && (
                  <div className="space-y-1.5">
                    {(selectedPackage || hasHorizonAddon) && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-gray-600">Package</span>
                        <span className="font-bold text-gray-900 text-right">
                          {PACKAGE_LABELS[selectedPackage] || (hasHorizonAddon ? "Villa + Horizon Suite" : selectedPackage)}
                        </span>
                      </div>
                    )}
                    {hasHorizonAddon && selectedPackage !== "villa_horizon_suite" && selectedPackage !== "midweek_couple_horizon" && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-gray-600">Add-on</span>
                        <span className="font-bold text-gray-900 text-right">Horizon Suite (+₹25,000 / night)</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Secure Booking Guarantee */}
              <div className="flex items-center gap-3 p-3.5 bg-emerald-50 rounded-2xl border border-emerald-100 text-xs text-emerald-800">
                <Shield className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>100% Guaranteed Luxury Stay with Direct Villa Host Support</span>
              </div>
            </div>
          </div>

          {/* Right Column: Contact Details & Price Breakdown (7 Cols) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Primary Guest Details Card */}
            <div className="bg-white rounded-3xl shadow-xl border border-gray-200/80 p-6 sm:p-8 space-y-5">
              <div className="border-b border-gray-100 pb-4">
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <User className="w-5 h-5 text-[#ca8a04]" />
                  <span>Primary Guest Details</span>
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Booking confirmation & access details will be sent here
                </p>
              </div>

              <div className="space-y-4">
                {/* Full Name */}
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="guestName">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      id="guestName"
                      maxLength={100}
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>

                {/* Email Address */}
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="guestEmail">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      id="guestEmail"
                      maxLength={254}
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="e.g. rahul@example.com"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>

                {/* Mobile Phone Number */}
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="phone">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <div className="w-32 sm:w-44 shrink-0">
                      <select
                        id="countryCode"
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="w-full px-3 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] outline-none transition-all"
                      >
                        {countryCodes.map(({ code, name, flag }) => (
                          <option key={code} value={code}>{flag} {code} · {name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="relative flex-1">
                      <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        id="phone"
                        inputMode="tel"
                        maxLength={15}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="10-digit mobile number"
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* Guest Address — stored with this booking */}
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="street">
                    Street Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      id="street"
                      maxLength={200}
                      value={address.street}
                      onChange={setAddressField("street")}
                      placeholder="e.g. 12 Beach Road, ECR"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="city">
                      City <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      id="city"
                      maxLength={100}
                      value={address.city}
                      onChange={setAddressField("city")}
                      placeholder="e.g. Chennai"
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="state">
                      State
                    </label>
                    <input
                      type="text"
                      id="state"
                      maxLength={100}
                      value={address.state}
                      onChange={setAddressField("state")}
                      placeholder="e.g. Tamil Nadu"
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="zipCode">
                      Zip / Postal Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      id="zipCode"
                      maxLength={12}
                      value={address.zipCode}
                      onChange={setAddressField("zipCode")}
                      placeholder="e.g. 600119"
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="country">
                      Country
                    </label>
                    <input
                      type="text"
                      id="country"
                      maxLength={100}
                      value={address.country}
                      onChange={setAddressField("country")}
                      placeholder="India"
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Price Breakdown & Pay Now Card */}
            <div className="bg-white rounded-3xl shadow-xl border border-gray-200/80 p-6 sm:p-8 space-y-6">
              <div className="border-b border-gray-100 pb-4">
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-[#ca8a04]" />
                  <span>Price Summary</span>
                </h3>
              </div>

              {pricingError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 font-medium flex flex-wrap items-center justify-between gap-2" role="alert">
                  <span>{pricingError}</span>
                  <button type="button" onClick={() => setQuoteRetry((r) => r + 1)} className="font-semibold underline underline-offset-2 hover:text-red-900">Retry</button>
                </div>
              )}

              <div className="space-y-3 text-sm">
                {serverPricing ? (
                <>
                <div className="flex justify-between text-gray-600">
                  <span>Accommodation ({totalNights} Night{totalNights > 1 ? "s" : ""})</span>
                  {offerDiscount > 0 ? (
                    <span className="text-right">
                      <span className="line-through text-gray-400 mr-2">₹{formatMoney(baseAccommodation + offerDiscount + (serverPricing?.discountAmount || 0))}</span>
                      <span className="font-semibold text-green-600">₹{formatMoney(baseAccommodation + (serverPricing?.discountAmount || 0))}</span>
                    </span>
                  ) : (
                    <span className="font-semibold text-gray-900">₹{formatMoney(baseAccommodation + (serverPricing?.discountAmount || 0))}</span>
                  )}
                </div>
                {offerDiscount > 0 && (
                  <p className="text-green-600 text-xs font-medium -mt-1">Offer price applied — your accommodation total is the green amount, not the struck-through price.</p>
                )}
                {(serverPricing?.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>Length-of-Stay Discount ({Math.round((serverPricing.discountRate || 0) * 100)}%)</span>
                    <span className="font-semibold">− ₹{formatMoney(serverPricing.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-600">
                  <span>Service Fee (5%)</span>
                  <span className="font-semibold text-gray-900">₹{formatMoney(serviceFee)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>GST (18%)</span>
                  <span className="font-semibold text-gray-900">₹{formatMoney(taxAmount)}</span>
                </div>
                <div className="flex justify-between text-lg font-extrabold text-gray-900 border-t border-dashed border-gray-200 pt-4">
                  <span>Total Payable</span>
                  <span className="text-[#ca8a04] text-xl">₹{formatMoney(grandTotal)}</span>
                </div>
                </>
                ) : (
                  !pricingError && <p className="text-sm text-gray-500">Calculating exact price…</p>
                )}
              </div>

              {pricingUnavailable && serverPricing && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 font-medium" role="alert">
                  These dates are no longer available. Please go back and choose different dates.
                </div>
              )}

              {slotTaken && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 font-medium flex flex-wrap items-center justify-between gap-2" role="alert">
                  <span>
                    {slotTakenReason === "offline"
                      ? "We can't reach the server right now, so your slot hold isn't confirmed. Please check your connection and retry."
                      : slotTakenReason === "error"
                        ? "We couldn't confirm your slot hold right now. Please retry."
                        : "These dates were just taken by another guest. Please go back and choose different dates."}
                  </span>
                  {slotTakenReason !== "taken" && (
                    <button
                      type="button"
                      onClick={() => {
                        setSlotTaken(false)
                        setSlotTakenReason("taken")
                        if (holdRenewFailed) handleExtendHold()
                        else lockRetryRef.current?.()
                      }}
                      className="font-semibold underline underline-offset-2 hover:text-red-900 shrink-0"
                    >
                      Retry hold
                    </button>
                  )}
                </div>
              )}

              {/* Pay Now Button */}
              <button
                type="button"
                onClick={handleProceedPayment}
                disabled={paymentProcessing || slotTaken || pricingUnavailable || !serverPricing}
                className="w-full bg-gradient-to-r from-[#D4AF37] via-[#ca8a04] to-[#BFA181] hover:brightness-105 text-white py-4 px-6 rounded-2xl font-bold flex items-center justify-center gap-3 shadow-xl shadow-[#D4AF37]/30 transition-all transform hover:scale-[1.01] active:scale-[0.98] disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {paymentProcessing ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>Securing Reservation...</span>
                  </span>
                ) : (
                  <>
                    <Lock className="w-5 h-5" />
                    <span>{serverPricing ? `Pay ₹${formatMoney(grandTotal)} via Razorpay` : "Loading price…"}</span>
                  </>
                )}
              </button>

              <div className="space-y-2 text-center">
                <div className="flex items-center justify-center gap-2 text-xs text-gray-400">
                  <Shield className="w-4 h-4 text-gray-400" />
                  <span>256-bit Encrypted & Powered by Razorpay Secure Payments</span>
                </div>
                <p className="text-[11px] text-gray-400">
                  Pay by UPI, card or netbanking. On mobile, UPI apps open securely and return you here to confirm your booking.
                </p>
                <p className="text-[11px] text-gray-500">
                  By continuing you agree to our{" "}
                  <a href="/terms" target="_blank" rel="noreferrer" className="underline hover:text-[#ca8a04]">Terms &amp; Conditions</a>
                  {" "}and{" "}
                  <a href="/privacy" target="_blank" rel="noreferrer" className="underline hover:text-[#ca8a04]">Privacy Policy</a>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
