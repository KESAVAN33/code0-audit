import React, { useState, useEffect, useRef } from 'react';
import { friendlyErrorMessage, api } from "../../utils/apiClient"
import { formatTime12h } from "../../utils/time"
import { countryCodes } from "../../utils/countryCodes"
import { lowestOfferAmountForDate } from "../../utils/offersApi"
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { useServerRecovery } from '../../context/ServerStatusContext';
import DatePicker from 'react-datepicker';
import "react-datepicker/dist/react-datepicker.css";
import {
  CalendarIcon,
  UserIcon,
  HomeIcon,
  CheckCircleIcon,
  XCircleIcon,
  CurrencyRupeeIcon,
  EnvelopeIcon,
  MapPinIcon,
  PhoneIcon,
  ExclamationCircleIcon
} from '@heroicons/react/24/outline';

const PAYMENT_METHODS = ['Pay at Hotel', 'Credit Card', 'Debit Card', 'UPI', 'Bank Transfer', 'Cash'];

const OPAL_PACKAGES = [
  {
    id: 'standard_full',
    name: 'Standard Full Villa',
    badge: 'Up to 10 Guests • Min 2 Nights',
    desc: 'Day-based rates (Mon–Thu ₹40,000, Fri/Sun ₹45,000, Sat ₹65,000). Access to 4 bedrooms & all standard amenities.',
    maxGuests: 10,
  },
  {
    id: 'villa_horizon_suite',
    name: 'Villa + Horizon Suite',
    badge: 'Up to 12 Guests • Min 2 Nights',
    desc: 'Full villa plus exclusive Horizon Suite (+₹25,000/night). Entire rentable property unlocked.',
    maxGuests: 12,
  },
  {
    id: 'midweek_couple_regular',
    name: "Midweek Couple's Retreat",
    badge: '2 Adults • Mon–Thu • Min 2 Nights',
    desc: '₹35,000 / night. 1 bedroom open with common amenities; remaining bedrooms locked.',
    maxGuests: 2,
  },
  {
    id: 'midweek_couple_horizon',
    name: "Midweek Couple's + Horizon Suite",
    badge: '2 Adults • Mon–Thu • Min 2 Nights',
    desc: '₹60,000 / night (₹35k + ₹25k). Horizon Suite plus common amenities; regular bedrooms locked.',
    maxGuests: 2,
  },
  {
    id: 'midweek_family',
    name: 'Midweek Family Stay',
    badge: 'Up to 5 Guests • Sun–Thu • Min 3 Nights',
    desc: '₹35,000 / night. Up to 3 sleeping rooms prepared; remaining bedrooms locked.',
    maxGuests: 5,
  },
];

const createInitialForm = () => ({
  villaId: '',
  villaName: '',
  email: '',
  guestName: '',
  phone: '',
  countryCode: '+91',
  checkIn: null,
  checkOut: null,
  checkInTime: '14:00',
  checkOutTime: '11:00',
  guests: 1,
  infants: 0,
  totalAmount: 0,
  address: {
    street: '',
    city: '',
    state: '',
    country: 'India',
    zipCode: ''
  },
  paymentMethod: 'Pay at Hotel',
  isPaid: false,
  paymentId: '',
  notes: ''
});

const todayISTString = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date());

const formatDateForAPI = (date) => {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return '';
  const parts = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!parts) return dateStr;
  const d = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

