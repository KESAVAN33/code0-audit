import React, { useState, useEffect, useRef, useMemo, useCallback } from "react"
import { API_BASE_URL } from "../../config/api"
import { useAuth } from "../../context/AuthContext"
import { useToast } from "../../context/ToastContext"
import { getVillaImage } from "../../utils/villaImages"
import { friendlyErrorMessage } from "../../utils/apiClient"
import { formatTime12h } from "../../utils/time"
import { useServerRecovery } from "../../context/ServerStatusContext"
import {
  CalendarDaysIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  ArrowDownTrayIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  FunnelIcon,
} from "@heroicons/react/24/outline"

const IST_TIME_ZONE = "Asia/Kolkata"
const PAGE_SIZES = [25, 50, 100]
const ALLOWED_BOOKING_STATUSES = ["pending", "confirmed", "completed", "cancelled"]
const PAYMENT_STATUS_OPTIONS = [
  { value: "all", label: "All Payment Statuses" },
  { value: "pending", label: "Payment Pending" },
  { value: "paid", label: "Paid" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
  { value: "refund_due", label: "Refund Due" },
  { value: "refund_processing", label: "Refund Processing" },
]

const BOOKING_STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  expired: "Expired",
}

const PAYMENT_STATUS_LABELS = {
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
  refund_due: "Refund due",
  refund_processing: "Refund processing",
}

const safeId = (booking) => {
  const id = booking?.id ?? booking?._id
  return id == null ? "" : String(id)
}

const parseUserDetails = (booking) => {
  let details = booking?.userDetails
  if (typeof details === "string") {
    try { details = JSON.parse(details) } catch { details = null }
  }
  if (!details || typeof details !== "object" || Array.isArray(details)) return {}
  return details
}

// The address supplied for this booking lives in userDetails.address.
const bookingAddressText = (booking) => {
  const details = parseUserDetails(booking)
  let address = details.address
  if (typeof address === "string") {
    try { address = JSON.parse(address) } catch { address = { street: address } }
  }
  if (!address || typeof address !== "object") return "Not provided"
  const parts = [address.street, address.city, address.state, address.country, address.zipCode].filter(Boolean)
  return parts.length ? parts.join(", ") : "Not provided"
}

// Manual-booking extras recorded inside userDetails (payment reference,
// admin notes) — shown only when present.
const bookingDetailField = (booking, key) => {
  const details = parseUserDetails(booking)
  const v = details?.[key]
  return typeof v === "string" ? v.trim() : ""
}

// There is no explicit source column in the bookings table; manual entries are
// identifiable by admin-recorded details (payment reference/notes) or the
// manual-booking form's "Pay at Hotel" default.
const isManualBooking = (booking) => {
  const method = String(booking?.paymentMethod || "").trim().toLowerCase()
  if (method === "pay at hotel") return true
  return Boolean(bookingDetailField(booking, "paymentId") || bookingDetailField(booking, "notes"))
}

const bookingNights = (booking) => {
  const stored = Number(booking?.totalDays)
  if (Number.isFinite(stored) && stored > 0) return stored
  const ci = Date.parse(booking?.checkIn)
  const co = Date.parse(booking?.checkOut)
  if (!Number.isFinite(ci) || !Number.isFinite(co) || co <= ci) return 0
  return Math.round((co - ci) / (1000 * 60 * 60 * 24))
}

const isPaidBooking = (booking) => Boolean(booking?.isPaid || booking?.paymentStatus === "paid")

const formatDate = (date) => {
  if (!date) return "—"
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: IST_TIME_ZONE,
  })
}

// All displayed date-times are 12-hour AM/PM in IST.
const formatDateTime = (date) => {
  if (!date) return "—"
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return "—"
  const time = d
    .toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: IST_TIME_ZONE,
    })
    .toUpperCase()
  return `${formatDate(date)} · ${time}`
}

const formatMoney = (value) => `₹${(Number(value) || 0).toLocaleString("en-IN")}`

const httpErrorMessage = (response, data) => {
  if (response?.status === 401) return "Your session has expired. Please sign in again."
  if (response?.status === 403) return "You don't have permission to view bookings."
  const msg = typeof data?.error === "string" ? data.error : (typeof data?.message === "string" ? data.message : "")
  const safe = msg && msg.length < 200 && !/<!doctype|<html/i.test(msg)
  if (response?.status >= 500) return "The server couldn't load bookings right now. Please try again."
  return safe ? msg : `Request failed (${response?.status || "unknown"})`
}

