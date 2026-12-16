
import { useState, useEffect, useRef, useMemo } from "react"
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

import { isWeekendDay, addMonths , parseDay } from "../../utils/date"
import { fetchVillaOffers, lowestOfferAmountForDate } from "../../utils/offersApi"
import { useServerRecovery } from "../../context/ServerStatusContext"

// Fix the price formatting function to avoid adding "+" to the price
const formatPrice = (price) => {
  const num = Number(price);
  if (!num || isNaN(num) || num <= 0) return "—";
  const formattedPrice = Math.round(num / 1000);
  return `₹${formattedPrice}k`;
};

// Fallback price mapping if backend data isn't available
const villaFallbackPrices = {
  "Amrith Palace": { weekday: 45000, weekend: 67500 },
  "Ram Water Villa": { weekday: 32000, weekend: 42000 },
  "East Coast Villa": { weekday: 15000, weekend: 25000 },
  "Lavish Villa I": { weekday: 18000, weekend: 25000 },
  "Lavish Villa II": { weekday: 18000, weekend: 25000 },
  "Lavish Villa III": { weekday: 16000, weekend: 23000 },
  "Empire Anand Villa Samudra": { weekday: 40000, weekend: 60000 },
  "Opal Villa": { weekday: 40000, weekend: 65000 },
  "Hermes Villa 4Bhk": { weekday: 20000, weekend: 35000 },
  "Ram New Water Villa 5Bhk": { weekday: 32000, weekend: 42000 },
  "Rooftop Villa 2Bhk": { weekday: 8500, weekend: 15500 }
};