// Parse a date-only calendar day as local midnight so DatePicker comparisons
// never shift a day because of UTC serialisation.
const toLocalDateOnly = (value) => {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  const text = String(value).trim();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

// Availability ranges from the backend are half-open [start, end): the end
// date is the check-out day and is still selectable.
const getDatesInRange = (startDate, endDate) => {
  const dates = [];
  const currentDate = toLocalDateOnly(startDate);
  const lastDate = toLocalDateOnly(endDate);
  if (!currentDate || !lastDate || lastDate <= currentDate) return dates;
  let guard = 0;
  while (currentDate < lastDate && guard < 800) {
    dates.push(new Date(currentDate));
    currentDate.setDate(currentDate.getDate() + 1);
    guard += 1;
  }
  return dates;
};

const diffNights = (checkIn, checkOut) => {
  const start = formatDateForAPI(checkIn);
  const end = formatDateForAPI(checkOut);
  if (!start || !end) return 0;
  const ms = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`);
  return Math.round(ms / 86400000);
};

// Mirrors the backend's OpalStayValidate so admins get the same rules before
// the availability probe or submit request is sent.
const validateOpalStay = (isOpal, checkIn, checkOut, pkg) => {
  if (!isOpal) return '';
  const nights = diffNights(checkIn, checkOut);
  if (nights < 2) return 'Opal Villa requires a minimum stay of 2 nights';
  if (pkg === 'midweek_family' && nights < 3) {
    return 'Midweek Family Stay requires a minimum stay of 3 nights';
  }
  if (nights >= 28) return 'Stays of 28 nights or longer require a custom quotation';
  if (nights >= 14) return 'Stays of 14 nights or longer require manual approval before booking';

  const start = toLocalDateOnly(checkIn);
  const end = toLocalDateOnly(checkOut);
  if (!start || !end) return '';
  for (const day = new Date(start); day < end; day.setDate(day.getDate() + 1)) {
    const weekday = day.getDay();
    if (pkg === 'midweek_couple_regular' || pkg === 'midweek_couple_horizon') {
      if (weekday === 5 || weekday === 6 || weekday === 0) {
        return "Midweek Couple's Retreat is available for Monday to Thursday stays only (no weekend nights)";
      }
    } else if (pkg === 'midweek_family') {
      if (weekday === 5 || weekday === 6) {
        return 'Midweek Family Stay is available for Sunday to Thursday stays only (no Friday or Saturday nights)';
      }
    }
  }
  return '';
};

const friendlyBookingError = (error, fallback) => {
  const status = Number(error?.status);
  if (Number.isFinite(status) && status >= 500) return fallback;
  const message = friendlyErrorMessage(error, fallback);
  if (/Request failed \(\d{3}\)/.test(message)) return fallback;
  return message;
};

const ManualBooking = () => {
  const [villas, setVillas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [villasError, setVillasError] = useState('');
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [availabilityChecked, setAvailabilityChecked] = useState(false);
  const [isAvailable, setIsAvailable] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const submitBtnRef = useRef(null);
  const [successMessage, setSuccessMessage] = useState('');
  const successTimerRef = useRef(null);
  const [formError, setFormError] = useState('');
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [blockedDates, setBlockedDates] = useState([]);
  const [blockedRanges, setBlockedRanges] = useState([]);
  const [blockedDatesError, setBlockedDatesError] = useState('');
  const [blockedDatesLoading, setBlockedDatesLoading] = useState(false);
  const [selectedVillaDetails, setSelectedVillaDetails] = useState(null);
  const [villaDetailsError, setVillaDetailsError] = useState('');
  const [offers, setOffers] = useState([]);
  const [offersError, setOffersError] = useState('');
  const [offersLoading, setOffersLoading] = useState(false);
  const [offersRetry, setOffersRetry] = useState(0);
  const [packageType, setPackageType] = useState('standard_full');
  const [includeHorizonSuite, setIncludeHorizonSuite] = useState(false);

  const villaDetailsSeqRef = useRef(0);
  const blockedDatesSeqRef = useRef(0);
  const availabilitySeqRef = useRef(0);
  const quoteSeqRef = useRef(0);
  const offersSeqRef = useRef(0);
  const villasSeqRef = useRef(0);
  const availabilityFailedRef = useRef(false);
  // True only when the admin manually edits the amount after the quote
  // prefill. Untouched prefill submits 0 so the backend applies full server
  // pricing (base/service/GST split) instead of the override branch that
  // zeroes the fee breakdown.
  const amountEditedRef = useRef(false);
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [formData, setFormData] = useState(createInitialForm);

  const selectedVillaName = (selectedVillaDetails?.name || formData.villaName || '').trim();
  const isOpal = selectedVillaName.toLowerCase() === 'opal villa';
  const isPromoPackage = isOpal && ['midweek_couple_regular', 'midweek_couple_horizon', 'midweek_family'].includes(packageType);
  const horizonSelected = isOpal && (
    includeHorizonSuite ||
    packageType === 'villa_horizon_suite' ||
    packageType === 'midweek_couple_horizon'
  );
  const packageForQuote = isOpal ? packageType : 'standard_full';
  const horizonForQuote = Boolean(horizonSelected);
  const selectedPackageInfo = OPAL_PACKAGES.find((pkg) => pkg.id === packageType) || OPAL_PACKAGES[0];

  const villaCapacity = Number(selectedVillaDetails?.guests);
  const baseCapacity = Number.isFinite(villaCapacity) && villaCapacity > 0 ? villaCapacity : null;
  let maxGuests = baseCapacity;
  let packageMaxGuests = null;
  if (isOpal) {
    packageMaxGuests = selectedPackageInfo.maxGuests;
    if (packageMaxGuests) {
      maxGuests = baseCapacity ? Math.min(baseCapacity, packageMaxGuests) : packageMaxGuests;
    }
  }

  const minSelectableDate = React.useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const redirectIfUnauthorized = (error) => {
    if (Number(error?.status) === 401) {
      navigate('/sign-in', { replace: true, state: { from: '/manual-booking' } });
      return true;
    }
    return false;
  };

  const fetchVillas = async () => {
    const seq = ++villasSeqRef.current;
    setLoading(true);
    setVillasError('');
    try {
      const data = await api('/api/villas');
      if (seq !== villasSeqRef.current) return;
      const list = Array.isArray(data?.villas) ? data.villas : (Array.isArray(data) ? data : []);
      setVillas(list);
    } catch (error) {
      if (seq !== villasSeqRef.current) return;
      redirectIfUnauthorized(error);
      const message = error?.status === 401
        ? 'Your session has expired. Please sign in again.'
        : friendlyBookingError(error, 'Failed to load villas. Please try again.');
      setVillasError(message);
      addToast(message, 'error');
    } finally {
      if (seq === villasSeqRef.current) setLoading(false);
    }
  };

  // Fetch villas on component mount
  useEffect(() => {
    fetchVillas();
    return () => {
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
    };
  }, []);

  // Close the confirmation modal with Escape unless a save is in progress.
  useEffect(() => {
    if (!showConfirm) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submittingRef.current) {
        setShowConfirm(false);
        setTimeout(() => submitBtnRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showConfirm]);

  const fetchVillaDetails = async (villaId) => {
    if (!villaId) return;
    const seq = ++villaDetailsSeqRef.current;
    setVillaDetailsError('');
    const localVilla = villas.find(v => String(v.id || v._id) === String(villaId) || v.name === villaId);
    if (localVilla) {
      setSelectedVillaDetails(localVilla);
    }
    try {
      const data = await api(`/api/villas/${encodeURIComponent(villaId)}`);
      if (seq !== villaDetailsSeqRef.current) return;
      if (data?.villa) {
        setSelectedVillaDetails(data.villa);
      }
    } catch (error) {
      if (seq !== villaDetailsSeqRef.current) return;
      redirectIfUnauthorized(error);
      const message = error?.status === 401
        ? 'Your session has expired. Please sign in again.'
        : friendlyBookingError(error, 'Failed to load villa details. Please try again.');
      setVillaDetailsError(message);
      addToast(message, 'error');
    }
  };

  const fetchBlockedDates = async (villaId) => {
    if (!villaId) {
      setBlockedDates([]);
      setBlockedRanges([]);
      setBlockedDatesError('');
      setBlockedDatesLoading(false);
      return;
    }
    const seq = ++blockedDatesSeqRef.current;
    setBlockedDatesLoading(true);
    setBlockedDatesError('');
    try {
      let data;
      try {
        // Combined read-only endpoint: existing bookings + admin blocks +
        // temporary booking locks. The admin/manual-booking/blocked-dates
        // endpoint only returns admin blocks, so it is only a fallback.
        data = await api(`/api/bookings/blocked-dates/${encodeURIComponent(villaId)}`);
      } catch (primaryError) {
        try {
          data = await api(`/api/admin/manual-booking/blocked-dates?villaId=${encodeURIComponent(villaId)}`);
        } catch {
          throw primaryError;
        }
      }
      if (seq !== blockedDatesSeqRef.current) return;

      const rawList = Array.isArray(data?.blockedDates) ? data.blockedDates : [];
      const today = toLocalDateOnly(new Date());
      const ranges = [];
      const expanded = [];
      const seen = new Set();
      rawList.forEach((range) => {
        if (!range) return;
        // Locks expire on the server; ignore stale/expired entries.
        if (range.type === 'lock' && range.expiresAt) {
          const expires = Date.parse(range.expiresAt);
          if (Number.isFinite(expires) && expires <= Date.now()) return;
        }
        const start = toLocalDateOnly(range.checkIn ?? range.startDate ?? range.start);
        const end = toLocalDateOnly(range.checkOut ?? range.endDate ?? range.end);
        if (!start || !end || end <= start) return;
        if (end <= today) return;
        const type = range.type || 'blocked';
        ranges.push({ type, start, end });
        getDatesInRange(start, end).forEach((date) => {
          const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
          if (!seen.has(key)) {
            seen.add(key);
            expanded.push(date);
          }
        });
      });

      setBlockedRanges(ranges);
      setBlockedDates(expanded);
      if (data?.villaName) {
        setFormData(prev => (
          String(prev.villaId) === String(villaId)
            ? { ...prev, villaName: data.villaName }
            : prev
        ));
      }
    } catch (error) {
      if (seq !== blockedDatesSeqRef.current) return;
      setBlockedDates([]);
      setBlockedRanges([]);
      redirectIfUnauthorized(error);
      const message = error?.status === 401
        ? 'Your session has expired. Please sign in again.'
        : friendlyBookingError(error, 'Failed to load blocked dates. Availability may be incomplete — please retry.');
      setBlockedDatesError(message);
      addToast(message, 'error');
    } finally {
      if (seq === blockedDatesSeqRef.current) setBlockedDatesLoading(false);
    }
  };

  // Reload data when the selected villa changes.
  useEffect(() => {
    if (formData.villaId) {
      fetchVillaDetails(formData.villaId);
      fetchBlockedDates(formData.villaId);
    } else {
      villaDetailsSeqRef.current += 1;
      blockedDatesSeqRef.current += 1;
      setBlockedDates([]);
      setBlockedRanges([]);
      setBlockedDatesError('');
      setBlockedDatesLoading(false);
      setSelectedVillaDetails(null);
      setVillaDetailsError('');
    }
  }, [formData.villaId]);

  // Live active offers for the selected villa (used for struck original vs
  // green offer price display). Read-only public GET.
  useEffect(() => {
    const name = selectedVillaName;
    if (!formData.villaId || !name) {
      offersSeqRef.current += 1;
      setOffers([]);
      setOffersError('');
      setOffersLoading(false);
      return;
    }
    const seq = ++offersSeqRef.current;
    setOffers([]);
    setOffersError('');
    setOffersLoading(true);
    (async () => {
      try {
        const data = await api(`/api/offers/villa/${encodeURIComponent(name)}`);
        if (seq !== offersSeqRef.current) return;
        setOffers(Array.isArray(data?.offers) ? data.offers : []);
      } catch (error) {
        if (seq !== offersSeqRef.current) return;
        setOffers([]);
        redirectIfUnauthorized(error);
        setOffersError(error?.status === 401
          ? 'Your session has expired. Please sign in again.'
          : friendlyBookingError(error, 'Could not load offers right now.'));
      } finally {
        if (seq === offersSeqRef.current) setOffersLoading(false);
      }
    })();
  }, [formData.villaId, selectedVillaName, offersRetry]);

  // Server-quote pricing whenever villa/dates/package change; prefill the
  // editable total from it. The admin may still edit that total to record a
  // negotiated amount; leaving it at 0 / clearing it lets the server quote
  // price apply on submit.
  useEffect(() => {
    const seq = ++quoteSeqRef.current;
    const resetTotal = () => {
      amountEditedRef.current = false;
      setFormData(prev => (prev.totalAmount === 0 ? prev : { ...prev, totalAmount: 0 }));
    };

    if (!formData.villaId || !formData.checkIn || !formData.checkOut) {
      resetTotal();
      setQuote(null);
      setQuoteError('');
      setQuoteLoading(false);
      return;
    }

    const checkInStr = formatDateForAPI(formData.checkIn);
    const checkOutStr = formatDateForAPI(formData.checkOut);
    if (!checkInStr || !checkOutStr) {
      resetTotal();
      setQuote(null);
      setQuoteError('Please select valid check-in and check-out dates.');
      setQuoteLoading(false);
      return;
    }
    if (checkInStr < todayISTString()) {
      resetTotal();
      setQuote(null);
      setQuoteError('Check-in date cannot be in the past.');
      setQuoteLoading(false);
      return;
    }
    if (checkOutStr <= checkInStr) {
      resetTotal();
      setQuote(null);
      setQuoteError('Check-out date must be after check-in date.');
      setQuoteLoading(false);
      return;
    }

    amountEditedRef.current = false;
    setFormData(prev => (prev.totalAmount === 0 ? prev : { ...prev, totalAmount: 0 }));
    setQuote(null);
    setQuoteError('');
    setQuoteLoading(true);

    (async () => {
      try {
        const body = {
          villaId: formData.villaId,
          checkIn: checkInStr,
          checkOut: checkOutStr
        };
        if (isOpal) {
          body.package = packageForQuote;
          body.includeHorizonSuite = horizonForQuote;
        }
        const data = await api('/api/quote', { method: 'POST', body });

        if (seq !== quoteSeqRef.current) return;

        if (!data || data.success === false || !data.breakdown) {
          setQuote(null);
          setQuoteError(friendlyBookingError(
            data?.error || data?.message || 'Could not load the price for these dates. Please try again.',
            'Could not load the price for these dates. Please try again.'
          ));
          return;
        }

        setQuote({ breakdown: data.breakdown, isAvailable: data.isAvailable, villaName: data.villaName });
        if (!amountEditedRef.current) {
          setFormData(prev => ({
            ...prev,
            totalAmount: Math.round(Number(data.breakdown.total) || 0)
          }));
        }
      } catch (error) {
        if (seq !== quoteSeqRef.current) return;
        setQuote(null);
        redirectIfUnauthorized(error);
        setQuoteError(error?.status === 401
          ? 'Your session has expired. Please sign in again.'
          : friendlyBookingError(error, 'Could not load the price for these dates. Please try again.'));
      } finally {
        if (seq === quoteSeqRef.current) {
          setQuoteLoading(false);
        }
      }
    })();
  }, [formData.villaId, formData.checkIn, formData.checkOut, isOpal, packageForQuote, horizonForQuote, quoteRetry]);

  // Server recovered from an outage: reload failed read-only data without a
  // reload. Booking submissions are never auto-retried.
  useServerRecovery(() => {
    if (villas.length === 0 && !loading) {
      fetchVillas();
    }
    if (formData.villaId) {
      if (blockedDatesError) fetchBlockedDates(formData.villaId);
      if (offersError) setOffersRetry((n) => n + 1);
      if (quoteError && formData.checkIn && formData.checkOut) setQuoteRetry((n) => n + 1);
      if (availabilityFailedRef.current && formData.checkIn && formData.checkOut) {
        availabilityFailedRef.current = false;
        checkAvailability();
      }
    }
  });

  const handleInputChange = (e) => {
    setFormError('');
    const { name, value } = e.target;

    if (name.includes('.')) {
      const [parent, child] = name.split('.');
      setFormData(prev => ({
        ...prev,
        [parent]: {
          ...prev[parent],
          [child]: value
        }
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: value
      }));
    }
  };

  const handleCheckboxChange = (e) => {
    setFormError('');
    const { name, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: checked,
      ...(name === 'isPaid' && !checked ? { paymentId: '' } : {})
    }));
  };

  const handleDateChange = (date, field) => {
    setFormData(prev => ({
      ...prev,
      [field]: date,
      totalAmount: 0
    }));
    amountEditedRef.current = false;
    setAvailabilityChecked(false);
    setCheckingAvailability(false);
    setIsAvailable(false);
    setAvailabilityError('');
    availabilityFailedRef.current = false;
    availabilitySeqRef.current += 1;
    setFormError('');
    setQuote(null);
    setQuoteError('');
  };

  const handleVillaSelect = (e) => {
    const selectedId = e.target.value;
    const selectedVilla = villas.find(villa => String(villa.id || villa._id) === String(selectedId) || villa.name === selectedId);

    const vId = selectedVilla ? String(selectedVilla.id || selectedVilla._id) : selectedId;
    setFormData(prev => ({
      ...prev,
      villaId: vId,
      villaName: selectedVilla ? selectedVilla.name : '',
      totalAmount: 0
    }));
    amountEditedRef.current = false;

    setSelectedVillaDetails(selectedVilla || null);
    setPackageType('standard_full');
    setIncludeHorizonSuite(false);
    setOffers([]);
    setOffersError('');
    setOffersLoading(false);
    setBlockedDates([]);
    setBlockedRanges([]);
    setBlockedDatesError('');
    setBlockedDatesLoading(false);

    setAvailabilityChecked(false);
    setCheckingAvailability(false);
    setIsAvailable(false);
    setAvailabilityError('');
    availabilityFailedRef.current = false;
    availabilitySeqRef.current += 1;
    setFormError('');
    setQuote(null);
    setQuoteError('');
  };

  const handlePackageChange = (nextPackage) => {
    setFormError('');
    setPackageType(nextPackage);
    if (nextPackage !== 'standard_full') {
      setIncludeHorizonSuite(false);
    }
    setQuote(null);
    setQuoteError('');
    setFormError('');
  };

  const handleHorizonToggle = (checked) => {
    setFormError('');
    setIncludeHorizonSuite(checked);
    setQuote(null);
    setQuoteError('');
  };

  // Check if a date should be disabled
  const isDateBlocked = (date) => {
    return blockedDates.some(blockedDate =>
      date.getDate() === blockedDate.getDate() &&
      date.getMonth() === blockedDate.getMonth() &&
      date.getFullYear() === blockedDate.getFullYear()
    );
  };

  const validateStayDates = () => {
    if (!formData.villaId) return 'Please select a villa.';
    if (!formData.checkIn || !formData.checkOut) return 'Please select check-in and check-out dates.';
    const checkInStr = formatDateForAPI(formData.checkIn);
    const checkOutStr = formatDateForAPI(formData.checkOut);
    if (!checkInStr || !checkOutStr) return 'Please select valid check-in and check-out dates.';
    if (checkInStr < todayISTString()) return 'Check-in date cannot be in the past.';
    if (checkOutStr <= checkInStr) return 'Check-out date must be after check-in date.';
    return '';
  };

  const checkAvailability = async () => {
    if (!formData.villaId || !formData.checkIn || !formData.checkOut) {
      const message = 'Please select a villa and check-in/check-out dates before checking availability.';
      setFormError(message);
      addToast(message, 'error');
      return;
    }

    const dateError = validateStayDates();
    if (dateError) {
      setFormError(dateError);
      addToast(dateError, 'error');
      setAvailabilityError('');
      setAvailabilityChecked(false);
      setIsAvailable(false);
      return;
    }

    const opalError = validateOpalStay(isOpal, formData.checkIn, formData.checkOut, packageType);
    if (opalError) {
      setFormError(opalError);
      addToast(opalError, 'error');
      setAvailabilityError('');
      setAvailabilityChecked(false);
      setIsAvailable(false);
      return;
    }

    const seq = ++availabilitySeqRef.current;
    setFormError('');
    setAvailabilityError('');
    availabilityFailedRef.current = false;
    setAvailabilityChecked(false);
    setIsAvailable(false);

    try {
      setCheckingAvailability(true);

      const checkInDate = formatDateForAPI(formData.checkIn);
      const checkOutDate = formatDateForAPI(formData.checkOut);

      const data = await api(`/api/admin/manual-booking/check-availability?villaId=${encodeURIComponent(formData.villaId)}&checkIn=${checkInDate}&checkOut=${checkOutDate}`);

      if (seq !== availabilitySeqRef.current) return;

      const available = Boolean(data?.isAvailable);
      setAvailabilityError('');
      setIsAvailable(available);
      setAvailabilityChecked(true);

      if (!available) {
        addToast('Villa is not available for the selected dates', 'error');
      } else {
        addToast('Villa is available for the selected dates', 'success');
      }
    } catch (error) {
      if (seq !== availabilitySeqRef.current) return;
      availabilityFailedRef.current = true;
      redirectIfUnauthorized(error);
      const message = error?.status === 401
        ? 'Your session has expired. Please sign in again.'
        : friendlyBookingError(error, 'Failed to check availability. Please try again.');
      setAvailabilityChecked(false);
      setIsAvailable(false);
      setAvailabilityError(message);
      addToast(message, 'error');
    } finally {
      if (seq === availabilitySeqRef.current) {
        setCheckingAvailability(false);
      }
    }
  };

  const validateForm = () => {
    if (!formData.villaId) return 'Please select a villa.';

    const guestName = (formData.guestName || '').trim();
    if (!guestName) return 'Please enter the guest name.';
    if (guestName.length > 100) return 'Guest name must be at most 100 characters.';

    const email = (formData.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return 'Please enter a valid email address.';
    }
    if (email.length > 100) return 'Email address must be at most 100 characters.';

    const validCountryCode = countryCodes.some((c) => c.code === formData.countryCode);
    if (!validCountryCode) return 'Please select a valid country code.';
    const phoneDigits = String(formData.phone || '').replace(/\D/g, '');
    if (!phoneDigits) return 'Please enter a mobile number.';
    if (formData.countryCode === '+91') {
      if (phoneDigits.length !== 10) return 'Please enter a valid 10-digit mobile number.';
    } else if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      return 'Please enter a valid mobile number (7 to 15 digits).';
    }

    const dateError = validateStayDates();
    if (dateError) return dateError;

    const opalError = validateOpalStay(isOpal, formData.checkIn, formData.checkOut, packageType);
    if (opalError) return opalError;

    const guestsNum = Number(formData.guests);
    if (!Number.isInteger(guestsNum) || guestsNum < 1) {
      return 'Please enter a valid number of guests (at least 1).';
    }
    if (maxGuests && guestsNum > maxGuests) {
      if (isOpal && packageMaxGuests && baseCapacity && packageMaxGuests < baseCapacity) {
        return `This stay package accommodates a maximum of ${packageMaxGuests} guests.`;
      }
      return `Number of guests cannot exceed the villa capacity of ${baseCapacity}.`;
    }

    const infantsNum = Number(formData.infants === '' || formData.infants === null || formData.infants === undefined ? 0 : formData.infants);
    if (!Number.isInteger(infantsNum) || infantsNum < 0) {
      return 'Please enter a valid number of infants (0 or more).';
    }

    const totalAmountNum = formData.totalAmount === '' || formData.totalAmount === null || formData.totalAmount === undefined
      ? 0
      : Number(formData.totalAmount);
    if (!Number.isFinite(totalAmountNum) || totalAmountNum < 0) {
      return 'Please enter a valid total amount (0 or more). Leave it at 0 to use the server quote price.';
    }
    if (totalAmountNum > 10000000) {
      return 'Total amount is too large. Please enter an amount up to ₹1,00,00,000.';
    }

    const addr = formData.address || {};
    if ((addr.street || '').trim().length > 200) return 'Street address must be at most 200 characters.';
    if ((addr.city || '').trim().length > 100) return 'City must be at most 100 characters.';
    if ((addr.state || '').trim().length > 100) return 'State must be at most 100 characters.';
    if ((addr.country || '').trim().length > 100) return 'Country must be at most 100 characters.';
    if ((addr.zipCode || '').trim().length > 20) return 'Zip/Postal code must be at most 20 characters.';

    if (!PAYMENT_METHODS.includes(formData.paymentMethod)) {
      return 'Please select a valid payment method.';
    }
    if (formData.isPaid && !(formData.paymentId || '').trim()) {
      return 'Please enter the payment ID/reference for a paid booking.';
    }
    if ((formData.paymentId || '').trim().length > 100) {
      return 'Payment ID/Reference must be at most 100 characters.';
    }
    if ((formData.notes || '').trim().length > 1000) {
      return 'Additional notes must be at most 1000 characters.';
    }

    if (!availabilityChecked || !isAvailable) {
      return 'Please check villa availability before booking.';
    }
    if (quoteLoading) {
      return 'Please wait for the server price quote to finish loading.';
    }
    if (quoteError) {
      return 'Pricing is unavailable for these dates. Please retry loading the price.';
    }
    if (!quote) {
      return 'Please wait for the server price quote before booking.';
    }
    if (quote?.isAvailable === false) {
      return 'These dates appear unavailable for this villa. Please choose different dates.';
    }
    return '';
  };

  const buildPayload = () => {
    const checkInDate = formatDateForAPI(formData.checkIn);
    const checkOutDate = formatDateForAPI(formData.checkOut);
    const totalDays = Math.max(1, diffNights(formData.checkIn, formData.checkOut));
    const guestsNum = parseInt(formData.guests, 10) || 0;
    const infantsNum = parseInt(formData.infants, 10) || 0;
    const totalAmountNum = formData.totalAmount === '' || formData.totalAmount === null || formData.totalAmount === undefined
      ? 0
      : Math.round(Number(formData.totalAmount));
    const overrideAmount = amountEditedRef.current && totalAmountNum > 0 ? totalAmountNum : 0;
    const phoneDigits = String(formData.phone || '').replace(/\D/g, '');

    const payload = {
      villaId: formData.villaId,
      villaName: selectedVillaName,
      email: (formData.email || '').trim(),
      guestName: (formData.guestName || '').trim(),
      phone: `${formData.countryCode} ${phoneDigits}`.trim(),
      checkIn: checkInDate,
      checkOut: checkOutDate,
      checkInTime: formData.checkInTime,
      checkOutTime: formData.checkOutTime,
      guests: guestsNum,
      infants: infantsNum,
      totalDays,
      totalAmount: overrideAmount,
      address: {
        street: (formData.address?.street || '').trim(),
        city: (formData.address?.city || '').trim(),
        state: (formData.address?.state || '').trim(),
        country: (formData.address?.country || '').trim(),
        zipCode: (formData.address?.zipCode || '').trim()
      },
      paymentMethod: formData.paymentMethod,
      isPaid: Boolean(formData.isPaid),
      paymentId: formData.isPaid ? (formData.paymentId || '').trim() : '',
      notes: (formData.notes || '').trim()
    };
    if (isOpal) {
      payload.package = packageForQuote;
      payload.includeHorizonSuite = horizonForQuote;
    }
    return payload;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (submitting || submittingRef.current) return;

    setFormError('');

    const validationError = validateForm();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setShowConfirm(true);
  };

  const confirmSubmit = async () => {
    if (submitting || submittingRef.current) return;

    const payload = buildPayload();
    setShowConfirm(false);

    try {
      submittingRef.current = true;
      setSubmitting(true);

      const data = await api('/api/admin/manual-booking', { method: 'POST', body: payload });
      if (data && data.success === false) {
        throw new Error(data.error || data.message || 'Failed to create booking');
      }

      const bookingId = data?.booking?.id || data?.booking?._id;
      setSuccessMessage(
        `Booking created successfully for ${payload.guestName} (${payload.email}).${bookingId ? ` Booking ID: ${bookingId}` : ''}`
      );

      // Reset form
      amountEditedRef.current = false;
      availabilityFailedRef.current = false;
      setFormData(createInitialForm());
      setPackageType('standard_full');
      setIncludeHorizonSuite(false);

      setAvailabilityChecked(false);
      setIsAvailable(false);
      setAvailabilityError('');
      setBlockedDates([]);
      setBlockedRanges([]);
      setBlockedDatesError('');
      setSelectedVillaDetails(null);
      setOffers([]);
      setOffersError('');
      setQuote(null);
      setQuoteError('');
      setQuoteLoading(false);
      setFormError('');

      addToast('Booking created successfully!', 'success');

      if (successTimerRef.current) clearTimeout(successTimerRef.current);
      successTimerRef.current = setTimeout(() => {
        setSuccessMessage('');
      }, 8000);
    } catch (error) {
      const isSessionError = redirectIfUnauthorized(error);
      const message = isSessionError
        ? 'Your session has expired. Please sign in again.'
        : friendlyBookingError(error, 'Failed to create booking. Please try again.');
      setFormError(message);
      addToast(message, 'error');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const quoteBreakdown = quote?.breakdown || null;
  const quotePerNight = Array.isArray(quoteBreakdown?.perNight) ? quoteBreakdown.perNight : [];
  const weekdayNights = quotePerNight.filter((night) => !night.isWeekend);
  const weekendNights = quotePerNight.filter((night) => night.isWeekend);
  const weekdaySum = weekdayNights.reduce((sum, night) => sum + (Number(night.price) || 0), 0);
  const weekendSum = weekendNights.reduce((sum, night) => sum + (Number(night.price) || 0), 0);
  const quoteBase = Number(quoteBreakdown?.base) || 0;
  const quoteDiscountAmount = Number(quoteBreakdown?.discountAmount) || 0;
  const quoteOfferDiscountAmount = Number(quoteBreakdown?.offerDiscountAmount) || 0;
  const quoteOfferApplied = Number(quoteBreakdown?.offerDiscountAmount) > 0 || Boolean(quoteBreakdown?.offerApplied);
  const quoteDiscountRate = Number(quoteBreakdown?.discountRate) || 0;
  const quoteOriginalAccommodation = quoteBase + quoteDiscountAmount + quoteOfferDiscountAmount;

  const todayStr = todayISTString();
  const todayOfferAmount = selectedVillaName
    ? lowestOfferAmountForDate(offers, selectedVillaName, todayStr)
    : 0;
  const showTodayOffer = !isPromoPackage && todayOfferAmount > 0;
  const horizonExtra = isOpal ? 25000 : 0;

  const offerPriceForBase = (basePrice, includeHorizonExtra) => {
    if (!showTodayOffer || todayOfferAmount >= basePrice) return 0;
    return todayOfferAmount + (includeHorizonExtra ? horizonExtra : 0);
  };

  const opalTiers = [
    { label: 'Mon–Thu', price: 40000 },
    { label: 'Fri & Sun', price: 45000 },
    { label: 'Sat', price: 65000 }
  ];
  const weekdayBasePrice = isOpal ? 40000 : Number(selectedVillaDetails?.weekdayPrice || selectedVillaDetails?.price || 0);
  const weekendBasePrice = isOpal ? 65000 : Number(selectedVillaDetails?.weekendPrice || selectedVillaDetails?.weekdayPrice || selectedVillaDetails?.price || 0);
  const weekdayDisplayOriginal = weekdayBasePrice + (horizonSelected ? horizonExtra : 0);
  const weekendDisplayOriginal = weekendBasePrice + (horizonSelected ? horizonExtra : 0);
  const weekdayOfferPrice = offerPriceForBase(weekdayBasePrice, horizonSelected);
  const weekendOfferPrice = offerPriceForBase(weekendBasePrice, horizonSelected);

  const blockedTypeCounts = blockedRanges.reduce((acc, range) => {
    const key = range.type || 'blocked';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const hasBlockedLegend = blockedRanges.length > 0;

  const packageRateDisplay = packageType === 'midweek_couple_horizon'
    ? 60000
    : (packageType === 'midweek_couple_regular' || packageType === 'midweek_family' ? 35000 : 0);

  const submitDisabled = submitting || !availabilityChecked || !isAvailable || quoteLoading || Boolean(quoteError) || !quote || quote?.isAvailable === false;

  const stayNights = diffNights(formData.checkIn, formData.checkOut);
  const confirmPayload = showConfirm ? buildPayload() : null;
  const confirmUsesOverride = Boolean(confirmPayload && confirmPayload.totalAmount > 0);
  const confirmTotal = confirmPayload
    ? (confirmUsesOverride ? confirmPayload.totalAmount : Math.round(Number(quoteBreakdown?.total) || 0))
    : 0;
  const confirmAddress = confirmPayload?.address
    ? [confirmPayload.address.street, confirmPayload.address.city, confirmPayload.address.state, confirmPayload.address.zipCode, confirmPayload.address.country]
      .map((part) => (part || '').trim())
      .filter(Boolean)
      .join(', ')
    : '';

  const closeConfirm = () => {
    if (submittingRef.current) return;
    setShowConfirm(false);
    setTimeout(() => submitBtnRef.current?.focus(), 0);
  };

  if (loading && villas.length === 0) {
    return (
      <div className="flex justify-center items-center h-64" role="status" aria-label="Loading manual booking form">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-yellow-500"></div>
      </div>
    );
  }

  return (
    <div className="bg-white shadow-md rounded-lg p-4 sm:p-6 max-w-full overflow-x-hidden">
      <style>{`
        /* React datepicker override styles */
        .react-datepicker {
          font-family: inherit !important;
          border: 1px solid #D4AF37 !important;
          background-color: #1a1a1a !important;
          border-radius: 0.5rem !important;
          overflow: hidden !important;
          z-index: 1000 !important;
          color: #D4AF37 !important;
        }
        /* Mobile date picker position fixes */
        @media (max-width: 767px) {
          .react-datepicker-popper[data-placement^="top"] {
            margin-bottom: 10px !important;
          }
          .react-datepicker__triangle {
            display: none !important;
          }
          .react-datepicker-popper {
            position: fixed !important;
            bottom: auto !important;
            left: 50% !important;
            transform: translateX(-50%) !important;
            width: 90% !important;
            max-width: 320px !important;
          }
        }
        .react-datepicker__header {
          background-color: #111 !important;
          border-bottom: 1px solid #D4AF37 !important;
          padding-top: 10px !important;
          padding-bottom: 8px !important;
        }
        .react-datepicker__day-name {
          color: #D4AF37 !important;
          font-weight: 600 !important;
        }
        .react-datepicker__current-month,
        .react-datepicker-year-header {
          color: #D4AF37 !important;
          font-weight: bold !important;
        }
        .react-datepicker__day {
          color: #D4AF37 !important;
          border-radius: 50% !important;
        }
        .react-datepicker__day--outside-month {
          color: #D4AF37 !important;
          opacity: 0.5 !important;
        }
        .react-datepicker__day--disabled,
        .react-datepicker__day--excluded {
          color: #7a6a2b !important;
          opacity: 0.45 !important;
          cursor: not-allowed !important;
        }
        .react-datepicker__day:hover,
        .react-datepicker__month-text:hover,
        .react-datepicker__quarter-text:hover,
        .react-datepicker__year-text:hover {
          background-color: rgba(212, 175, 55, 0.2) !important;
          color: #D4AF37 !important;
        }
        .react-datepicker__day--selected,
        .react-datepicker__day--in-selecting-range,
        .react-datepicker__day--in-range {
          background-color: #D4AF37 !important;
          color: #000 !important;
          font-weight: bold !important;
        }
        .react-datepicker__day--today {
          border: 1px solid #D4AF37 !important;
          background-color: rgba(212, 175, 55, 0.1) !important;
          font-weight: bold !important;
        }
        .react-datepicker__day--blocked {
          background-color: #ffcccc !important;
          color: #cc0000 !important;
          text-decoration: line-through;
        }
        .blocked-date {
          background-color: #fee2e2 !important;
          color: #ef4444 !important;
          text-decoration: line-through !important;
        }
      `}</style>
      <h2 className="text-2xl font-bold mb-6">Create Manual Booking</h2>

      {successMessage && (
        <div role="status" aria-live="polite" className="mb-6 p-4 bg-green-50 border border-green-200 text-green-700 rounded-md flex items-start">
          <CheckCircleIcon className="h-5 w-5 mr-2 mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">{successMessage}</span>
        </div>
      )}

      {formError && (
        <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-md flex items-start">
          <ExclamationCircleIcon className="h-5 w-5 mr-2 mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate aria-busy={submitting}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Villa Selection Section */}
          <div className="lg:col-span-2 p-4 bg-gray-50 rounded-md border border-gray-200 mb-2">
            <h3 className="text-lg font-semibold mb-4 flex items-center">
              <HomeIcon className="h-5 w-5 mr-2 text-yellow-600" />
              Villa Selection
            </h3>

            {villasError && (
              <div role="alert" className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-md text-sm flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">{villasError}</span>
                <button
                  type="button"
                  onClick={fetchVillas}
                  disabled={loading}
                  className="px-3 py-1.5 text-sm font-medium rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {loading ? 'Retrying…' : 'Retry'}
                </button>
              </div>
            )}

            {!loading && !villasError && villas.length === 0 && (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-md text-sm">
                No villas are available right now. Please add a villa before creating a manual booking.
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="manualBookingVilla" className="block text-sm font-medium text-gray-700 mb-1">
                  Select Villa *
                </label>
                <select
                  id="manualBookingVilla"
                  name="villaId"
                  value={formData.villaId}
                  onChange={handleVillaSelect}
                  disabled={loading || villas.length === 0}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500 disabled:bg-gray-100"
                  required
                >
                  <option value="">-- Select a Villa --</option>
                  {villas.map((villa) => (
                    <option key={villa.id || villa._id} value={villa.id || villa._id}>
                      {villa.name}
                    </option>
                  ))}
                </select>
                {loading && villas.length > 0 && (
                  <p className="text-xs text-gray-500 mt-1" role="status">Refreshing villas…</p>
                )}
              </div>

              <div className="flex items-end">
                <div className="text-gray-700 w-full min-w-0">
                  {selectedVillaDetails && (
                    <div className="text-sm bg-white p-3 border border-gray-200 rounded-md space-y-1">
                      <p className="break-words"><span className="font-medium">Location:</span> {selectedVillaDetails.location}</p>
                      <p><span className="font-medium">Max guests:</span> {maxGuests || selectedVillaDetails.guests || '—'}</p>
                      <div className="flex flex-col space-y-1 mt-2">
                        <p className="font-medium text-yellow-700">Pricing:</p>
                        {isOpal ? (
                          isPromoPackage ? (
                            <p>
                              Selected package rate:{' '}
                              <span className="font-semibold text-green-700">₹{packageRateDisplay.toLocaleString('en-IN')}/night</span>
                            </p>
                          ) : (
                            <div className="space-y-0.5">
                              {opalTiers.map((tier) => {
                                const original = tier.price + (horizonSelected ? horizonExtra : 0);
                                const finalOffer = offerPriceForBase(tier.price, horizonSelected);
                                return (
                                  <p key={tier.label}>
                                    {tier.label}:{' '}
                                    {finalOffer > 0 ? (
                                      <>
                                        <span className="line-through text-gray-500">₹{original.toLocaleString('en-IN')}</span>{' '}
                                        <span className="text-green-600 font-semibold">₹{finalOffer.toLocaleString('en-IN')}</span>
                                      </>
                                    ) : (
                                      <>₹{original.toLocaleString('en-IN')}</>
                                    )}
                                    /night
                                  </p>
                                );
                              })}
                              {horizonSelected && packageType === 'standard_full' && (
                                <p className="text-gray-500">Includes Horizon Suite (+₹25,000/night, not discounted)</p>
                              )}
                            </div>
                          )
                        ) : (
                          <div className="space-y-0.5">
                            <p>
                              Weekday:{' '}
                              {weekdayOfferPrice > 0 ? (
                                <>
                                  <span className="line-through text-gray-500">₹{weekdayDisplayOriginal.toLocaleString('en-IN')}</span>{' '}
                                  <span className="text-green-600 font-semibold">₹{weekdayOfferPrice.toLocaleString('en-IN')}</span>
                                </>
                              ) : (
                                <>₹{weekdayDisplayOriginal.toLocaleString('en-IN')}</>
                              )}
                              /night
                            </p>
                            <p>
                              Weekend:{' '}
                              {weekendOfferPrice > 0 ? (
                                <>
                                  <span className="line-through text-gray-500">₹{weekendDisplayOriginal.toLocaleString('en-IN')}</span>{' '}
                                  <span className="text-green-600 font-semibold">₹{weekendOfferPrice.toLocaleString('en-IN')}</span>
                                </>
                              ) : (
                                <>₹{weekendDisplayOriginal.toLocaleString('en-IN')}</>
                              )}
                              /night
                            </p>
                          </div>
                        )}
                        {showTodayOffer && (
                          <p className="text-xs text-green-700">
                            Active offer price shown in green for today ({todayStr}); if it is lower it replaces the nightly rate. Final price is confirmed by the server quote for your dates.
                          </p>
                        )}
                        {offersLoading && (
                          <p className="text-xs text-gray-500" role="status">Checking active offers…</p>
                        )}
                        {offersError && (
                          <p className="text-xs text-red-600" role="alert">
                            {offersError}{' '}
                            <button
                              type="button"
                              onClick={() => setOffersRetry((n) => n + 1)}
                              className="underline font-medium"
                            >
                              Retry
                            </button>
                          </p>
                        )}
                        {!offersLoading && !offersError && !showTodayOffer && (
                          <p className="text-gray-500">Final price is confirmed by the server quote for your dates.</p>
                        )}
                      </div>
                      {villaDetailsError && (
                        <p className="text-xs text-red-600" role="alert">
                          {villaDetailsError}{' '}
                          <button
                            type="button"
                            onClick={() => fetchVillaDetails(formData.villaId)}
                            className="underline font-medium"
                          >
                            Retry
                          </button>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Opal Villa Packages / Horizon Suite */}
            {formData.villaId && isOpal && (
              <div className="mt-4 space-y-4 border border-yellow-300 bg-yellow-50/60 rounded-md p-4">
                <div>
                  <span className="block text-sm font-semibold text-gray-800 mb-2">
                    Select Stay Package (Opal Villa)
                  </span>
                  <div className="space-y-2">
                    {OPAL_PACKAGES.map((pkg) => (
                      <label
                        key={pkg.id}
                        htmlFor={`opalPackage-${pkg.id}`}
                        className={`block p-3 rounded-md border cursor-pointer transition-colors ${
                          packageType === pkg.id
                            ? 'border-yellow-600 bg-white ring-1 ring-yellow-500'
                            : 'border-gray-200 bg-white/70 hover:border-yellow-400'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              id={`opalPackage-${pkg.id}`}
                              name="opalPackage"
                              value={pkg.id}
                              checked={packageType === pkg.id}
                              onChange={() => handlePackageChange(pkg.id)}
                              className="h-4 w-4 accent-yellow-600"
                            />
                            <span className="text-sm font-semibold text-gray-900">{pkg.name}</span>
                          </div>
                          <span className="text-[11px] font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
                            {pkg.badge}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 mt-1 pl-6 break-words">{pkg.desc}</p>
                      </label>
                    ))}
                  </div>
                </div>

                {packageType === 'standard_full' && (
                  <div className="pt-2 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="includeHorizonSuite" className="text-sm text-gray-800">
                      <span className="font-semibold">Add Horizon Suite (+₹25,000 / night)</span>
                      <span className="block text-xs text-gray-500">Expands capacity to 12 guests. Add-on is not discounted.</span>
                    </label>
                    <input
                      type="checkbox"
                      id="includeHorizonSuite"
                      name="includeHorizonSuite"
                      checked={includeHorizonSuite}
                      onChange={(e) => handleHorizonToggle(e.target.checked)}
                      className="h-4 w-4 accent-yellow-600"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Dates Section */}
          <div className="lg:col-span-2 p-4 bg-gray-50 rounded-md border border-gray-200 mb-2">
            <h3 className="text-lg font-semibold mb-4 flex items-center">
              <CalendarIcon className="h-5 w-5 mr-2 text-yellow-600" />
              Booking Dates
            </h3>

            {blockedDatesError && (
              <div role="alert" className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md flex flex-wrap items-start justify-between gap-2">
                <div className="text-sm text-red-700 flex items-start min-w-0">
                  <ExclamationCircleIcon className="h-5 w-5 mr-2 mt-0.5 shrink-0" />
                  <span className="min-w-0 break-words">{blockedDatesError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => fetchBlockedDates(formData.villaId)}
                  disabled={blockedDatesLoading}
                  className="px-3 py-1.5 text-sm font-medium rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {blockedDatesLoading ? 'Retrying…' : 'Retry'}
                </button>
              </div>
            )}

            {blockedDatesLoading && !blockedDatesError && (
              <p className="mb-4 text-sm text-gray-600" role="status">Loading booked, blocked and held dates…</p>
            )}

            {hasBlockedLegend && (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-md flex items-start">
                <ExclamationCircleIcon className="h-5 w-5 mr-2 mt-0.5 text-amber-500 shrink-0" />
                <div className="text-sm text-amber-700 min-w-0">
                  <p className="font-medium">Blocked dates are shown in red in the calendar</p>
                  <p>These dates are already booked, blocked by an administrator, or temporarily on hold.</p>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs">
                    {blockedTypeCounts.booking > 0 && (
                      <span className="px-2 py-0.5 rounded bg-red-100 text-red-700">Booked: {blockedTypeCounts.booking}</span>
                    )}
                    {blockedTypeCounts.blocked > 0 && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">Admin blocked: {blockedTypeCounts.blocked}</span>
                    )}
                    {blockedTypeCounts.lock > 0 && (
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700">On hold: {blockedTypeCounts.lock}</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="min-w-0">
                <label htmlFor="manualCheckIn" className="block text-sm font-medium text-gray-700 mb-1">
                  Check-in Date *
                </label>
                <DatePicker
                  id="manualCheckIn"
                  selected={formData.checkIn}
                  onChange={date => handleDateChange(date, 'checkIn')}
                  selectsStart
                  startDate={formData.checkIn}
                  endDate={formData.checkOut}
                  minDate={minSelectableDate}
                  dateFormat="MMMM d, yyyy"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  required
                  filterDate={date => !isDateBlocked(date)}
                  highlightDates={blockedDates.length > 0 ? [{ dates: blockedDates, className: 'blocked-date' }] : []}
                  dayClassName={date =>
                    isDateBlocked(date) ? "text-red-500 bg-red-100 rounded" : undefined
                  }
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="manualCheckOut" className="block text-sm font-medium text-gray-700 mb-1">
                  Check-out Date *
                </label>
                <DatePicker
                  id="manualCheckOut"
                  selected={formData.checkOut}
                  onChange={date => handleDateChange(date, 'checkOut')}
                  selectsEnd
                  startDate={formData.checkIn}
                  endDate={formData.checkOut}
                  minDate={formData.checkIn || minSelectableDate}
                  dateFormat="MMMM d, yyyy"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  required
                  filterDate={date => !isDateBlocked(date)}
                  highlightDates={blockedDates.length > 0 ? [{ dates: blockedDates, className: 'blocked-date' }] : []}
                  dayClassName={date =>
                    isDateBlocked(date) ? "text-red-500 bg-red-100 rounded" : undefined
                  }
                />
              </div>

              <div className="flex items-end">
                <button
                  id="manualAvailabilityBtn"
                  type="button"
                  onClick={checkAvailability}
                  disabled={!formData.villaId || !formData.checkIn || !formData.checkOut || checkingAvailability || submitting}
                  className={`w-full py-2 px-4 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                    checkingAvailability
                      ? 'bg-blue-400 cursor-wait'
                      : availabilityChecked
                        ? isAvailable
                          ? 'bg-green-600 hover:bg-green-700 focus:ring-green-500'
                          : 'bg-red-600 hover:bg-red-700 focus:ring-red-500'
                        : 'bg-blue-600 hover:bg-blue-700 focus:ring-blue-500'
                  } ${!formData.villaId || !formData.checkIn || !formData.checkOut ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {checkingAvailability ? (
                    <span className="flex items-center justify-center">
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Checking...
                    </span>
                  ) : availabilityChecked ? (
                    isAvailable ? (
                      <span className="flex items-center justify-center">
                        <CheckCircleIcon className="h-5 w-5 mr-1" />
                        Available
                      </span>
                    ) : (
                      <span className="flex items-center justify-center">
                        <XCircleIcon className="h-5 w-5 mr-1" />
                        Not Available
                      </span>
                    )
                  ) : (
                    'Check Availability'
                  )}
                </button>
              </div>
            </div>

            {availabilityError && (
              <div role="alert" className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-md text-sm flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">{availabilityError}</span>
                <button
                  type="button"
                  onClick={checkAvailability}
                  disabled={checkingAvailability || submitting}
                  className="px-3 py-1.5 text-sm font-medium rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {checkingAvailability ? 'Checking…' : 'Retry'}
                </button>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-700" aria-live="polite">
              <span>
                Stay length:{' '}
                <strong>{formData.checkIn && formData.checkOut && stayNights > 0 ? `${stayNights} night${stayNights === 1 ? '' : 's'}` : '—'}</strong>
              </span>
              <span>
                Guests: <strong>{formData.guests || 0}</strong>
                {Number(formData.infants) > 0 ? ` (+${Number(formData.infants)} infant${Number(formData.infants) === 1 ? '' : 's'})` : ''}
              </span>
              <span>
                Check-in / Check-out: <strong>{formatTime12h(formData.checkInTime)} / {formatTime12h(formData.checkOutTime)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div>
                <label htmlFor="checkInTime" className="block text-sm font-medium text-gray-700 mb-1">
                  Check-in Time
                </label>
                <select
                  id="checkInTime"
                  name="checkInTime"
                  value={formData.checkInTime}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                >
                  {Array.from({ length: 24 }, (_, i) => {
                    const hour = i.toString().padStart(2, '0');
                    return `${hour}:00`;
                  }).map(time => (
                    <option key={time} value={time}>
                      {formatTime12h(time)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="checkOutTime" className="block text-sm font-medium text-gray-700 mb-1">
                  Check-out Time
                </label>
                <select
                  id="checkOutTime"
                  name="checkOutTime"
                  value={formData.checkOutTime}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                >
                  {Array.from({ length: 24 }, (_, i) => {
                    const hour = i.toString().padStart(2, '0');
                    return `${hour}:00`;
                  }).map(time => (
                    <option key={time} value={time}>
                      {formatTime12h(time)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Guest Information */}
          <div className="p-4 bg-gray-50 rounded-md border border-gray-200 mb-2">
            <h3 className="text-lg font-semibold mb-4 flex items-center">
              <UserIcon className="h-5 w-5 mr-2 text-yellow-600" />
              Guest Information
            </h3>

            <div className="space-y-4">
              <div>
                <label htmlFor="guestName" className="block text-sm font-medium text-gray-700 mb-1">
                  Guest Name *
                </label>
                <input
                  id="guestName"
                  type="text"
                  name="guestName"
                  value={formData.guestName}
                  onChange={handleInputChange}
                  maxLength={100}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  required
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                  Email *
                </label>
                <div className="flex items-center">
                  <EnvelopeIcon className="h-5 w-5 text-gray-400 mr-2 shrink-0" />
                  <input
                    id="email"
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    maxLength={100}
                    className="w-full min-w-0 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
                  Mobile Number *
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="countryCode"
                    name="countryCode"
                    aria-label="Country code"
                    value={formData.countryCode}
                    onChange={handleInputChange}
                    className="w-28 sm:w-40 shrink-0 px-2 py-2 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  >
                    {countryCodes.map(({ code, name, flag }) => (
                      <option key={code} value={code}>{flag} {code} · {name}</option>
                    ))}
                  </select>
                  <div className="flex items-center flex-1 min-w-0">
                    <PhoneIcon className="h-5 w-5 text-gray-400 mr-2 shrink-0" />
                    <input
                      id="phone"
                      type="tel"
                      inputMode="tel"
                      name="phone"
                      value={formData.phone}
                      onChange={handleInputChange}
                      maxLength={15}
                      autoComplete="tel-national"
                      className="w-full min-w-0 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                      required
                    />
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  {formData.countryCode === '+91' ? 'Enter a 10-digit Indian mobile number.' : 'Enter 7 to 15 digits.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="min-w-0">
                  <label htmlFor="guests" className="block text-sm font-medium text-gray-700 mb-1">
                    Number of Guests *
                  </label>
                  <input
                    id="guests"
                    type="number"
                    name="guests"
                    value={formData.guests}
                    onChange={handleInputChange}
                    min="1"
                    step="1"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                    required
                  />
                  {maxGuests && (
                    <p className="text-xs text-gray-500 mt-1">Max {maxGuests} guest{maxGuests === 1 ? '' : 's'}</p>
                  )}
                </div>

                <div className="min-w-0">
                  <label htmlFor="infants" className="block text-sm font-medium text-gray-700 mb-1">
                    Infants (under 2 years)
                  </label>
                  <input
                    id="infants"
                    type="number"
                    name="infants"
                    value={formData.infants}
                    onChange={handleInputChange}
                    min="0"
                    step="1"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Address Information */}
          <div className="p-4 bg-gray-50 rounded-md border border-gray-200 mb-2">
            <h3 className="text-lg font-semibold mb-4 flex items-center">
              <MapPinIcon className="h-5 w-5 mr-2 text-yellow-600" />
              Guest Address
            </h3>

            <div className="space-y-4">
              <div>
                <label htmlFor="addressStreet" className="block text-sm font-medium text-gray-700 mb-1">
                  Street Address
                </label>
                <input
                  id="addressStreet"
                  type="text"
                  name="address.street"
                  value={formData.address.street}
                  onChange={handleInputChange}
                  maxLength={200}
                  autoComplete="street-address"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="min-w-0">
                  <label htmlFor="addressCity" className="block text-sm font-medium text-gray-700 mb-1">
                    City
                  </label>
                  <input
                    id="addressCity"
                    type="text"
                    name="address.city"
                    value={formData.address.city}
                    onChange={handleInputChange}
                    maxLength={100}
                    autoComplete="address-level2"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  />
                </div>

                <div className="min-w-0">
                  <label htmlFor="addressState" className="block text-sm font-medium text-gray-700 mb-1">
                    State
                  </label>
                  <input
                    id="addressState"
                    type="text"
                    name="address.state"
                    value={formData.address.state}
                    onChange={handleInputChange}
                    maxLength={100}
                    autoComplete="address-level1"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="min-w-0">
                  <label htmlFor="addressZipCode" className="block text-sm font-medium text-gray-700 mb-1">
                    Zip/Postal Code
                  </label>
                  <input
                    id="addressZipCode"
                    type="text"
                    name="address.zipCode"
                    value={formData.address.zipCode}
                    onChange={handleInputChange}
                    maxLength={20}
                    autoComplete="postal-code"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  />
                </div>

                <div className="min-w-0">
                  <label htmlFor="addressCountry" className="block text-sm font-medium text-gray-700 mb-1">
                    Country
                  </label>
                  <input
                    id="addressCountry"
                    type="text"
                    name="address.country"
                    value={formData.address.country}
                    onChange={handleInputChange}
                    maxLength={100}
                    autoComplete="country-name"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Payment Information */}
          <div className="p-4 bg-gray-50 rounded-md border border-gray-200 mb-2">
            <h3 className="text-lg font-semibold mb-4 flex items-center">
              <CurrencyRupeeIcon className="h-5 w-5 mr-2 text-yellow-600" />
              Payment Information
            </h3>

            {/* Show server-quoted price breakdown */}
            {formData.checkIn && formData.checkOut && formData.villaId && (
              <div className="mb-4 p-3 bg-blue-50 border border-blue-100 rounded-md">
                <h4 className="font-medium text-blue-800 mb-2">Price Breakdown</h4>
                {quoteLoading && (
                  <p className="text-sm text-blue-700" role="status">Loading price…</p>
                )}
                {quoteError && !quoteLoading && (
                  <div role="alert" className="text-sm text-red-700 flex flex-wrap items-center gap-2">
                    <span className="min-w-0 break-words">{quoteError}</span>
                    <button
                      type="button"
                      onClick={() => setQuoteRetry((n) => n + 1)}
                      className="text-xs font-semibold px-2 py-1 rounded bg-red-600 text-white hover:bg-red-700"
                    >
                      Retry
                    </button>
                  </div>
                )}
                {quoteBreakdown && !quoteLoading && (
                  <div className="space-y-1 text-sm">
                    {isOpal && (
                      <div className="flex justify-between gap-2">
                        <span>Package</span>
                        <span className="text-right">{selectedPackageInfo?.name}{horizonSelected && packageType === 'standard_full' ? ' + Horizon Suite' : ''}</span>
                      </div>
                    )}
                    {weekdayNights.length > 0 && (
                      <div className="flex justify-between gap-2">
                        <span>Weekday nights ({weekdayNights.length})</span>
                        <span>₹{weekdaySum.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {weekendNights.length > 0 && (
                      <div className="flex justify-between gap-2">
                        <span>Weekend nights ({weekendNights.length})</span>
                        <span>₹{weekendSum.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {quoteDiscountAmount > 0 && (
                      <div className="flex justify-between gap-2 text-green-700">
                        <span>Length-of-stay discount{quoteDiscountRate > 0 ? ` (${Math.round(quoteDiscountRate * 100)}%)` : ''}</span>
                        <span>-₹{quoteDiscountAmount.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between gap-2 items-baseline">
                      <span>Base Price</span>
                      {quoteOfferDiscountAmount > 0 ? (
                        <span className="text-right">
                          <span className="line-through text-gray-500 mr-2">₹{quoteOriginalAccommodation.toLocaleString('en-IN')}</span>
                          <span className="text-green-700 font-semibold">₹{quoteBase.toLocaleString('en-IN')}</span>
                        </span>
                      ) : (
                        <span>₹{quoteBase.toLocaleString('en-IN')}</span>
                      )}
                    </div>
                    {quoteOfferApplied && (
                      <>
                        <div className="flex justify-between gap-2 text-green-700">
                          <span>Offer discount applied</span>
                          <span>₹{quoteOfferDiscountAmount.toLocaleString('en-IN')} saved</span>
                        </div>
                        <p className="text-green-700 text-xs">Offer price applied — the green price is your final nightly rate.</p>
                      </>
                    )}
                    <div className="flex justify-between gap-2">
                      <span>Service Fee (5%)</span>
                      <span>₹{Number(quoteBreakdown.serviceFee || 0).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Taxes (18%)</span>
                      <span>₹{Number(quoteBreakdown.gstAmount || 0).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between gap-2 pt-1 border-t border-blue-200 font-medium text-blue-800">
                      <span>Quote Total</span>
                      <span>₹{Number(quoteBreakdown.total || 0).toLocaleString('en-IN')}</span>
                    </div>
                    {quote?.isAvailable === false && (
                      <p className="text-red-700 pt-1" role="alert">These dates appear unavailable for this villa. Please check availability below before booking.</p>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label htmlFor="totalAmount" className="block text-sm font-medium text-gray-700 mb-1">
                  Total Amount (₹)
                </label>
                <input
                  id="totalAmount"
                  type="number"
                  name="totalAmount"
                  value={formData.totalAmount}
                  onChange={(e) => { amountEditedRef.current = true; handleInputChange(e); }}
                  min="0"
                  max="10000000"
                  step="1"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Prefilled from the server quote. You may edit it to record a negotiated amount — a positive amount is recorded as the booking total, or clear it / enter 0 to use the server quote price.
                </p>
                {quoteBreakdown && amountEditedRef.current && Math.round(Number(formData.totalAmount) || 0) > 0 && Math.round(Number(formData.totalAmount) || 0) !== Math.round(Number(quoteBreakdown.total) || 0) && (
                  <p className="text-xs text-amber-700 mt-1">
                    Negotiated amount override: ₹{Math.round(Number(formData.totalAmount) || 0).toLocaleString('en-IN')} (server quote: ₹{Number(quoteBreakdown.total || 0).toLocaleString('en-IN')})
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="paymentMethod" className="block text-sm font-medium text-gray-700 mb-1">
                  Payment Method
                </label>
                <select
                  id="paymentMethod"
                  name="paymentMethod"
                  value={formData.paymentMethod}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>{method}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="isPaid"
                  name="isPaid"
                  checked={formData.isPaid}
                  onChange={handleCheckboxChange}
                  className="h-4 w-4 text-yellow-600 focus:ring-yellow-500 border-gray-300 rounded"
                />
                <label htmlFor="isPaid" className="ml-2 block text-sm text-gray-700">
                  Mark as Paid
                </label>
              </div>

              {formData.isPaid && (
                <div>
                  <label htmlFor="paymentId" className="block text-sm font-medium text-gray-700 mb-1">
                    Payment ID/Reference *
                  </label>
                  <input
                    id="paymentId"
                    type="text"
                    name="paymentId"
                    value={formData.paymentId}
                    onChange={handleInputChange}
                    maxLength={100}
                    autoComplete="off"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                    placeholder="Transaction ID or reference number"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">Stored privately with the booking details.</p>
                </div>
              )}
            </div>
          </div>

          {/* Additional Notes */}
          <div className="lg:col-span-2 p-4 bg-gray-50 rounded-md border border-gray-200 mb-6">
            <h3 className="text-lg font-semibold mb-4"><label htmlFor="notes">Additional Notes</label></h3>
            <textarea
              id="notes"
              name="notes"
              value={formData.notes}
              onChange={handleInputChange}
              maxLength={1000}
              rows="3"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
              placeholder="Any special requests or additional information..."
            ></textarea>
            <p className="text-xs text-gray-500 mt-1">Stored privately with the booking details. Max 1000 characters.</p>
          </div>
        </div>

        {/* Submit Button */}
        <div className="mt-6">
          <button
            id="manualBookingSubmit"
            ref={submitBtnRef}
            type="submit"
            aria-haspopup="dialog"
            disabled={submitDisabled}
            className={`w-full py-3 px-4 rounded-md text-white font-medium ${
              submitting
                ? 'bg-yellow-400 cursor-wait'
                : submitDisabled
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-yellow-600 hover:bg-yellow-700'
            }`}
          >
            {submitting ? (
              <span className="flex items-center justify-center">
                <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Creating Booking...
              </span>
            ) : 'Create Booking'}
          </button>

          {!availabilityChecked && !quoteLoading && (
            <p className="text-sm text-gray-600 mt-2 text-center">
              Please check villa availability before creating a booking
            </p>
          )}

          {quoteLoading && (
            <p className="text-sm text-gray-600 mt-2 text-center" role="status">
              Loading the server price before booking can continue…
            </p>
          )}

          {availabilityChecked && !isAvailable && (
            <p className="text-sm text-red-600 mt-2 text-center">
              Villa is not available for the selected dates. Please choose different dates.
            </p>
          )}

          {availabilityChecked && isAvailable && !quoteLoading && Boolean(quoteError) && (
            <p className="text-sm text-red-600 mt-2 text-center">
              Please retry loading the server price before creating a booking.
            </p>
          )}

          {availabilityChecked && isAvailable && !quoteLoading && !quoteError && quote?.isAvailable === false && (
            <p className="text-sm text-red-600 mt-2 text-center">
              These dates appear unavailable for this villa. Please choose different dates.
            </p>
          )}

          {availabilityChecked && isAvailable && quote && quote.isAvailable !== false && !quoteLoading && !quoteError && submitting && (
            <p className="text-sm text-gray-600 mt-2 text-center" role="status">
              Saving your booking… Please do not close this page.
            </p>
          )}
        </div>
      </form>

      {showConfirm && confirmPayload && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onClick={(e) => { if (e.target === e.currentTarget) closeConfirm(); }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="manualBookingConfirmTitle"
            className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6"
          >
            <h3 id="manualBookingConfirmTitle" className="text-lg font-bold text-gray-900 mb-3">
              Confirm Manual Booking
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Please review the details below. Confirming will create the booking and send the confirmation email.
            </p>
            <dl className="space-y-2 text-sm">
              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3">
                <dt className="text-gray-500 shrink-0">Villa</dt>
                <dd className="font-medium text-gray-900 text-left sm:text-right break-words">{confirmPayload.villaName || selectedVillaName || '—'}</dd>
              </div>
              {isOpal && (
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500">Package</dt>
                  <dd className="font-medium text-gray-900 text-right break-words">
                    {selectedPackageInfo?.name}{horizonSelected && packageType === 'standard_full' ? ' + Horizon Suite' : ''}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Guest</dt>
                <dd className="font-medium text-gray-900 text-right break-words">{confirmPayload.guestName}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Email</dt>
                <dd className="font-medium text-gray-900 text-right break-words">{confirmPayload.email}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Phone</dt>
                <dd className="font-medium text-gray-900 text-right break-words">{confirmPayload.phone}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Dates</dt>
                <dd className="font-medium text-gray-900 text-right">
                  {formatDisplayDate(confirmPayload.checkIn)} → {formatDisplayDate(confirmPayload.checkOut)} ({confirmPayload.totalDays} night{confirmPayload.totalDays === 1 ? '' : 's'})
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Times</dt>
                <dd className="font-medium text-gray-900 text-right">
                  {formatTime12h(confirmPayload.checkInTime)} → {formatTime12h(confirmPayload.checkOutTime)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Guests / Infants</dt>
                <dd className="font-medium text-gray-900 text-right">{confirmPayload.guests} / {confirmPayload.infants}</dd>
              </div>
              {confirmAddress && (
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500 shrink-0">Address</dt>
                  <dd className="font-medium text-gray-900 text-right break-words">{confirmAddress}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Payment</dt>
                <dd className="font-medium text-gray-900 text-right">
                  {confirmPayload.paymentMethod} — {confirmPayload.isPaid ? 'Paid' : 'Not paid'}
                </dd>
              </div>
              <div className="flex justify-between gap-3 pt-2 border-t border-gray-200">
                <dt className="font-semibold text-gray-900">
                  Total{confirmUsesOverride ? ' (negotiated override)' : ' (server quote)'}
                </dt>
                <dd className="font-bold text-gray-900 text-right">₹{Number(confirmTotal).toLocaleString('en-IN')}</dd>
              </div>
            </dl>
            {confirmPayload.notes && (
              <div className="mt-3 p-3 bg-gray-50 rounded-md text-xs text-gray-600 break-words">
                <span className="font-medium text-gray-700">Notes:</span> {confirmPayload.notes}
              </div>
            )}
            <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                id="manualBookingCancelBtn"
                type="button"
                onClick={closeConfirm}
                disabled={submitting}
                autoFocus
                className="w-full sm:w-auto px-4 py-2 rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-yellow-500 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                id="manualBookingConfirmBtn"
                type="button"
                onClick={confirmSubmit}
                disabled={submitting}
                className="w-full sm:w-auto px-4 py-2 rounded-md bg-yellow-600 text-white font-medium hover:bg-yellow-700 focus:outline-none focus:ring-2 focus:ring-yellow-500 disabled:opacity-50"
              >
                Confirm Booking
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManualBooking;