const BookingManagement = () => {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState("all")
  const [paymentFilter, setPaymentFilter] = useState("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [searchTerm, setSearchTerm] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [showDetails, setShowDetails] = useState(null)
  const [sortField, setSortField] = useState("createdAt")
  const [sortDirection, setSortDirection] = useState("desc")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [pagination, setPagination] = useState({ page: 1, pageSize: 50, total: 0, hasMore: false })
  const [loadError, setLoadError] = useState("")
  const [actionBookingId, setActionBookingId] = useState(null)
  const [exporting, setExporting] = useState(false)
  const [copiedId, setCopiedId] = useState(null)
  const fetchSeqRef = useRef(0)
  const abortRef = useRef(null)
  const activeFetchRef = useRef(null)
  const actionRef = useRef(null)
  const exportingRef = useRef(false)
  const refreshingRef = useRef(false)
  const openerRef = useRef(null)
  const modalRef = useRef(null)
  const closeBtnRef = useRef(null)
  const copyTimerRef = useRef(null)
  const { authToken } = useAuth()
  const { addToast } = useToast()

  const dateError = Boolean(dateFrom && dateTo && dateFrom > dateTo)
  const localFilterMode = paymentFilter !== "all" || Boolean(dateFrom) || Boolean(dateTo)

  const buildParams = useCallback((pageNum, size, includePaging = true) => {
    const params = new URLSearchParams({ sort: sortField, dir: sortDirection })
    if (includePaging) {
      params.set("page", String(pageNum))
      params.set("pageSize", String(size))
    } else {
      params.set("pageSize", String(size))
    }
    if (filter !== "all") params.set("status", filter)
    if (debouncedSearch) params.set("search", debouncedSearch)
    return params
  }, [filter, debouncedSearch, sortField, sortDirection])

  const fetchAllRows = useCallback(async (signal) => {
    const all = []
    let p = 1
    let hasMore = true
    while (hasMore && p <= 50) {
      const params = buildParams(p, 100)
      const response = await fetch(`${API_BASE_URL}/api/admin/bookings?${params}`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
        signal,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const err = new Error(httpErrorMessage(response, data))
        err.status = response.status
        throw err
      }
      const rows = Array.isArray(data) ? data : (data.bookings || data.data || [])
      all.push(...rows)
      const meta = data.pagination
      hasMore = meta ? Boolean(meta.hasMore) : false
      if (!rows.length) hasMore = false
      p += 1
    }
    return all
  }, [authToken, buildParams])

  const fetchBookings = useCallback(async () => {
    const seq = ++fetchSeqRef.current
    let activeRequest = null

    setUpdating(true)
    try {
      if (localFilterMode) {
        if (abortRef.current) abortRef.current.abort()
        const controller = new AbortController()
        abortRef.current = controller
        activeFetchRef.current = null
        const all = await fetchAllRows(controller.signal)
        if (seq !== fetchSeqRef.current) return
        const filtered = all.filter((b) => {
          if (paymentFilter !== "all" && (b.paymentStatus || "pending") !== paymentFilter) return false
          const checkInDate = String(b.checkIn || "").slice(0, 10)
          if (dateFrom && (!checkInDate || checkInDate < dateFrom)) return false
          if (dateTo && (!checkInDate || checkInDate > dateTo)) return false
          return true
        })
        const total = filtered.length
        const totalPages = Math.max(1, Math.ceil(total / pageSize))
        if (page > totalPages) {
          setPage(totalPages)
          return
        }
        const start = (page - 1) * pageSize
        const pageRows = filtered.slice(start, start + pageSize)
        setBookings(pageRows)
        setPagination({
          page,
          pageSize,
          total,
          hasMore: page * pageSize < total,
        })
        setLoadError("")
      } else {
        const params = buildParams(page, pageSize)
        const url = `${API_BASE_URL}/api/admin/bookings?${params}`
        // Reuse an identical in-flight request (React StrictMode double-runs
        // mount effects in dev) instead of firing duplicate GETs.
        let request = activeFetchRef.current
        if (!request || request.url !== url) {
          if (abortRef.current) abortRef.current.abort()
          const controller = new AbortController()
          abortRef.current = controller
          const promise = (async () => {
            const response = await fetch(url, {
              headers: {
                Authorization: `Bearer ${authToken}`,
                "Content-Type": "application/json",
              },
              signal: controller.signal,
            })
            const data = await response.json().catch(() => ({}))
            return { response, data }
          })()
          request = { url, controller, promise }
          activeFetchRef.current = request
        }
        activeRequest = request
        const { response, data } = await request.promise
        if (seq !== fetchSeqRef.current) return
        if (!response.ok) {
          const err = new Error(httpErrorMessage(response, data))
          err.status = response.status
          throw err
        }
        const bookingList = Array.isArray(data) ? data : (data.bookings || data.data || [])
        const meta = data.pagination || { page, pageSize, total: bookingList.length, hasMore: false }
        const total = Number(meta.total) || 0
        const totalPages = Math.max(1, Math.ceil(total / pageSize))
        if (!bookingList.length && total > 0 && page > totalPages) {
          setPage(totalPages)
          return
        }
        setBookings(bookingList)
        setPagination({
          page: Number(meta.page) || page,
          pageSize: Number(meta.pageSize) || pageSize,
          total,
          hasMore: meta.hasMore !== undefined ? Boolean(meta.hasMore) : page * pageSize < total,
        })
        setLoadError("")
      }
    } catch (error) {
      if (seq !== fetchSeqRef.current) return
      if (error?.name === "AbortError") return
      setLoadError(friendlyErrorMessage(error, "Bookings couldn't be loaded. Please try again."))
    } finally {
      if (activeRequest && activeFetchRef.current === activeRequest) {
        activeFetchRef.current = null
      }
      if (seq === fetchSeqRef.current) {
        setLoading(false)
        setUpdating(false)
        if (refreshingRef.current) {
          refreshingRef.current = false
          setRefreshing(false)
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localFilterMode, fetchAllRows, buildParams, authToken, paymentFilter, dateFrom, dateTo, page, pageSize])

  useEffect(() => {
    if (dateError) {
      fetchSeqRef.current += 1
      activeFetchRef.current = null
      if (abortRef.current) abortRef.current.abort()
      setLoading(false)
      setUpdating(false)
      if (refreshingRef.current) {
        refreshingRef.current = false
        setRefreshing(false)
      }
      return undefined
    }
    fetchBookings()
    return undefined
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, filter, paymentFilter, dateFrom, dateTo, debouncedSearch, sortField, sortDirection, dateError])

  useEffect(() => () => {
    fetchSeqRef.current += 1
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
  }, [])

  // Server recovered from an outage: reload the current list automatically.
  useServerRecovery(() => {
    if (!dateError) fetchBookings()
  })

  // Debounce search typing (300ms); a new query always restarts at page 1.
  useEffect(() => {
    const next = searchTerm.trim()
    if (next === debouncedSearch) return undefined
    const t = setTimeout(() => {
      setDebouncedSearch(next)
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [searchTerm, debouncedSearch])

  useEffect(() => {
    const interval = setInterval(() => {
      setBookings(currentBookings =>
        currentBookings.map(booking => {
          if (isBookingExpired(booking)) {
            if (booking.status !== "expired") {
              return { ...booking, status: "expired" }
            }
          }
          return booking
        })
      )
    }, 60000)

    return () => clearInterval(interval)
  }, [])

  // Details modal: Escape to close, focus trap, restore focus to opener.
  useEffect(() => {
    if (!showDetails) return undefined
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault()
        setShowDetails(null)
        return
      }
      if (e.key !== "Tab" || !modalRef.current) return
      const focusable = modalRef.current.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    const timer = setTimeout(() => {
      if (closeBtnRef.current) closeBtnRef.current.focus()
    }, 0)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      clearTimeout(timer)
      if (openerRef.current && typeof openerRef.current.focus === "function") {
        openerRef.current.focus()
      }
    }
  }, [showDetails])

  const closeDetails = () => {
    setShowDetails(null)
    setCopiedId(null)
  }

  const isBookingExpired = (booking) => {
    if (booking.status === "pending") {
      const now = new Date()
      if (booking.expiresAt) return new Date(booking.expiresAt) < now
      return new Date(booking.checkIn) < now
    }
    return false
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case "confirmed":
        return <CheckCircleIcon className="h-5 w-5 text-green-500" aria-hidden="true" />
      case "cancelled":
        return <XCircleIcon className="h-5 w-5 text-red-500" aria-hidden="true" />
      case "completed":
        return <CheckCircleIcon className="h-5 w-5 text-blue-500" aria-hidden="true" />
      case "pending":
        return <ClockIcon className="h-5 w-5 text-yellow-500" aria-hidden="true" />
      case "expired":
        return <XCircleIcon className="h-5 w-5 text-gray-500" aria-hidden="true" />
      default:
        return <ClockIcon className="h-5 w-5 text-gray-500" aria-hidden="true" />
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case "confirmed":
        return "bg-green-100 text-green-800"
      case "cancelled":
        return "bg-red-100 text-red-800"
      case "completed":
        return "bg-blue-100 text-blue-800"
      case "pending":
        return "bg-yellow-100 text-yellow-800"
      case "expired":
        return "bg-gray-100 text-gray-800"
      default:
        return "bg-gray-100 text-gray-800"
    }
  }

  const getPaymentColor = (status) => {
    switch (status) {
      case "paid":
        return "bg-green-100 text-green-800"
      case "failed":
        return "bg-red-100 text-red-800"
      case "refunded":
      case "refund_due":
      case "refund_processing":
        return "bg-purple-100 text-purple-800"
      case "pending":
        return "bg-yellow-100 text-yellow-800"
      default:
        return "bg-gray-100 text-gray-800"
    }
  }

  const updateBookingStatus = async (bookingId, newStatus) => {
    if (actionRef.current) return false
    if (!bookingId) {
      addToast("Booking reference is missing. Refresh and try again.", "error")
      return false
    }
    if (!ALLOWED_BOOKING_STATUSES.includes(newStatus)) {
      addToast("That booking status isn't supported.", "error")
      return false
    }
    if (newStatus === "cancelled" && !window.confirm("Are you sure you want to cancel this booking? This action cannot be undone.")) {
      return false
    }
    if (newStatus === "completed" && !window.confirm("Mark this booking as completed? This records the stay as done and counts toward revenue.")) {
      return false
    }

    actionRef.current = bookingId
    setActionBookingId(bookingId)
    try {
      const endpoint = newStatus === "cancelled"
        ? `${API_BASE_URL}/api/bookings/${bookingId}/cancel`
        : `${API_BASE_URL}/api/admin/bookings/${bookingId}`
      const method = newStatus === "cancelled" ? "POST" : "PUT"
      const body = newStatus === "cancelled"
        ? JSON.stringify({ reason: "Cancelled by administrator" })
        : JSON.stringify({ status: newStatus })

      const response = await fetch(endpoint, {
        method,
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
        body,
      })
      const data = await response.json().catch(() => ({}))

      if (response.ok && data?.success !== false) {
        addToast(`Booking ${newStatus === "cancelled" ? "cancelled" : "status updated"} successfully`, "success")
        await fetchBookings()
        return true
      }
      if (response.status === 409) {
        throw new Error("This booking was changed by another request. Refresh and try again.")
      }
      if (response.status === 401) {
        throw new Error("Your session has expired. Please sign in again.")
      }
      if (response.status === 403) {
        throw new Error("You don't have permission to update bookings.")
      }
      if (response.status === 404) {
        throw new Error("This booking no longer exists.")
      }
      if (response.status >= 500) {
        throw new Error("The server couldn't update this booking right now. Please try again.")
      }
      const msg = typeof data?.error === "string" ? data.error : (typeof data?.message === "string" ? data.message : "")
      throw new Error(msg || "Failed to update booking status")
    } catch (error) {
      addToast(friendlyErrorMessage(error, "Error updating booking status"), "error")
      return false
    } finally {
      actionRef.current = null
      setActionBookingId(null)
    }
  }

  const handleCopyId = async (id) => {
    if (!id) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(id)
      } else {
        const ta = document.createElement("textarea")
        ta.value = id
        ta.style.position = "fixed"
        ta.style.opacity = "0"
        document.body.appendChild(ta)
        ta.select()
        const ok = document.execCommand("copy")
        document.body.removeChild(ta)
        if (!ok) throw new Error("copy failed")
      }
      setCopiedId(id)
      addToast("Booking ID copied", "success")
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 2000)
    } catch {
      addToast("Couldn't copy the booking ID. Please copy it manually.", "error")
    }
  }

  const exportToCSV = async () => {
    if (exportingRef.current) return
    if (dateError) {
      addToast("Fix the date range before exporting.", "error")
      return
    }
    exportingRef.current = true
    setExporting(true)
    try {
      let allRows = localFilterMode
        ? await fetchAllRows()
        : await (async () => {
            const rows = []
            let p = 1
            let hasMore = true
            while (hasMore && p <= 50) {
              const params = buildParams(p, 100)
              const response = await fetch(`${API_BASE_URL}/api/admin/bookings?${params}`, {
                headers: {
                  Authorization: `Bearer ${authToken}`,
                  "Content-Type": "application/json",
                },
              })
              const data = await response.json().catch(() => ({}))
              if (!response.ok) {
                const err = new Error(httpErrorMessage(response, data))
                err.status = response.status
                throw err
              }
              const pageRows = Array.isArray(data) ? data : (data.bookings || data.data || [])
              rows.push(...pageRows)
              const meta = data.pagination
              hasMore = meta ? Boolean(meta.hasMore) : false
              if (!pageRows.length) hasMore = false
              p += 1
            }
            return rows
          })()

      if (localFilterMode) {
        allRows = allRows.filter((b) => {
          if (paymentFilter !== "all" && (b.paymentStatus || "pending") !== paymentFilter) return false
          const checkInDate = String(b.checkIn || "").slice(0, 10)
          if (dateFrom && (!checkInDate || checkInDate < dateFrom)) return false
          if (dateTo && (!checkInDate || checkInDate > dateTo)) return false
          return true
        })
      }

      const headers = [
        "ID", "Villa", "Guest", "Email", "Check In", "Check Out", "Amount", "Status",
        "Booking Date", "Phone", "Nights", "Guests", "Infants", "Payment Status",
        "Paid", "Refund Amount", "Payment Method", "Source", "Address", "Notes",
      ]

      // Quote fields containing commas/quotes/newlines and neutralise leading
      // = + - @ so spreadsheet apps can't interpret cells as formulas.
      const csvEscape = (v) => {
        const str = v == null ? "" : String(v)
        const safe = /^[=+\-@|]/.test(str) ? `'${str}` : str
        return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
      }
      const isoDate = (v) => (v ? String(v).slice(0, 10) : "")

      const csvData = allRows.map(booking => [
        safeId(booking),
        booking.villaName,
        booking.guestName,
        booking.email,
        isoDate(booking.checkIn),
        isoDate(booking.checkOut),
        booking.totalAmount,
        booking.status,
        formatDateTime(booking.createdAt),
        booking.phone || "",
        bookingNights(booking),
        booking.guests ?? "",
        booking.infants ?? "",
        booking.paymentStatus || (isPaidBooking(booking) ? "paid" : "pending"),
        isPaidBooking(booking) ? "Yes" : "No",
        booking.refundAmount || 0,
        booking.paymentMethod || "",
        isManualBooking(booking) ? "Manual" : "Online",
        bookingAddressText(booking),
        bookingDetailField(booking, "notes"),
      ])

      const csvContent = [
        headers.map(csvEscape).join(","),
        ...csvData.map(row => row.map(csvEscape).join(",")),
      ].join("\n")

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.setAttribute("href", url)
      link.setAttribute("download", `bookings-${new Date().toISOString().split("T")[0]}.csv`)
      link.style.visibility = "hidden"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      addToast("Bookings exported to CSV", "success")
    } catch (error) {
      addToast(friendlyErrorMessage(error, "Export failed: could not load all bookings. Check your connection and try again."), "error")
    } finally {
      exportingRef.current = false
      setExporting(false)
    }
  }

  const handleRefresh = () => {
    if (refreshingRef.current || loading || dateError) return
    refreshingRef.current = true
    setRefreshing(true)
    fetchBookings()
  }

  const handleSort = (field) => {
    setPage(1)
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc")
    } else {
      setSortField(field)
      setSortDirection("asc")
    }
  }

  const clearFilters = () => {
    setFilter("all")
    setPaymentFilter("all")
    setDateFrom("")
    setDateTo("")
    setSearchTerm("")
    setDebouncedSearch("")
    setPage(1)
  }

  const hasActiveFilters = filter !== "all" || paymentFilter !== "all" || Boolean(dateFrom) || Boolean(dateTo) || Boolean(searchTerm)

  const filteredBookings = bookings

  const totalPages = Math.max(1, Math.ceil((Number(pagination.total) || 0) / (Number(pagination.pageSize) || pageSize)))
  const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages)
  const pageButtons = useMemo(() => {
    const pages = []
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i += 1) pages.push(i)
      return pages
    }
    const set = new Set([1, totalPages, safePage, safePage - 1, safePage + 1])
    const sorted = [...set].filter(p => p >= 1 && p <= totalPages).sort((a, b) => a - b)
    const out = []
    let prev = 0
    sorted.forEach((p) => {
      if (prev && p - prev > 1) out.push(`ellipsis-${prev}`)
      out.push(p)
      prev = p
    })
    return out
  }, [totalPages, safePage])

  // Matches the dashboard's revenue rule: only confirmed/completed bookings
  // count toward earned revenue; cancelled/pending/expired are excluded.
  const pageEarnedRevenue = filteredBookings
    .filter(b => b.status === "confirmed" || b.status === "completed")
    .reduce((sum, b) => sum + (Number(b.totalAmount) || 0), 0)
  const pageRefundTotal = filteredBookings.reduce((sum, b) => sum + (Number(b.refundAmount) || 0), 0)

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" role="status" aria-label="Loading bookings">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600"></div>
          <p className="text-sm text-gray-500">Loading bookings…</p>
        </div>
      </div>
    )
  }

  const detailsId = showDetails ? safeId(showDetails) : ""
  const detailsStatus = showDetails?.status || ""
  const detailsPaymentStatus = showDetails
    ? (showDetails.paymentStatus || (isPaidBooking(showDetails) ? "paid" : "pending"))
    : ""

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Booking Management</h1>
          <p className="text-gray-600">Manage all villa bookings</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || loading || dateError}
            className="border border-gray-300 bg-white text-gray-700 px-4 py-2 rounded-md hover:bg-gray-50 transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ArrowPathIcon className={`h-5 w-5 mr-2 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
          <button
            type="button"
            onClick={exportToCSV}
            disabled={exporting || dateError}
            className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ArrowDownTrayIcon className="h-5 w-5 mr-2" aria-hidden="true" />
            {exporting ? "Exporting…" : "Export to CSV"}
          </button>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="bg-white p-4 rounded-xl shadow border border-gray-200">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="xl:col-span-2">
            <label htmlFor="bookingSearch" className="block text-xs font-medium text-gray-600 mb-1">Search</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" aria-hidden="true" />
              </div>
              <input
                id="bookingSearch"
                type="text"
                aria-label="Search bookings by villa, guest or email"
                placeholder="Search by villa, guest or email..."
                className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label htmlFor="bookingStatusFilter" className="block text-xs font-medium text-gray-600 mb-1">Booking status</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                <FunnelIcon className="h-5 w-5 text-gray-400" aria-hidden="true" />
              </div>
              <select
                id="bookingStatusFilter"
                aria-label="Filter bookings by status"
                className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 appearance-none bg-white"
                value={filter}
                onChange={(e) => { setFilter(e.target.value); setPage(1) }}
              >
                <option value="all">All Bookings</option>
                <option value="confirmed">Confirmed</option>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="bookingPaymentFilter" className="block text-xs font-medium text-gray-600 mb-1">Payment status</label>
            <select
              id="bookingPaymentFilter"
              aria-label="Filter bookings by payment status"
              className="block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 bg-white"
              value={paymentFilter}
              onChange={(e) => { setPaymentFilter(e.target.value); setPage(1) }}
            >
              {PAYMENT_STATUS_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="bookingDateFrom" className="block text-xs font-medium text-gray-600 mb-1">Check-in from</label>
            <div className="relative">
              <CalendarDaysIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input
                id="bookingDateFrom"
                type="date"
                aria-label="Filter check-in date from"
                className="block w-full pl-9 pr-2 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 bg-white"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(e) => { setDateFrom(e.target.value); setPage(1) }}
              />
            </div>
          </div>
          <div>
            <label htmlFor="bookingDateTo" className="block text-xs font-medium text-gray-600 mb-1">Check-in to</label>
            <div className="relative">
              <CalendarDaysIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input
                id="bookingDateTo"
                type="date"
                aria-label="Filter check-in date to"
                className="block w-full pl-9 pr-2 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 bg-white"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => { setDateTo(e.target.value); setPage(1) }}
              />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={clearFilters}
              disabled={!hasActiveFilters}
              className="border border-gray-300 bg-white text-gray-700 px-4 py-2 rounded-md hover:bg-gray-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed w-full sm:w-auto"
            >
              Clear filters
            </button>
            {updating && (
              <span className="text-xs text-gray-500 pb-2" role="status">Updating…</span>
            )}
          </div>
        </div>
        {dateError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            Start date can&apos;t be after end date. Please choose a valid check-in range.
          </p>
        )}
      </div>

      {loadError && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 flex flex-wrap items-center gap-3">
          <p className="text-sm text-red-700 flex-1 min-w-[200px] break-words">{loadError}</p>
          <button
            type="button"
            onClick={() => { setLoading(true); fetchBookings(); }}
            className="bg-red-600 text-white px-4 py-2 rounded-md text-sm hover:bg-red-700 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Summary */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600">
        <span>
          Showing <strong className="text-gray-900">{filteredBookings.length}</strong> of{" "}
          <strong className="text-gray-900">{(Number(pagination.total) || 0).toLocaleString()}</strong> bookings
        </span>
        <span aria-live="polite">
          Earned revenue on this page (confirmed + completed):{" "}
          <strong className="text-gray-900">{formatMoney(pageEarnedRevenue)}</strong>
        </span>
        {pageRefundTotal > 0 && (
          <span>
            Refunds on this page: <strong className="text-gray-900">{formatMoney(pageRefundTotal)}</strong>
          </span>
        )}
      </div>

      {/* Bookings Table */}
      <div className="bg-white rounded-xl shadow-md overflow-hidden border border-gray-200">
        <div className="overflow-x-auto" aria-busy={updating}>
          <p className="sm:hidden px-4 py-2 text-xs text-gray-400 whitespace-nowrap">Swipe the table sideways to see all columns →</p>
          <table className="min-w-[1080px] w-full divide-y divide-gray-200">
            <caption className="sr-only">Admin bookings list</caption>
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" aria-sort={sortField === "villaName" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button type="button" onClick={() => handleSort("villaName")} className="flex items-center cursor-pointer uppercase tracking-wider">
                    Villa
                    {sortField === "villaName" && (
                      <span className="ml-1" aria-hidden="true">{sortDirection === "asc" ? "↑" : "↓"}</span>
                    )}
                  </button>
                </th>
                <th scope="col" aria-sort={sortField === "guestName" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button type="button" onClick={() => handleSort("guestName")} className="flex items-center cursor-pointer uppercase tracking-wider">
                    Guest
                    {sortField === "guestName" && (
                      <span className="ml-1" aria-hidden="true">{sortDirection === "asc" ? "↑" : "↓"}</span>
                    )}
                  </button>
                </th>
                <th scope="col" aria-sort={sortField === "createdAt" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button type="button" onClick={() => handleSort("createdAt")} className="flex items-center cursor-pointer uppercase tracking-wider">
                    Booking Date
                    {sortField === "createdAt" && (
                      <span className="ml-1" aria-hidden="true">{sortDirection === "asc" ? "↑" : "↓"}</span>
                    )}
                  </button>
                </th>
                <th scope="col" aria-sort={sortField === "checkIn" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button type="button" onClick={() => handleSort("checkIn")} className="flex items-center cursor-pointer uppercase tracking-wider">
                    Check In
                    {sortField === "checkIn" && (
                      <span className="ml-1" aria-hidden="true">{sortDirection === "asc" ? "↑" : "↓"}</span>
                    )}
                  </button>
                </th>
                <th scope="col" aria-sort={sortField === "totalAmount" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button type="button" onClick={() => handleSort("totalAmount")} className="flex items-center cursor-pointer uppercase tracking-wider">
                    Amount
                    {sortField === "totalAmount" && (
                      <span className="ml-1" aria-hidden="true">{sortDirection === "asc" ? "↑" : "↓"}</span>
                    )}
                  </button>
                </th>
                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Payment
                </th>
                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Source
                </th>
                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredBookings.map((booking) => {
                const id = safeId(booking)
                const isSelected = Boolean(detailsId) && detailsId === id
                const paymentStatus = booking.paymentStatus || (isPaidBooking(booking) ? "paid" : "pending")
                const paid = isPaidBooking(booking)
                const nights = bookingNights(booking)
                const manual = isManualBooking(booking)
                return (
                  <tr key={id || `${booking.email}-${booking.checkIn}`} className={`hover:bg-gray-50 transition-colors ${isSelected ? "bg-yellow-50/50" : ""}`}>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="flex-shrink-0 h-14 w-14">
                          <img
                            className="h-14 w-14 rounded-md object-cover"
                            src={getVillaImage(booking.villaName)}
                            alt={booking.villaName || "Villa"}
                          />
                        </div>
                        <div className="ml-3 max-w-[180px]">
                          <div className="text-sm font-medium text-gray-900 truncate">{booking.villaName || "—"}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm text-gray-900">{booking.guestName || "—"}</div>
                      <div className="text-sm text-gray-500 break-all">{booking.email || "—"}</div>
                      {booking.phone && (
                        <div className="text-xs text-gray-500">{booking.phone}</div>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{formatDateTime(booking.createdAt)}</div>
                      <div className="text-xs text-gray-500">{manual ? "Manual booking" : "Online booking"}</div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{formatDate(booking.checkIn)}</div>
                      <div className="text-sm text-gray-500">to {formatDate(booking.checkOut)}</div>
                      <div className="text-xs text-gray-500">
                        {nights} night{nights === 1 ? "" : "s"} · {booking.guests ?? 0} guest{Number(booking.guests) === 1 ? "" : "s"}
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{formatMoney(booking.totalAmount)}</div>
                      {booking.refundAmount > 0 && (
                        <div className="text-xs text-red-600">Refund {formatMoney(booking.refundAmount)}</div>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getPaymentColor(paymentStatus)}`}>
                        {PAYMENT_STATUS_LABELS[paymentStatus] || paymentStatus}
                      </span>
                      <div className="mt-1 text-xs text-gray-600">
                        {paid ? `Paid ${formatMoney(booking.totalAmount)}` : "Not paid"}
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(booking.status)}`}>
                        {getStatusIcon(booking.status)}
                        <span className="ml-1 capitalize">{booking.status}</span>
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${manual ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-800"}`}>
                        {manual ? "Manual" : "Online"}
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          aria-expanded={isSelected}
                          onClick={(e) => {
                            if (isSelected) {
                              closeDetails()
                            } else {
                              openerRef.current = e.currentTarget
                              setShowDetails(booking)
                            }
                          }}
                          className={`px-3 py-1 rounded font-medium transition-colors ${
                            isSelected
                              ? "bg-yellow-600 text-white"
                              : "text-blue-600 hover:text-blue-900 hover:bg-blue-50"
                          }`}
                        >
                          {isSelected ? "Hide" : "View"}
                        </button>
                        {booking.status !== "completed" && booking.status !== "cancelled" && booking.status !== "expired" && (
                          <button
                            type="button"
                            onClick={() => updateBookingStatus(id, "completed")}
                            disabled={actionBookingId !== null}
                            className="text-green-600 hover:text-green-900 px-2 py-1 rounded hover:bg-green-50 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {actionBookingId === id ? "Processing..." : "Complete"}
                          </button>
                        )}
                        {booking.status !== "cancelled" && booking.status !== "expired" && (
                          <button
                            type="button"
                            onClick={() => updateBookingStatus(id, "cancelled")}
                            disabled={actionBookingId !== null}
                            className="text-red-600 hover:text-red-900 px-2 py-1 rounded hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {actionBookingId === id ? "Processing..." : "Cancel"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {filteredBookings.length === 0 && (
                <tr>
                  <td colSpan="9" className="px-6 py-10 text-center text-gray-500">
                    <p className="mb-3">No bookings found matching your criteria</p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="border border-gray-300 bg-white text-gray-700 px-4 py-2 rounded-md text-sm hover:bg-gray-50"
                      >
                        Clear filters
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      <nav className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mt-6" aria-label="Pagination">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-gray-500">
            Page {safePage} of {totalPages} · {(Number(pagination.total) || 0).toLocaleString()} total
          </p>
          <label htmlFor="bookingPageSize" className="flex items-center gap-2 text-sm text-gray-600">
            <span>Rows per page</span>
            <select
              id="bookingPageSize"
              aria-label="Bookings per page"
              className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm"
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}
            >
              {PAGE_SIZES.map(size => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage(Math.max(1, safePage - 1))}
            className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
          >
            Previous
          </button>
          {pageButtons.map((item) => {
            if (typeof item === "string") {
              return <span key={item} className="px-1 text-gray-400" aria-hidden="true">…</span>
            }
            return (
              <button
                key={item}
                type="button"
                aria-label={`Page ${item}`}
                aria-current={item === safePage ? "page" : undefined}
                onClick={() => setPage(item)}
                className={`rounded-lg border px-3 py-2 text-sm min-w-[36px] ${
                  item === safePage ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-700 hover:bg-gray-50"
                }`}
              >
                {item}
              </button>
            )
          })}
          <button
            type="button"
            disabled={!pagination.hasMore || safePage >= totalPages}
            onClick={() => setPage(Math.min(totalPages, safePage + 1))}
            className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </nav>

      {/* Booking Details Modal */}
      {showDetails && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeDetails()
          }}
        >
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="bookingDetailsTitle"
            className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white rounded-xl shadow-xl p-4 sm:p-6 my-4"
          >
            <div className="flex items-start justify-between gap-3 pb-4 mb-4 border-b border-gray-200">
              <h3 id="bookingDetailsTitle" className="text-lg font-bold text-gray-800">Booking Details</h3>
              <button
                ref={closeBtnRef}
                type="button"
                aria-label="Close details"
                onClick={closeDetails}
                className="text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-1 rounded-lg text-xs font-semibold transition-colors"
              >
                Close Details ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="min-w-0">
                <div className="mb-4 rounded-lg overflow-hidden border border-gray-200 shadow-sm">
                  <img
                    src={getVillaImage(showDetails.villaName)}
                    alt={showDetails.villaName || "Villa"}
                    className="object-cover w-full h-56"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-bold text-gray-900">{showDetails.villaName || "—"}</h3>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${isManualBooking(showDetails) ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-800"}`}>
                    {isManualBooking(showDetails) ? "Manual" : "Online"}
                  </span>
                </div>
                {showDetails.location && <p className="text-gray-600 mt-1">{showDetails.location}</p>}

                <div className="border-t border-gray-200 pt-4 mt-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Booking Status</h4>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={detailsStatus === "confirmed"}
                      disabled={actionBookingId === detailsId || detailsStatus === "confirmed"}
                      onClick={async () => {
                        const ok = await updateBookingStatus(detailsId, "confirmed")
                        if (ok) closeDetails()
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all disabled:opacity-70 disabled:cursor-not-allowed ${
                        detailsStatus === "confirmed"
                          ? "bg-green-600 text-white shadow"
                          : "bg-gray-100 text-gray-700 hover:bg-green-50 hover:text-green-700 border border-gray-200"
                      }`}
                    >
                      Confirmed
                    </button>
                    <button
                      type="button"
                      aria-pressed={detailsStatus === "completed"}
                      disabled={actionBookingId === detailsId || detailsStatus === "completed"}
                      onClick={async () => {
                        const ok = await updateBookingStatus(detailsId, "completed")
                        if (ok) closeDetails()
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all disabled:opacity-70 disabled:cursor-not-allowed ${
                        detailsStatus === "completed"
                          ? "bg-blue-600 text-white shadow"
                          : "bg-gray-100 text-gray-700 hover:bg-blue-50 hover:text-blue-700 border border-gray-200"
                      }`}
                    >
                      Completed
                    </button>
                    <button
                      type="button"
                      aria-pressed={detailsStatus === "cancelled"}
                      disabled={actionBookingId === detailsId || detailsStatus === "cancelled"}
                      onClick={async () => {
                        const ok = await updateBookingStatus(detailsId, "cancelled")
                        if (ok) closeDetails()
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all disabled:opacity-70 disabled:cursor-not-allowed ${
                        detailsStatus === "cancelled"
                          ? "bg-red-600 text-white shadow"
                          : "bg-gray-100 text-gray-700 hover:bg-red-50 hover:text-red-700 border border-gray-200"
                      }`}
                    >
                      Cancelled
                    </button>
                    {actionBookingId === detailsId && (
                      <span className="text-xs text-gray-500" role="status">Updating…</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 p-4 sm:p-5 rounded-xl border border-gray-200 min-w-0">
                <h4 className="font-bold text-gray-900 mb-4 text-base">Booking Information</h4>

                <div className="space-y-3 text-sm">
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Booking ID:</span>
                    <span className="flex flex-wrap items-center gap-2 text-gray-900 font-mono text-xs font-medium break-all">
                      <span>{detailsId || "—"}</span>
                      {detailsId && (
                        <button
                          type="button"
                          onClick={() => handleCopyId(detailsId)}
                          className="font-sans text-xs text-blue-600 hover:text-blue-800 underline"
                          aria-label="Copy booking ID"
                        >
                          {copiedId === detailsId ? "Copied" : "Copy"}
                        </button>
                      )}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Booking Date:</span>
                    <span className="text-gray-900 font-medium sm:text-right">{formatDateTime(showDetails.createdAt)}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Guest:</span>
                    <span className="text-gray-900 font-semibold break-words sm:text-right">{showDetails.guestName || "—"}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Email:</span>
                    <span className="text-gray-900 font-medium break-all sm:text-right">{showDetails.email || "—"}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Phone:</span>
                    <span className="text-gray-900 font-medium sm:text-right">{showDetails.phone || "Not provided"}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500 shrink-0">Address:</span>
                    <span className="text-gray-900 font-medium sm:text-right break-words">{bookingAddressText(showDetails)}</span>
                  </div>
                  {bookingDetailField(showDetails, "paymentId") && (
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                      <span className="text-gray-500 shrink-0">Payment Ref:</span>
                      <span className="text-gray-900 font-medium sm:text-right break-all">{bookingDetailField(showDetails, "paymentId")}</span>
                    </div>
                  )}
                  {bookingDetailField(showDetails, "notes") && (
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                      <span className="text-gray-500 shrink-0">Notes:</span>
                      <span className="text-gray-900 font-medium sm:text-right break-words">{bookingDetailField(showDetails, "notes")}</span>
                    </div>
                  )}

                  <div className="border-t border-gray-200 my-3"></div>

                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Check-in:</span>
                    <span className="text-gray-900 font-medium sm:text-right">
                      {formatDate(showDetails.checkIn)}{showDetails.checkInTime ? ` · ${formatTime12h(showDetails.checkInTime)}` : ""}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Check-out:</span>
                    <span className="text-gray-900 font-medium sm:text-right">
                      {formatDate(showDetails.checkOut)}{showDetails.checkOutTime ? ` · ${formatTime12h(showDetails.checkOutTime)}` : ""}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Nights:</span>
                    <span className="text-gray-900 font-medium sm:text-right">
                      {bookingNights(showDetails)} night{bookingNights(showDetails) === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Guests:</span>
                    <span className="text-gray-900 font-medium sm:text-right">
                      {showDetails.guests || "Not specified"}
                      {Number(showDetails.infants) > 0 ? ` (+ ${showDetails.infants} infant${Number(showDetails.infants) === 1 ? "" : "s"})` : ""}
                    </span>
                  </div>

                  <div className="border-t border-gray-200 my-3"></div>

                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Booking Status:</span>
                    <span className="sm:text-right">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(showDetails.status)}`}>
                        {getStatusIcon(showDetails.status)}
                        <span className="ml-1 capitalize">{BOOKING_STATUS_LABELS[showDetails.status] || showDetails.status}</span>
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Payment Status:</span>
                    <span className="sm:text-right">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getPaymentColor(detailsPaymentStatus)}`}>
                        {PAYMENT_STATUS_LABELS[detailsPaymentStatus] || detailsPaymentStatus}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Payment Method:</span>
                    <span className="text-gray-900 font-medium sm:text-right">{showDetails.paymentMethod || "Not specified"}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-gray-500">Paid:</span>
                    <span className={`font-semibold sm:text-right ${isPaidBooking(showDetails) ? "text-green-600" : "text-red-600"}`}>
                      {isPaidBooking(showDetails) ? `Paid ${formatMoney(showDetails.totalAmount)}` : "Not Paid"}
                    </span>
                  </div>
                  {Number(showDetails.refundAmount) > 0 && (
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                      <span className="text-gray-500">Refund:</span>
                      <span className="font-semibold text-red-600 sm:text-right">
                        {formatMoney(showDetails.refundAmount)}
                        {Number(showDetails.refundPercentage) > 0 ? ` (${showDetails.refundPercentage}%)` : ""}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold pt-2 border-t border-gray-200">
                    <span className="text-gray-800">Total Amount:</span>
                    <span className="text-yellow-700 text-lg">{formatMoney(showDetails.totalAmount)}</span>
                  </div>
                  {showDetails.cancelReason && (
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pt-2 border-t border-gray-200">
                      <span className="text-gray-500 shrink-0">Cancel Reason:</span>
                      <span className="text-gray-900 font-medium sm:text-right break-words">{showDetails.cancelReason}</span>
                    </div>
                  )}
                  {showDetails.cancelledAt && (
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                      <span className="text-gray-500 shrink-0">Cancelled At:</span>
                      <span className="text-gray-900 font-medium sm:text-right">{formatDateTime(showDetails.cancelledAt)}</span>
                    </div>
                  )}
                  {showDetails.status === "pending" && showDetails.expiresAt && (
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                      <span className="text-gray-500 shrink-0">Expires At:</span>
                      <span className="text-gray-900 font-medium sm:text-right">{formatDateTime(showDetails.expiresAt)}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default BookingManagement