export default function UnifiedCalendar({
  isVisible = true,
  onClose,
  checkInDate,
  checkOutDate,
  onDateSelect,
  villa,
  blockedDates = [],
  villaOffers: villaOffersProp,
  isModal = true,
  selectedPackage = "standard_full"
}) {
  // Always the 1st of the month. Carrying today's day-of-month into setMonth
  // arithmetic makes JavaScript roll over (31 Jan + 1 month -> 3 Mar), which
  // silently skipped a month for anyone browsing on the 29th-31st.
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [selectionMode, setSelectionMode] = useState("checkin")
  const [calendarMessage, setCalendarMessage] = useState("")
  const [tempCheckIn, setTempCheckIn] = useState(checkInDate)
  const [tempCheckOut, setTempCheckOut] = useState(checkOutDate)

  // 5-minute booking holds ("lock" entries) expire on the server. Drop them
  // from the calendar the moment their expiresAt passes — no reload needed —
  // and schedule a re-render for the next expiry so dates become selectable
  // again automatically.
  const [nowTick, setNowTick] = useState(() => Date.now())
  const activeBlockedDates = useMemo(() => {
    const now = nowTick
    return (blockedDates || []).filter((b) => {
      if (b?.type === "lock") {
        const exp = Date.parse(b.expiresAt || "")
        return Number.isNaN(exp) ? true : exp > now
      }
      return true
    })
  }, [blockedDates, nowTick])
  useEffect(() => {
    const nextExpiry = (blockedDates || [])
      .filter((b) => b?.type === "lock")
      .map((b) => Date.parse(b.expiresAt || ""))
      .filter((t) => Number.isFinite(t) && t > Date.now())
      .sort((a, b) => a - b)[0]
    if (!nextExpiry) return
    const delay = Math.max(250, nextExpiry - Date.now() + 250)
    const timer = setTimeout(() => setNowTick(Date.now()), delay)
    return () => clearTimeout(timer)
  }, [blockedDates, nowTick])

  // Sync temp dates when props change
  useEffect(() => {
    setTempCheckIn(checkInDate)
    setTempCheckOut(checkOutDate)
  }, [checkInDate, checkOutDate])

  useEffect(() => {
    if (isVisible) setCalendarMessage("")
  }, [isVisible])

  // Active offers for this villa (final per-night prices). The booking form
  // normally passes them in (already loaded once per page); only fetch when
  // rendered standalone.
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

  const isPromoPackage = ["midweek_couple_regular", "midweek_couple_horizon", "midweek_family"].includes(selectedPackage)

  const getBasePriceForDate = (date) => {
    const isWeekend = isWeekendDay(date);

    if ((villa?.name || "").trim().toLowerCase() === "opal villa") {
      switch (date.getDay()) {
        case 5: case 0: return 45000;
        case 6: return 65000;
        default: return 40000;
      }
    }

    const getFallbackPrice = () => {
      const villaName = villa?.name || "";
      if (villaName) {
        if (villaFallbackPrices[villaName]) {
          return isWeekend ? villaFallbackPrices[villaName].weekend : villaFallbackPrices[villaName].weekday;
        }
        for (const [vName, pricing] of Object.entries(villaFallbackPrices)) {
          if (villaName.toLowerCase().includes(vName.toLowerCase()) || vName.toLowerCase().includes(villaName.toLowerCase())) {
            return isWeekend ? pricing.weekend : pricing.weekday;
          }
        }
      }
      // Unknown villa: show nothing rather than a confidently wrong ₹30k/₹45k.
      return 0;
    };

    if (!villa) {
      return getFallbackPrice();
    }

    const basePrice = Number(villa.weekdayPrice) || Number(villa.price) || 0;
    const weekendPrice = Number(villa.weekendPrice) || Number(villa.weekendprice) || 0;

    if (isWeekend) {
      // A missing weekend rate means the villa has no weekend premium, not that
      // one can be invented as 1.5x the weekday rate.
      return weekendPrice > 0 ? weekendPrice : basePrice || getFallbackPrice();
    }

    return basePrice > 0 ? basePrice : getFallbackPrice();
  };

  // Lowest offer amount covering this date (final nightly price), or 0.
  // Promo packages are exempt from offers on the backend, so skip them here.
  const getOfferPriceForDate = (date) => {
    if (isPromoPackage || !villa?.name || villaOffers.length === 0) return 0
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, "0")
    const d = String(date.getDate()).padStart(2, "0")
    return lowestOfferAmountForDate(villaOffers, villa.name, `${y}-${m}-${d}`)
  }

  const getPriceForDate = (date) => {
    const base = getBasePriceForDate(date)
    const offer = getOfferPriceForDate(date)
    return offer > 0 && offer < base ? offer : base
  }

  useEffect(() => {
    if (checkInDate && !checkOutDate) {
      setSelectionMode("checkout")
    } else {
      setSelectionMode("checkin")
    }
  }, [checkInDate, checkOutDate])

  const formatDateToYYYYMMDD = (date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, "0")
    const day = String(date.getDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
  }

  // Helper function to check if a date is blocked and return the block type
  const getDateBlockInfo = (date) => {
    if (!activeBlockedDates || activeBlockedDates.length === 0) return { isBlocked: false, type: null, reason: null };

    const currentDate = new Date(date)
    currentDate.setHours(0, 0, 0, 0) // Normalize time part for comparison

    const blockInfo = activeBlockedDates.find((blockedRange) => {
      // Handle potential date format issues
      const checkIn = new Date(blockedRange.checkIn)
      checkIn.setHours(0, 0, 0, 0)
      const checkOut = new Date(blockedRange.checkOut)
      checkOut.setHours(0, 0, 0, 0)

      // Half-open range: the backend stores check_out as the day the villa is
      // vacated, so that day is free. Marking it blocked made it impossible to
      // start a new stay the morning after another one ends.
      return currentDate >= checkIn && currentDate < checkOut;
    })

    if (blockInfo) {
      return {
        isBlocked: true,
        type: blockInfo.type || 'booking', // 'booking', 'blocked' or 'lock'
        reason: blockInfo.reason || null,
        expiresAt: blockInfo.expiresAt || null,
        category: blockInfo.category || null
      }
    }

    return { isBlocked: false, type: null, reason: null }
  }

  // Helper function to check if a date is blocked (backward compatibility)
  const isDateBlocked = (date) => {
    if (getDateBlockInfo(date).isBlocked) return true;

    // Check package-specific day-of-week eligibility for Opal Villa
    if ((villa?.name || "").trim().toLowerCase() === "opal villa") {
      const day = date.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
      if (selectedPackage === "midweek_couple_regular" || selectedPackage === "midweek_couple_horizon") {
        // Mon-Thu only for stay nights (Mon=1, Tue=2, Wed=3, Thu=4). Fri/Sat/Sun cannot be check-in nights
        if (day === 5 || day === 6 || day === 0) {
          return true;
        }
      } else if (selectedPackage === "midweek_family") {
        // Sun-Thu only (Sun=0, Mon=1, Tue=2, Wed=3, Thu=4). Fri/Sat cannot be stay nights
        if (day === 5 || day === 6) {
          return true;
        }
      }
    }

    return false;
  }

  // Helper function to check if a date range overlaps with any blocked dates
  const doesRangeOverlapBlocked = (startDate, endDate) => {
    const start = new Date(startDate)
    const end = new Date(endDate)

    return activeBlockedDates.some((blockedRange) => {
      const blockedStart = new Date(blockedRange.checkIn)
      const blockedEnd = new Date(blockedRange.checkOut)

      // Half-open overlap test, matching the backend's
      // `check_in < ? AND check_out > ?`: touching ranges (one stay's check-out
      // day being another's check-in day) do not overlap.
      return start < blockedEnd && blockedStart < end
    })
  }

  const handleDateClick = (date) => {
    const dateStr = formatDateToYYYYMMDD(date)
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    // Past dates cannot be selected.
    if (date < today) return

    // Blocked (booked / admin-blocked / held) and package-restricted dates
    // are not selectable — explain why instead of failing silently.
    if (isDateBlocked(date)) {
      const info = getDateBlockInfo(date)
      if (info.isBlocked) {
        if (info.type === "lock") {
          setCalendarMessage("That date is temporarily on hold right now. Please choose different dates or try again in a few minutes.")
        } else if (info.type === "blocked") {
          setCalendarMessage(info.reason
            ? `That date is unavailable (${info.reason}). Please choose another date.`
            : "That date is unavailable. Please choose another date.")
        } else {
          setCalendarMessage("That date is already booked. Please choose another date.")
        }
      } else {
        setCalendarMessage("That date isn't available for the selected package. Please choose another date.")
      }
      return
    }
    setCalendarMessage("")

    if (selectionMode === "checkin") {
      setTempCheckIn(dateStr)
      setTempCheckOut("")
      setSelectionMode("checkout")
    } else {
      if (tempCheckIn && dateStr === tempCheckIn) {
        setCalendarMessage("Please choose a check-out date after your check-in date.")
        return
      }
      if (tempCheckIn && dateStr < tempCheckIn) {
        setTempCheckOut(tempCheckIn)
        setTempCheckIn(dateStr)
      } else {
        setTempCheckOut(dateStr)
      }

      // Check if the selected range overlaps with any blocked dates
      const finalCheckIn = dateStr <= tempCheckIn ? dateStr : tempCheckIn
      const finalCheckOut = dateStr <= tempCheckIn ? tempCheckIn : dateStr

      if ((villa?.name || "").trim().toLowerCase() === "opal villa") {
        const nights = (new Date(`${finalCheckOut}T00:00:00`) - new Date(`${finalCheckIn}T00:00:00`)) / 86400000
        const minNights = selectedPackage === "midweek_family" ? 3 : 2
        if (nights < minNights) {
          setCalendarMessage(`This package requires a minimum stay of ${minNights} nights.`)
          return
        }

        // Verify that every night in the range is valid for the package
        const checkStart = new Date(`${finalCheckIn}T00:00:00`)
        const checkEnd = new Date(`${finalCheckOut}T00:00:00`)
        for (let d = new Date(checkStart); d < checkEnd; d.setDate(d.getDate() + 1)) {
          const day = d.getDay()
          if (selectedPackage === "midweek_couple_regular" || selectedPackage === "midweek_couple_horizon") {
            if (day === 5 || day === 6 || day === 0) {
              setCalendarMessage("Midweek Couple's Retreat stays run Monday to Thursday nights only — Friday to Sunday nights aren't included.")
              return
            }
          } else if (selectedPackage === "midweek_family") {
            if (day === 5 || day === 6) {
              setCalendarMessage("Midweek Family Stay runs Sunday to Thursday nights — Friday and Saturday nights aren't included.")
              return
            }
          }
        }
      }

      if (doesRangeOverlapBlocked(finalCheckIn, finalCheckOut)) {
        const selStart = new Date(finalCheckIn)
        const selEnd = new Date(finalCheckOut)
        const overlapsLock = activeBlockedDates.some((b) => {
          if (b.type !== "lock") return false
          return selStart < new Date(b.checkOut) && new Date(b.checkIn) < selEnd
        })
        setCalendarMessage(overlapsLock
          ? "Those dates are temporarily on hold right now. Please choose different dates or try again in a few minutes."
          : "Those dates include days that are already booked. Please choose another range.")
        // Reset selection if range overlaps with blocked dates
        setTempCheckIn("")
        setTempCheckOut("")
        setSelectionMode("checkin")
        return
      }

      setTimeout(() => {
        if (typeof onDateSelect === "function") {
          onDateSelect(finalCheckIn, finalCheckOut)
        }
        if (typeof onClose === "function") {
          onClose()
        }
      }, 300)
    }
  }

  const navigateMonth = (direction) => {
    setCurrentMonth(addMonths(currentMonth.getFullYear(), currentMonth.getMonth(), direction === "next" ? 1 : -1))
  }

  const renderCalendar = (monthOffset = 0) => {
    const displayMonth = addMonths(currentMonth.getFullYear(), currentMonth.getMonth(), monthOffset)

    const year = displayMonth.getFullYear()
    const month = displayMonth.getMonth()
    const firstDay = new Date(year, month, 1)
    const startDate = new Date(firstDay)
    startDate.setDate(startDate.getDate() - firstDay.getDay())

    const days = []
    for (let i = 0; i < 42; i++) {
      const currentDate = new Date(startDate)
      currentDate.setDate(startDate.getDate() + i)
      days.push(currentDate)
    }

    return (
      <div className="flex-1">
        <div className="text-center mb-3">
          <h3 className="text-lg font-semibold text-gray-900">
            {displayMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
          </h3>
        </div>

        <div className="grid grid-cols-7 gap-1 mb-2">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <div key={day} className="text-center text-sm font-medium text-gray-500 py-2">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {days.map((date, index) => {
            const today = new Date()
            today.setHours(0, 0, 0, 0)
            const isCurrentMonth = date.getMonth() === month
            const isToday = date.toDateString() === today.toDateString()
            const isPast = date < today && !isToday
            const blockInfo = getDateBlockInfo(date)
            const isBlocked = blockInfo.isBlocked
            const blockType = blockInfo.type
            const dateStr = formatDateToYYYYMMDD(date)
            const isCheckIn = tempCheckIn === dateStr
            const isCheckOut = tempCheckOut === dateStr
            const isInRange = tempCheckIn && tempCheckOut && dateStr >= tempCheckIn && dateStr <= tempCheckOut

            let price = 0
            const offerPrice = getOfferPriceForDate(date)
            const basePrice = getBasePriceForDate(date)
            const hasOfferPrice = offerPrice > 0 && offerPrice < basePrice
            try {
              price = getPriceForDate(date)
            } catch {
              price = 0 // Show 0 if there's an error - makes it obvious there's an issue
            }

            // Check package-specific eligibility for Opal Villa
            const isOpal = (villa?.name || "").trim().toLowerCase() === "opal villa"
            const dayOfWeek = date.getDay()
            let isPackageRestricted = false
            if (isOpal) {
              if (selectedPackage === "midweek_couple_regular" || selectedPackage === "midweek_couple_horizon") {
                // Mon-Thu only: Fri(5), Sat(6), Sun(0) restricted
                if (dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0) {
                  isPackageRestricted = true
                }
              } else if (selectedPackage === "midweek_family") {
                // Sun-Thu only: Fri(5), Sat(6) restricted
                if (dayOfWeek === 5 || dayOfWeek === 6) {
                  isPackageRestricted = true
                }
              }
            }

            // Different styling for different block types
            const getBlockedStyle = () => {
              if (blockType === 'booking') {
                return "bg-red-100 text-red-600 cursor-not-allowed border-red-200";
              } else if (blockType === 'blocked') {
                return "bg-orange-100 text-orange-600 cursor-not-allowed border-orange-200";
              } else if (blockType === 'lock') {
                return "bg-amber-100 text-amber-700 cursor-not-allowed border-amber-300";
              }
              return "bg-gray-200 text-gray-500 cursor-not-allowed border-gray-300";
            };

            return (
              <div
                key={index}
                className={`
                  relative flex flex-col items-center justify-center rounded-lg 
                  min-h-[45px] transition-all duration-200 select-none border
                  ${!isCurrentMonth ? "opacity-30" : ""}
                  ${isPast
                    ? "bg-gray-100 text-gray-400 cursor-not-allowed border-transparent opacity-60"
                    : isBlocked
                      ? `${getBlockedStyle()} cursor-not-allowed`
                      : isPackageRestricted
                        ? "bg-gray-100/80 text-gray-400 cursor-not-allowed border-gray-200/50 opacity-40 hover:opacity-40"
                        : isCheckIn
                          ? "bg-gradient-to-r from-[#D4AF37] to-[#BFA181] text-white font-bold border-[#D4AF37] scale-105 cursor-pointer shadow-sm"
                          : isCheckOut
                            ? "bg-gradient-to-r from-[#BFA181] to-[#D4AF37] text-white font-bold border-[#BFA181] scale-105 cursor-pointer shadow-sm"
                            : isInRange
                              ? "bg-gradient-to-r from-[#D4AF37]/20 to-[#BFA181]/20 text-[#D4AF37] border-[#D4AF37]/30 cursor-pointer"
                              : isToday
                                ? "bg-gray-50 text-gray-900 font-semibold border-gray-300 cursor-pointer"
                                : "hover:bg-gray-50 hover:border-gray-300 border-transparent hover:scale-105 cursor-pointer"
                  }
                `}
                onClick={() => handleDateClick(date)}
                tabIndex={isPast || isBlocked || isPackageRestricted ? -1 : 0}
                role="button"
                aria-disabled={isPast || isBlocked || isPackageRestricted}
                aria-label={`${date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}${isPast ? " (past date)" : isBlocked ? (blockType === "booking" ? " (already booked)" : blockType === "lock" ? " (temporarily on hold)" : " (blocked)") : isPackageRestricted ? " (not available for this package)" : isCheckIn ? " (check-in selected)" : isCheckOut ? " (check-out selected)" : ""}`}
                onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !isPast && !isBlocked && !isPackageRestricted) { e.preventDefault(); handleDateClick(date) } }}
                title={
                  isPackageRestricted
                    ? (selectedPackage === "midweek_family" 
                        ? "Not available for Midweek Family Stay (Sun-Thu nights only)" 
                        : "Not available for Midweek Couple's Retreat (Mon-Thu nights only)")
                    : !isPast && isBlocked
                      ? (blockType === 'booking' ? "Already booked" : blockType === 'lock' ? "Temporarily on hold — reserved for a few minutes" : `Blocked: ${blockInfo.reason || 'Not available'}`)
                      : hasOfferPrice
                        ? `Offer price ₹${offerPrice.toLocaleString("en-IN")}/night (was ₹${basePrice.toLocaleString("en-IN")})`
                        : undefined
                }
              >
                <div className={`text-sm font-medium ${isPackageRestricted ? "line-through text-gray-400" : ""}`}>
                  {date.getDate()}
                </div>
                {isCurrentMonth && !isPast && !isBlocked && (
                  <div className={`text-xs mt-1 ${isCheckIn || isCheckOut ? "text-white" : isPackageRestricted ? "text-gray-400/70" : "text-gray-600"}`}>
                    {hasOfferPrice && (
                      <span className={`block text-[8px] leading-none line-through ${isCheckIn || isCheckOut ? "text-white/70" : "text-gray-400"}`}>
                        {formatPrice(basePrice)}
                      </span>
                    )}
                    <span className={`${hasOfferPrice && !isCheckIn && !isCheckOut ? "text-green-600 font-bold" : !isPackageRestricted && (date.getDay() === 0 || date.getDay() === 6) && !isCheckIn && !isCheckOut ? "text-yellow-700 font-medium" : ""}`}>
                      {formatPrice(price)}
                    </span>
                    {!isPackageRestricted && (date.getDay() === 0 || date.getDay() === 6) && (
                      <span className={`text-[8px] ml-0.5 ${isCheckIn || isCheckOut ? "text-white/80" : "text-yellow-600"} font-semibold`}>
                        ★
                      </span>
                    )}
                  </div>
                )}
                {isBlocked && isCurrentMonth && !isPast && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    {blockType === 'booking' ? (
                      // Red X for bookings
                      <>
                        <div className="w-6 h-0.5 bg-red-500 rotate-45 z-10"></div>
                        <div className="w-6 h-0.5 bg-red-500 -rotate-45 absolute z-10"></div>
                      </>
                    ) : blockType === 'lock' ? (
                      // Amber "HOLD" marker for temporary 5-minute booking holds
                      <span className="text-[9px] font-bold tracking-wide text-amber-700 z-10">HOLD</span>
                    ) : (
                      // Orange prohibition sign for admin blocks
                      <>
                        <div className="w-6 h-6 rounded-full border-2 border-orange-500 z-10"></div>
                        <div className="w-4 h-0.5 bg-orange-500 absolute z-10"></div>
                      </>
                    )}
                  </div>
                )}
                {isToday && !isCheckIn && !isCheckOut && !isBlocked && (
                  <div className="absolute -bottom-1 w-2 h-2 rounded-full bg-[#D4AF37]" />
                )}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // Prevent background scrolling when modal is open
  useEffect(() => {
    if (isModal && isVisible && typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
  }, [isModal, isVisible]);

  // Handle escape key to close modal
  useEffect(() => {
    if (!isModal || !isVisible) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModal, isVisible, onClose]);

  // Update check-in/check-out mode
  useEffect(() => {
    if (checkInDate && !checkOutDate) {
      setSelectionMode("checkout");
    } else {
      setSelectionMode("checkin");
    }
  }, [checkInDate, checkOutDate]);

  // Early return if modal and not visible
  if (isModal && !isVisible) return null;

  const nowMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const monthsAhead = (currentMonth.getFullYear() - nowMonth.getFullYear()) * 12 + (currentMonth.getMonth() - nowMonth.getMonth())
  const prevDisabled = monthsAhead <= 0
  const nextDisabled = monthsAhead >= 24

  const isOpalVilla = (villa?.name || "").trim().toLowerCase() === "opal villa"
  const isMidweekPackage = isOpalVilla && (selectedPackage.startsWith("midweek_"))

  const calendarContent = (
    <div className={`bg-white rounded-2xl ${isModal ? 'border border-gray-200 max-w-4xl w-[95%] sm:w-full max-h-[90vh] overflow-hidden relative z-[10000]' : 'w-full'}`}>
      {isModal && (
        <div className="flex items-center justify-between p-4 border-b border-gray-200 bg-gradient-to-r from-[#D4AF37] to-[#BFA181]">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              Select your dates
              {isMidweekPackage && (
                <span className="text-xs bg-white/20 text-white font-medium px-2 py-0.5 rounded-full border border-white/30">
                  {selectedPackage === "midweek_family" ? "Sun - Thu Only" : "Mon - Thu Only"}
                </span>
              )}
            </h2>
            <p className="text-white/90 mt-1 text-sm">
              {selectionMode === "checkin"
                ? (isMidweekPackage 
                    ? `Choose check-in date (${selectedPackage === "midweek_family" ? "Sun to Wed" : "Mon to Wed"})`
                    : "Choose your check-in date")
                : tempCheckIn
                  ? `Check-in: ${parseDay(tempCheckIn).toLocaleDateString("en-US", { month: "short", day: "numeric" })} • Now select check-out`
                  : "Choose your check-out date"}
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onClose) onClose();
            }}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close calendar"
          >
            <X className="h-4 w-4 text-white" />
          </button>
        </div>
      )}

      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => navigateMonth("prev")}
          disabled={prevDisabled}
          className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gradient-to-r hover:from-[#D4AF37] hover:to-[#BFA181] hover:text-white flex items-center justify-center transition-all hover:scale-110 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 flex-wrap justify-center">
          <div className="flex items-center gap-1 text-xs mr-1">
            <div className="w-3 h-3 bg-gradient-to-r from-[#D4AF37] to-[#BFA181] rounded" />
            <span>Check-in</span>
          </div>
          <div className="flex items-center gap-1 text-xs mr-1">
            <div className="w-3 h-3 bg-gradient-to-r from-[#BFA181] to-[#D4AF37] rounded" />
            <span>Check-out</span>
          </div>
          <div className="flex items-center gap-1 text-xs mr-1">
            <div className="w-3 h-3 bg-gradient-to-r from-[#D4AF37]/20 to-[#BFA181]/20 border-2 border-[#D4AF37]/30 rounded" />
            <span>Range</span>
          </div>
          {isMidweekPackage && (
            <div className="flex items-center gap-1 text-xs mr-1">
              <div className="w-3 h-3 bg-gray-200 border border-gray-300 rounded opacity-60" />
              <span className="text-gray-500">Not Applicable</span>
            </div>
          )}
          <div className="flex items-center gap-1 text-xs mr-1">
            <div className="w-3 h-3 bg-red-100 border border-red-200 rounded relative">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-2 h-0.5 bg-red-500 rotate-45"></div>
                <div className="w-2 h-0.5 bg-red-500 -rotate-45 absolute"></div>
              </div>
            </div>
            <span>Booked</span>
          </div>
          <div className="flex items-center gap-1 text-xs mr-1">
            <div className="w-3 h-3 bg-orange-100 border border-orange-200 rounded relative">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-2 h-2 rounded-full border border-orange-500"></div>
                <div className="w-1.5 h-0.5 bg-orange-500 absolute"></div>
              </div>
            </div>
            <span>Blocked</span>
          </div>
          <div className="flex items-center gap-1 text-xs mr-1">
            <div className="w-3 h-3 bg-amber-100 border border-amber-300 rounded" />
            <span>On hold</span>
          </div>
          <div className="flex items-center gap-1 text-xs">
            <span className="text-yellow-700 font-medium text-xs">₹</span>
            <span className="text-[8px] text-yellow-600 font-semibold">★</span>
            <span>Weekend</span>
          </div>
        </div>

        <button
          type="button"
          aria-label="Next month"
          onClick={() => navigateMonth("next")}
          disabled={nextDisabled}
          className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gradient-to-r hover:from-[#D4AF37] hover:to-[#BFA181] hover:text-white flex items-center justify-center transition-all hover:scale-110 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className={`px-2 py-3 overflow-y-auto ${isModal ? 'max-h-[45vh] sm:max-h-[50vh]' : ''}`}>
        <div className="flex gap-4 md:gap-6 flex-col md:flex-row justify-center">
          <div className="w-full md:max-w-[260px]">{renderCalendar(0)}</div>
          <div className="hidden lg:block w-full md:max-w-[260px]">{renderCalendar(1)}</div>
        </div>
      </div>

      <div className="p-2 pt-1 border-t border-gray-200 bg-gray-50">
        <div className="flex flex-col items-center">
          {calendarMessage && (
            <p className="text-xs sm:text-sm text-red-600 font-medium mb-2 text-center" role="alert">{calendarMessage}</p>
          )}

          {/* Selection display */}
          <div className="text-sm text-gray-700 w-full text-center mb-1">
            {tempCheckIn && tempCheckOut && (
              <div className="flex items-center justify-center gap-1">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-[#D4AF37]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span className="font-medium">
                  {parseDay(tempCheckIn).toLocaleDateString("en-US", { month: "short", day: "numeric" })} -{" "}
                  {parseDay(tempCheckOut).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
              </div>
            )}
          </div>

          {/* Villa pricing info */}
          {villa && (
            <div className="bg-gray-50 px-3 py-1 rounded-lg flex flex-wrap items-center justify-center w-full max-w-[250px] mb-3 border border-gray-200">
              <div className="flex items-center w-full justify-center gap-3">
                <div className="flex items-center">
                  <span className="text-xs text-gray-500 mr-1">Weekday:</span>
                  <span className="text-sm font-medium text-gray-700">{formatPrice(villa.price || getPriceForDate(new Date(new Date().setDate(new Date().getDate() + 1))) || 0)}</span>
                </div>
                <div className="flex items-center">
                  <span className="text-xs text-gray-500 mr-1">Weekend:</span>
                  <span className="text-sm font-medium text-yellow-700">
                    {formatPrice(villa.weekendprice || villa.weekendPrice || getPriceForDate(new Date(new Date().setDate(new Date().getDate() + (7 - new Date().getDay())))))}
                    <span className="text-[8px] ml-0.5 text-yellow-600">★</span>
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* BUTTONS SECTION */}
          <div className="flex gap-3 w-full justify-center mt-2 sticky bottom-0 z-10 py-2 bg-gray-50">
            <button
              type="button"
              onClick={() => {
                setTempCheckIn("")
                setTempCheckOut("")
                setSelectionMode("checkin")
                if (onDateSelect) {
                  onDateSelect("", "")
                }
              }}
              className="w-[30%] max-w-[120px] py-2 text-gray-700 hover:text-gray-900 font-medium text-base border border-gray-300 rounded-lg hover:border-[#D4AF37] bg-white hover:bg-gray-50 transition-all duration-200 cursor-pointer"
            >
              <span className="flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Clear
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (tempCheckIn && tempCheckOut && onDateSelect) {
                  onDateSelect(tempCheckIn, tempCheckOut)
                }
                if (onClose) {
                  onClose()
                }
              }}
              className="w-[30%] max-w-[120px] py-2 bg-gradient-to-r from-[#D4AF37] to-[#BFA181] text-white rounded-lg hover:from-[#BFA181] hover:to-[#D4AF37] font-medium text-base transition-all duration-200 cursor-pointer"
            >
              <span className="flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Done
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (!isModal) {
    return calendarContent;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Select your dates"
      className="fixed inset-0 bg-black/60 flex items-center justify-center z-[9999]"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9999
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
    >
      {calendarContent}
    </div>
  );
}
