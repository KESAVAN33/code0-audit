import React, { useState, useEffect, useRef } from "react"
import { useNavigate } from "react-router-dom"
import {
  Calendar,
  Plus,
  Minus,
  ArrowRight,
  Phone,
  Shield,
  Info,
} from "lucide-react"
import UnifiedCalendar from "./unified-calender.jsx"
import { toast } from "../../utils/toast"
import { api } from "../../utils/apiClient"
import { daysBetween, eachDay, isWeekendDay, parseDay } from "../../utils/date"
import { fetchVillaOffers, lowestOfferAmountForDate } from "../../utils/offersApi"
import { useServerRecovery } from "../../context/ServerStatusContext"

export default function BookingForm({
  villa,
  checkInDate,
  checkOutDate,
  onDateChange,
  adults = 1,
  children = 0,
  infants = 0,
  onGuestChange,
  blockedDates = [],
  blockedDatesError = false,
  onRetryBlockedDates,
  offersError = false,
  onRetryOffers,
  isSignedIn = false,
  userData = null,
  villaOffers: villaOffersProp,
  onCalendarVisibilityChange,
}) {
  const navigate = useNavigate()
  const [showCalendarModal, setShowCalendarModal] = useState(false)

  const isOpal = (villa?.name || "").trim().toLowerCase() === "opal villa"
  const [selectedPackage, setSelectedPackage] = useState("standard_full")
  const [includeHorizonSuite, setIncludeHorizonSuite] = useState(false)

  // Pricing. ?? not || so a genuine zero is not replaced by an invented default,
  // and no weekend premium is fabricated for a villa that has none.
  const weekdayPrice = isOpal ? 40000 : (Number(villa?.weekdayPrice) || Number(villa?.price) || 0)
  const weekendPrice = isOpal ? 65000 : (Number(villa?.weekendPrice) || weekdayPrice)

  // Header offer display: the entered offer amount IS the final nightly
  // price (shown directly, struck-through original beside it) — never a
  // subtraction. Promo packages and the Horizon add-on are exempt on the
  // backend, so the header only strikes for the standard package.
  // The parent already loads this villa's offers; only fetch when rendered
  // standalone without them, so opening a villa page does not hit the same
  // offers endpoint from three components.
  const hasOffersProp = Array.isArray(villaOffersProp)
  const [fetchedOffers, setFetchedOffers] = useState([])
  const offersReloadRef = useRef(null)
  useEffect(() => {
    if (hasOffersProp) return
    let cancelled = false
    if (!villa?.name) return
    const loadOffers = () => {
      fetchVillaOffers(villa.name).then((res) => {
        if (!cancelled) setFetchedOffers(res.offers || [])
      })
    }
    offersReloadRef.current = loadOffers
    loadOffers()
    return () => { cancelled = true; offersReloadRef.current = null }
  }, [villa?.name, hasOffersProp])
  useServerRecovery(() => { offersReloadRef.current?.() })
  const villaOffers = hasOffersProp ? villaOffersProp : fetchedOffers
  const isPromoSelected = ["midweek_couple_regular", "midweek_couple_horizon", "midweek_family"].includes(selectedPackage)
  const headerOfferPrice = (() => {
    if (isPromoSelected || includeHorizonSuite || !villa?.name) return 0
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
    const offer = lowestOfferAmountForDate(villaOffers, villa.name, today)
    return offer > 0 && offer < weekdayPrice ? offer : 0
  })()

  // Opal's nightly rate depends on the day of the week (Mon-Thu ₹40,000,
  // Fri/Sun ₹45,000, Sat ₹65,000) — a single "weekend" number mislabels
  // Friday/Sunday and mis-prices a fallback total. Promo packages are flat.
  const opalTiers = [
    { label: "Mon–Thu", price: 40000 },
    { label: "Fri & Sun", price: 45000 },
    { label: "Sat", price: 65000 },
  ]
  const horizonSelected = includeHorizonSuite || selectedPackage === "villa_horizon_suite" || selectedPackage === "midweek_couple_horizon"
  const horizonExtra = horizonSelected && selectedPackage !== "midweek_couple_horizon" ? 25000 : 0

  const nightlyBase = (day) => {
    if (!isOpal) return isWeekendDay(day) ? weekendPrice : weekdayPrice
    if (selectedPackage === "midweek_couple_regular" || selectedPackage === "midweek_family") return 35000
    if (selectedPackage === "midweek_couple_horizon") return 60000
    const dow = day.getDay()
    const tier = dow === 6 ? 65000 : dow === 5 || dow === 0 ? 45000 : 40000
    return tier + horizonExtra
  }

  // "Starting from" for the current selection (Opal packages change the floor).
  const headerFromPrice = isOpal
    ? (isPromoSelected ? nightlyBase(new Date()) : Math.min(...opalTiers.map((t) => t.price)) + horizonExtra)
    : weekdayPrice

  // Max guests depends on Opal package / suite
  let maxGuests = Number(villa?.guests) || 10
  if (isOpal) {
    if (selectedPackage === "midweek_couple_regular" || selectedPackage === "midweek_couple_horizon") {
      maxGuests = 2
    } else if (selectedPackage === "midweek_family") {
      maxGuests = 5
    } else if (includeHorizonSuite || selectedPackage === "villa_horizon_suite") {
      maxGuests = 12
    } else {
      maxGuests = 10
    }
  }

  // Package switches can shrink capacity below the current guest counts
  // (e.g. 4 adults carried into a 2-guest couple package). Clamp here so
  // steppers/proceed never see impossible counts (children could go negative).
  useEffect(() => {
    if (adults + children > maxGuests) {
      const excess = adults + children - maxGuests
      const newChildren = Math.max(0, children - excess)
      const remaining = adults + newChildren - maxGuests
      const newAdults = Math.max(1, adults - Math.max(0, remaining))
      onGuestChange?.(newAdults, newChildren, infants)
    }
    // maxGuests is the trigger; adults/children are read at switch time
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxGuests])

  const totalNights = checkInDate && checkOutDate ? daysBetween(checkInDate, checkOutDate) : 0

  // The service fee and GST are the server's to decide; it charges
  // base + 5% + 18% and stores that split on the booking. Until the quote returns
  // the form shows the base only, rather than guessing at tax.
  const [quote, setQuote] = useState(null)
  const [quoteError, setQuoteError] = useState("")

  useEffect(() => {
    let cancelled = false
    setQuote(null)
    setQuoteError("")

    const villaId = villa?.id || villa?._id
    if (!villaId || !checkInDate || !checkOutDate) return

    const quotePayload = {
      villaId,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      package: isOpal ? selectedPackage : undefined,
      includeHorizonSuite: isOpal ? (includeHorizonSuite || selectedPackage === "villa_horizon_suite" || selectedPackage === "midweek_couple_horizon") : undefined,
    }

    api("/api/quote", {
      method: "POST",
      auth: false,
      body: quotePayload,
    })
      .then((data) => {
        if (!cancelled) {
          if (data?.breakdown) {
            setQuote(data.breakdown)
            setQuoteError("")
          } else if (data?.error) {
            setQuoteError(data.error)
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setQuote(null)
          setQuoteError(err?.message || "Could not retrieve pricing quote")
        }
      })

    return () => {
      cancelled = true
    }
  }, [villa?.id, villa?._id, checkInDate, checkOutDate, selectedPackage, includeHorizonSuite, isOpal])

  const localBase = (() => {
    if (!checkInDate || !checkOutDate || totalNights <= 0) return weekdayPrice
    let total = 0
    eachDay(checkInDate, checkOutDate).forEach((day) => {
      total += nightlyBase(day)
    })
    return total
  })()

  const baseAccommodationTotal = quote?.base ?? localBase
  const serviceFee = quote?.serviceFee ?? 0
  const taxAmount = quote?.gstAmount ?? 0
  const grandTotal = quote?.total ?? baseAccommodationTotal
  const pricingPending = !quote
  const [proceeding, setProceeding] = useState(false)

  useEffect(() => {
    setProceeding(false)
  }, [checkInDate, checkOutDate, adults, children, infants, selectedPackage, includeHorizonSuite])

  const handleOpenCalendar = () => {
    setShowCalendarModal(true)
    if (onCalendarVisibilityChange) onCalendarVisibilityChange(true)
  }

  const handleCloseCalendar = () => {
    setShowCalendarModal(false)
    if (onCalendarVisibilityChange) onCalendarVisibilityChange(false)
  }

  const handleProceedToBooking = () => {
    if (proceeding) return
    setProceeding(true)
    setTimeout(() => setProceeding(false), 2000)
    if (!checkInDate || !checkOutDate) {
      toast.warning("Please select your check-in and check-out dates.")
      handleOpenCalendar()
      return
    }

    if (totalNights < 1) {
      toast.warning("Check-out date must be at least 1 day after check-in.")
      handleOpenCalendar()
      return
    }

    if (isOpal) {
      if (totalNights < 2) {
        toast.warning("Opal Villa requires a minimum stay of 2 nights.")
        return
      }
      if (selectedPackage === "midweek_family" && totalNights < 3) {
        toast.warning("Midweek Family Stay requires a minimum stay of 3 nights.")
        return
      }
      if (totalNights >= 28) {
        toast.info("Stays of 28 nights or longer require a custom quotation. Please call our concierge.")
        return
      }
    }

    const totalGuests = adults + children
    if (totalGuests > maxGuests) {
      toast.warning(`This package accommodates a maximum of ${maxGuests} guests.`)
      return
    }

    const hasHorizon = isOpal && (includeHorizonSuite || selectedPackage === "villa_horizon_suite" || selectedPackage === "midweek_couple_horizon")

    const bookingPayload = {
      villaId: villa?._id || villa?.id,
      villaName: villa?.name,
      location: villa?.location || "",
      checkInDate,
      checkOutDate,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      totalNights,
      // The backend's TotalDays holds nights, so pass nights, not nights + 1.
      totalDays: totalNights,
      adults,
      children,
      infants,
      guests: totalGuests,
      pricePerNight: weekdayPrice,
      weekendPrice,
      package: isOpal ? selectedPackage : undefined,
      includeHorizonSuite: hasHorizon,
      breakdown: {
        basePrice: baseAccommodationTotal,
        serviceFee,
        taxAmount,
        total: grandTotal,
        discountAmount: quote?.discountAmount || 0,
        discountRate: quote?.discountRate || 0,
        requiresApproval: quote?.requiresApproval || false,
      },
      totalAmount: grandTotal,
      guestName: userData?.name || "",
      email: userData?.email || "",
      phone: userData?.phoneNumber || userData?.phone || "",
      countryCode: "+91",
    }

    localStorage.setItem("pendingBookingReview", JSON.stringify(bookingPayload))
    // Fresh selection = fresh hold intent: clear any previous (possibly
    // expired) hold timestamp for these villa+dates so BookingReview
    // creates a new 5-minute server lock instead of inheriting expiry.
    localStorage.removeItem(`bookingHoldExpiry:${bookingPayload.villaId}:${checkInDate}:${checkOutDate}`)
    localStorage.setItem("pendingBookingData", JSON.stringify(bookingPayload))

    const isAuth = isSignedIn || Boolean(userData) || Boolean(localStorage.getItem("authToken"))

    if (!isAuth) {
      toast.warning("Please sign in to complete your booking.")
      navigate("/sign-in", {
        state: {
          from: "/booking-review",
          bookingData: bookingPayload,
        },
      })
      return
    }

    navigate("/booking-review", {
      state: { bookingData: bookingPayload },
    })
  }

  const selectPackage = (pkg) => {
    if (selectedPackage === pkg.id) return
    setSelectedPackage(pkg.id)
    setIncludeHorizonSuite(pkg.id === "villa_horizon_suite" || pkg.id === "midweek_couple_horizon")
    // Reset dates so an invalid span (e.g. over a weekend) is not carried
    // into the new package, then prompt for valid dates.
    onDateChange?.("", "")
    toast.info(`Switched to ${pkg.name}. Please select your stay dates.`)
    setTimeout(() => {
      handleOpenCalendar()
    }, 200)
  }

  return (
    <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xl overflow-hidden text-gray-900 transition-all">
      {/* Price Header */}
      <div className="bg-gradient-to-r from-[#D4AF37] to-[#BFA181] p-6 text-white">
        <div className="flex items-baseline justify-between">
          <div>
            <span className="text-xs uppercase tracking-wider text-white/80 font-medium">Starting from</span>
            <div className="flex items-baseline gap-1 mt-0.5 flex-wrap">
              {headerOfferPrice > 0 ? (
                <>
                  <span className="text-xl font-bold tracking-tight line-through text-white/60 mr-1">₹{headerFromPrice.toLocaleString()}</span>
                  <span className="text-3xl font-extrabold tracking-tight">₹{headerOfferPrice.toLocaleString()}</span>
                  <span className="ml-1 align-middle text-[10px] font-bold bg-green-500 text-white px-1.5 py-0.5 rounded">Offer</span>
                </>
              ) : (
                <span className="text-3xl font-extrabold tracking-tight">₹{headerFromPrice.toLocaleString()}</span>
              )}
              <span className="text-sm font-medium text-white/90">/ night</span>
            </div>
          </div>
          <span className="text-xs bg-black/20 backdrop-blur-sm px-3 py-1.5 rounded-full font-medium border border-white/20">
            Max {maxGuests} Guests
          </span>
        </div>
        <div className="flex items-center gap-3 mt-3 pt-3 border-t border-white/20 text-xs text-white/90 flex-wrap">
          {isOpal ? (
            isPromoSelected ? (
              <span>
                {selectedPackage === "midweek_family" ? "Midweek Family Stay" : "Midweek Couple's Retreat"}: <span className="font-bold text-white">₹{headerFromPrice.toLocaleString()}</span> / night
              </span>
            ) : (
              <>
                {opalTiers.map((tier) => (
                  <span key={tier.label}>
                    {tier.label}:{" "}
                    {headerOfferPrice > 0 && headerOfferPrice < tier.price ? (
                      <>
                        <span className="line-through text-white/60">₹{tier.price.toLocaleString()}</span>{" "}
                        <span className="font-bold text-white">₹{headerOfferPrice.toLocaleString()}</span>
                      </>
                    ) : (
                      `₹${tier.price.toLocaleString()}`
                    )}
                  </span>
                ))}
                {horizonExtra > 0 && (
                  <span>Horizon Suite: +₹{horizonExtra.toLocaleString()} / night</span>
                )}
              </>
            )
          ) : headerOfferPrice > 0 ? (
            <>
              <span>Weekdays: <span className="line-through text-white/60">₹{weekdayPrice.toLocaleString()}</span> <span className="font-bold text-white">₹{headerOfferPrice.toLocaleString()}</span></span>
              <span>•</span>
              <span>Weekends: <span className="line-through text-white/60">₹{weekendPrice.toLocaleString()}</span> <span className="font-bold text-white">₹{headerOfferPrice.toLocaleString()}</span></span>
            </>
          ) : (
            <>
              <span>Weekdays: ₹{weekdayPrice.toLocaleString()}</span>
              <span>•</span>
              <span>Weekends: ₹{weekendPrice.toLocaleString()}</span>
            </>
          )}
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* Offers could not be loaded: prices shown are base rates, and the
            guest can retry without reloading the page. */}
        {offersError && !isPromoSelected && (
          <p className="text-[11px] text-gray-500 -mb-2">
            Offer prices couldn't be checked right now.{" "}
            <button type="button" onClick={() => onRetryOffers?.()} className="underline font-semibold text-gray-700 hover:text-gray-900">
              Retry
            </button>
          </p>
        )}
        {/* Opal Villa Special Packages and Horizon Suite Selection */}
        {isOpal && (
          <div className="space-y-4 border border-[#D4AF37]/30 bg-[#ca8a04]/5 rounded-2xl p-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#ca8a04]" />
                  Select Stay Package
                </span>
                <span className="text-[11px] font-semibold text-[#ca8a04] bg-[#ca8a04]/10 px-2 py-0.5 rounded-full">
                  Villa Opul Plan
                </span>
              </div>
              <div className="space-y-2 mt-2">
                {[
                  {
                    id: "standard_full",
                    name: "Standard Full Villa",
                    badge: "Up to 10 Guests • Min 2 Nights",
                    desc: "Day-based rates (Mon-Thu ₹40k, Fri/Sun ₹45k, Sat ₹65k). Access to 4 bedrooms & all standard amenities.",
                  },
                  {
                    id: "villa_horizon_suite",
                    name: "Villa + Horizon Suite",
                    badge: "Up to 12 Guests • Min 2 Nights",
                    desc: "Full villa plus exclusive Horizon Suite (+₹25,000/night). Entire rentable property unlocked.",
                  },
                  {
                    id: "midweek_couple_regular",
                    name: "Midweek Couple's Retreat",
                    badge: "2 Adults • Mon–Thu • Min 2 Nights",
                    desc: "₹35,000 / night. 1 bedroom open with common amenities; remaining bedrooms locked.",
                  },
                  {
                    id: "midweek_couple_horizon",
                    name: "Midweek Couple's + Horizon Suite",
                    badge: "2 Adults • Mon–Thu • Min 2 Nights",
                    desc: "₹60,000 / night (₹35k + ₹25k). Horizon Suite plus common amenities; regular bedrooms locked.",
                  },
                  {
                    id: "midweek_family",
                    name: "Midweek Family Stay",
                    badge: "Up to 5 Guests • Sun–Thu • Min 3 Nights",
                    desc: "₹35,000 / night. Up to 3 sleeping rooms prepared; remaining bedrooms locked.",
                  },
                ].map((pkg) => (
                  <label
                    key={pkg.id}
                    onClick={() => selectPackage(pkg)}
                    className={`block p-3 rounded-xl border text-left cursor-pointer transition-all ${
                      selectedPackage === pkg.id
                        ? "border-[#ca8a04] bg-white shadow-sm ring-1 ring-[#ca8a04]"
                        : "border-gray-200/80 bg-white/60 hover:bg-white hover:border-[#ca8a04]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="opalPackage"
                          checked={selectedPackage === pkg.id}
                          onChange={() => selectPackage(pkg)}
                          className="accent-[#ca8a04]"
                        />
                        <span className="text-xs font-bold text-gray-900">{pkg.name}</span>
                      </div>
                      <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                        {pkg.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1 pl-5 leading-relaxed">{pkg.desc}</p>
                  </label>
                ))}
              </div>
            </div>

            {/* Horizon Suite Add-on checkbox for standard full villa */}
            {selectedPackage === "standard_full" && (
              <div className="pt-2 border-t border-gray-200/60 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-gray-800 flex items-center gap-1">
                    Add Horizon Suite (+₹25,000 / night)
                  </span>
                  <span className="text-[11px] text-gray-500">Expands capacity to 12 guests</span>
                </div>
                <input
                  type="checkbox"
                  checked={includeHorizonSuite}
                  onChange={(e) => setIncludeHorizonSuite(e.target.checked)}
                  className="w-4 h-4 accent-[#ca8a04] rounded cursor-pointer"
                />
              </div>
            )}
          </div>
        )}

        {/* Date Selection Card */}
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
            Stay Dates
          </label>
          <button
            type="button"
            onClick={handleOpenCalendar}
            className="w-full flex items-center justify-between border border-gray-200 hover:border-[#D4AF37] rounded-2xl px-4 py-3.5 bg-gray-50/70 hover:bg-gray-50 transition-all text-left group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/10 flex items-center justify-center text-[#D4AF37] group-hover:scale-105 transition-transform">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <span className="block text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                  Check-in — Check-out
                </span>
                <span className="text-sm font-bold text-gray-800">
                  {checkInDate && checkOutDate
                    ? `${parseDay(checkInDate).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })} — ${parseDay(checkOutDate).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}`
                    : "Select check-in & check-out"}
                </span>
              </div>
            </div>
            <span className="text-xs font-bold text-[#D4AF37] bg-[#D4AF37]/15 px-3 py-1.5 rounded-full">
              {totalNights > 0 ? `${totalNights} Night${totalNights > 1 ? "s" : ""}` : "Pick Dates"}
            </span>
          </button>
        </div>

        {/* Availability warning: booked dates could not be loaded, so do not
            pretend every date is free. Non-blocking, with an inline retry. */}
        {blockedDatesError && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 font-medium flex items-start gap-2" role="alert">
            <Info className="w-4 h-4 flex-shrink-0 text-amber-600 mt-0.5" />
            <span className="flex-1">
              Live availability couldn't be loaded, so some dates may already be taken.
            </span>
            <button
              type="button"
              onClick={() => onRetryBlockedDates?.()}
              className="shrink-0 underline font-semibold text-amber-900 hover:text-amber-950"
            >
              Retry
            </button>
          </div>
        )}

        {/* Guests Stepper */}
        <div className="border border-gray-200/80 rounded-2xl p-4 bg-gray-50/50 space-y-4">
          <div className="flex items-center justify-between border-b border-gray-200/60 pb-3">
            <div>
              <span className="block text-sm font-bold text-gray-800">Adults</span>
              <span className="text-xs text-gray-500">Ages 13 and above</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease adults"
                onClick={() => onGuestChange?.(Math.max(1, adults - 1), children, infants)}
                disabled={adults <= 1}
                className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 hover:border-[#D4AF37] hover:text-[#D4AF37] transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-white"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-6 text-center font-bold text-gray-900">{adults}</span>
              <button
                type="button"
                aria-label="Increase adults"
                onClick={() => onGuestChange?.(Math.min(maxGuests, adults + 1), children, infants)}
                disabled={adults + children >= maxGuests}
                className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 hover:border-[#D4AF37] hover:text-[#D4AF37] transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-white"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-gray-200/60 pb-3">
            <div>
              <span className="block text-sm font-bold text-gray-800">Children</span>
              <span className="text-xs text-gray-500">Ages 2 to 12</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease children"
                onClick={() => onGuestChange?.(adults, Math.max(0, children - 1), infants)}
                disabled={children <= 0}
                className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 hover:border-[#D4AF37] hover:text-[#D4AF37] transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-white"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-6 text-center font-bold text-gray-900">{children}</span>
              <button
                type="button"
                aria-label="Increase children"
                onClick={() => onGuestChange?.(adults, Math.max(0, Math.min(maxGuests - adults, children + 1)), infants)}
                disabled={adults + children >= maxGuests}
                className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 hover:border-[#D4AF37] hover:text-[#D4AF37] transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-white"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <span className="block text-sm font-bold text-gray-800">Infants</span>
              <span className="text-xs text-gray-500">Under 2 years</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease infants"
                onClick={() => onGuestChange?.(adults, children, Math.max(0, infants - 1))}
                disabled={infants <= 0}
                className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 hover:border-[#D4AF37] hover:text-[#D4AF37] transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-white"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-6 text-center font-bold text-gray-900">{infants}</span>
              <button
                type="button"
                aria-label="Increase infants"
                onClick={() => onGuestChange?.(adults, children, Math.min(5, infants + 1))}
                disabled={infants >= 5}
                className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 hover:border-[#D4AF37] hover:text-[#D4AF37] transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-white"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Pricing Summary */}
        {totalNights > 0 && (
          <div className="border-t border-gray-200/80 pt-4 space-y-2.5 text-sm">
            <span className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
              Price Breakdown
            </span>

            {quoteError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 font-medium">
                {quoteError}
              </div>
            )}

            {quote && quote.isAvailable === false && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 font-medium">
                These dates are no longer available for this villa. Please select different dates.
              </div>
            )}

            {quote?.requiresApproval && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 font-medium flex items-center gap-2">
                <Info className="w-4 h-4 flex-shrink-0 text-amber-600" />
                <span>Stays of 14+ nights receive a 15% discount and are subject to host approval.</span>
              </div>
            )}

            {quote?.customQuote && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800 font-medium flex items-center gap-2">
                <Info className="w-4 h-4 flex-shrink-0 text-blue-600" />
                <span>Stays of 28+ nights require a custom quotation. Please contact our concierge.</span>
              </div>
            )}

{quote ? (
              <>
            <div className="flex justify-between text-gray-600">
              <span>Accommodation ({totalNights} Night{totalNights > 1 ? "s" : ""})</span>
              {quote?.offerDiscountAmount > 0 ? (
                <span className="text-right">
                  <span className="line-through text-gray-400 mr-2">₹{((quote?.base || baseAccommodationTotal) + (quote?.discountAmount || 0) + quote.offerDiscountAmount).toLocaleString()}</span>
                  <span className="font-semibold text-green-600">₹{((quote?.base || baseAccommodationTotal) + (quote?.discountAmount || 0)).toLocaleString()}</span>
                </span>
              ) : (
                <span className="font-semibold text-gray-900">
                  ₹{((quote?.base || baseAccommodationTotal) + (quote?.discountAmount || 0)).toLocaleString()}
                </span>
              )}
            </div>

            {quote?.offerDiscountAmount > 0 && (
              <p className="text-green-600 text-xs font-medium -mt-1">Offer price applied — you pay the green price per night.</p>
            )}

            {quote?.discountAmount > 0 && (
              <div className="flex justify-between text-green-600 font-medium">
                <span>Length-of-Stay Discount ({(quote.discountRate * 100).toFixed(0)}%)</span>
                <span>-₹{quote.discountAmount.toLocaleString()}</span>
              </div>
            )}

            <div className="flex justify-between text-gray-600">
              <span>Service Fee (5%)</span>
              <span className="font-semibold text-gray-900">₹{serviceFee.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>GST (18%)</span>
              <span className="font-semibold text-gray-900">₹{taxAmount.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-base font-extrabold text-gray-900 border-t border-dashed border-gray-200 pt-3">
              <span>Total Payable</span>
              <span className="text-[#ca8a04]">₹{grandTotal.toLocaleString()}</span>
            </div>
              </>
            ) : (
              !quoteError && <p className="text-xs text-gray-500">Calculating exact price…</p>
            )}
          </div>
        )}

        {/* Proceed Button */}
        <button
          type="button"
          disabled={pricingPending || proceeding || quote?.isAvailable === false}
          onClick={() => {
            if (proceeding) return
            setProceeding(true)
            handleProceedToBooking()
          }}
          className="w-full bg-gradient-to-r from-[#D4AF37] via-[#ca8a04] to-[#BFA181] hover:brightness-105 text-white py-2.5 px-4 text-sm sm:py-4 sm:px-6 sm:text-base rounded-2xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#D4AF37]/25 transition-all transform hover:scale-[1.01] active:scale-[0.98]"
        >
          <span>{quoteError ? "Pricing unavailable" : pricingPending ? (checkInDate && checkOutDate ? "Loading price…" : "Select Dates to See Price") : quote?.isAvailable === false ? "Dates Unavailable" : "Proceed to Booking"}</span>
          <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* Concierge Support */}
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText("+91 8015924647")
              toast.info("Concierge hotline: +91 8015924647 (Copied to clipboard)")
            } catch {
              toast.info("Call our concierge: +91 8015924647")
            }
          }}
          className="w-full flex items-center justify-center gap-2 py-2 text-xs font-semibold text-[#ca8a04] hover:text-[#996515] bg-[#ca8a04]/5 hover:bg-[#ca8a04]/10 rounded-xl transition-colors"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Need more guests or special arrangements? Call Concierge</span>
        </button>
      </div>

      {/* Unified Calendar Modal */}
      <UnifiedCalendar
        isVisible={showCalendarModal}
        onClose={handleCloseCalendar}
        checkInDate={checkInDate}
        checkOutDate={checkOutDate}
        onDateSelect={(checkIn, checkOut) => {
          onDateChange?.(checkIn, checkOut)
        }}
        villa={villa}
        blockedDates={blockedDates}
        villaOffers={hasOffersProp ? villaOffersProp : undefined}
        isModal={true}
        selectedPackage={isOpal ? selectedPackage : "standard_full"}
      />
    </div>
  )
}
