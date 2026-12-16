import React, { useState, useEffect, useRef } from 'react';
import { useServerStatus } from '../context/ServerStatusContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { Calendar, MapPin, Users, CheckCircle, Clock, AlertCircle, CreditCard, Home } from 'lucide-react';
import PaginationControls from '../components/PaginationControls';
import { useVillaCoverMap, coverForName, storageThumbUrl } from '../utils/villaImageUtils';
import { formatTime12h as formatTimeFor12Hour } from '../utils/time';

// Import villa images from src/assets for Vite asset hashing
import AP1 from "../assets/villas/AmrithPalace/AP8.jpg"
import EC1 from "../assets/villas/eastcoastvilla/EC1.jpg"
import anandvilla1 from "../assets/villas/empireanandvillasamudra/anandvilla1.jpg"
import RW1 from "../assets/villas/ramwatervilla/RW1.jpg"
import LAV1 from "../assets/villas/LavishVilla 1/lvone18.jpg"
import LAV2 from "../assets/villas/LavishVilla 2/lvtwo22.jpg"
import LAV3  from "../assets/villas/LavishVilla 3/lvthree5.jpg"
import OPAL5 from "../assets/villas/opal/opal5.jpg"
import HERMES1 from "../assets/villas/hermesvilla/hermes1.jpg"
import RAMNEW1 from "../assets/villas/ramnewwatervilla/ramnew1.jpg"
import ROOFTOP1 from "../assets/villas/rooftopvilla/rooftop1.jpg"

// Villa image mapping for each villa type
const villaImageMap = {
  "Amrith Palace": AP1,
  "East Coast Villa": EC1,
  "Empire Anand Villa Samudra": anandvilla1,
  "Ram Water Villa": RW1,
  "Lavish Villa I": LAV1,
  "Lavish Villa II": LAV2,
  "Lavish Villa III": LAV3,
  "Opal Villa": OPAL5,
  "Opal": OPAL5,
  "Hermes Villa 4Bhk": HERMES1,
  "Ram New Water Villa 5Bhk": RAMNEW1,
  "Rooftop Villa 2Bhk": ROOFTOP1,
  "default": AP1  // Default image if no match found
};

// Helper function to find the appropriate villa image
const getVillaImage = (villaName) => {
  if (!villaName) return "/placeholder.svg";
  
  // Direct match
  if (villaImageMap[villaName]) {
    return villaImageMap[villaName];
  }
  
  // Case insensitive partial match
  const lowerName = villaName.toLowerCase();
  if (lowerName.includes('hermes')) {
    return villaImageMap["Hermes Villa 4Bhk"];
  } else if (lowerName.includes('rooftop')) {
    return villaImageMap["Rooftop Villa 2Bhk"];
  } else if (lowerName.includes('ram new') || lowerName.includes('new ram') || lowerName.includes('ramnew')) {
    return villaImageMap["Ram New Water Villa 5Bhk"];
  } else if (lowerName.includes('opal')) {
    return villaImageMap["Opal Villa"];
  } else if (lowerName.includes('amrith') || lowerName.includes('palace')) {
    return villaImageMap["Amrith Palace"];
  } else if (lowerName.includes('east') || lowerName.includes('coast')) {
    return villaImageMap["East Coast Villa"];
  } else if (lowerName.includes('empire') || lowerName.includes('anand') || lowerName.includes('samudra')) {
    return villaImageMap["Empire Anand Villa Samudra"];
  } else if (lowerName.includes('ram') || lowerName.includes('water')) {
    return villaImageMap["Ram Water Villa"];
  } else if (lowerName.includes('lavish') && lowerName.includes('iii')) {
    return villaImageMap["Lavish Villa III"];
  } else if (lowerName.includes('lavish') && lowerName.includes('ii')) {
    return villaImageMap["Lavish Villa II"];
  } else if (lowerName.includes('lavish') && lowerName.includes('i')) {
    return villaImageMap["Lavish Villa I"];
  }
  
  return "/placeholder.svg";
};

const MyBookings = () => {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const VALID_FILTERS = ['all', 'confirmed', 'pending', 'cancelled', 'completed', 'expired'];
  const [activeFilter, setActiveFilter] = useState(
    VALID_FILTERS.includes(searchParams.get('status')) ? searchParams.get('status') : 'all'
  );
  const [page, setPage] = useState(Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1));
  const PAGE_SIZE = 5;
  const [pagination, setPagination] = useState({ page: 1, pageSize: PAGE_SIZE, total: 0, hasMore: false });
  const navigate = useNavigate();
  const { authToken, logout, loggingOutRef } = useAuth();
  const coverMap = useVillaCoverMap();
  const coverSrc = (name, useThumb = false) => {
    const c = coverForName(coverMap, name);
    if (!c) return getVillaImage(name);
    return useThumb ? storageThumbUrl(c) : c;
  };

  useEffect(() => {
    // Check for authentication. An intentional logout must not bounce to
    // /sign-in here: Navbar's logout flow navigates to /home right after,
    // and this passive effect would otherwise push /sign-in last.
    if (!authToken && !loggingOutRef.current) {
      navigate('/sign-in');
      return;
    }
    if (authToken) fetchBookings();
  }, [authToken, navigate, page, activeFilter]);

  // URL mirrors tab + page so refresh/back/forward restore the same view.
  useEffect(() => {
    const params = {};
    if (activeFilter !== 'all') params.status = activeFilter;
    if (page > 1) params.page = String(page);
    if (searchParams.toString() !== new URLSearchParams(params).toString()) {
      setSearchParams(params); // push: Back/Forward walk tabs and pages
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilter, page]);

  useEffect(() => {
    const urlStatus = searchParams.get('status');
    const urlFilter = VALID_FILTERS.includes(urlStatus) ? urlStatus : 'all';
    const urlPage = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
    if (urlFilter !== activeFilter) setActiveFilter(urlFilter);
    if (urlPage !== page) setPage(urlPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // When the server comes back after an outage, automatically refetch if
  // this page is sitting on the error panel — no manual Retry tap needed
  // (the Retry button remains as a fallback).
  const { isServerDown } = useServerStatus();
  const wasServerDownRef = useRef(false);
  useEffect(() => {
    if (isServerDown) {
      wasServerDownRef.current = true;
      return;
    }
    if (wasServerDownRef.current) {
      wasServerDownRef.current = false;
      if (error) fetchBookings();
    }
    // fetchBookings reads the latest filter/page from state via closure at
    // flip time; re-running only on the down->up transition is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isServerDown]);

  const bookingsRef = useRef([]);
  const fetchSeqRef = useRef(0);

  const fetchBookings = async () => {
    const seq = ++fetchSeqRef.current;
    if (bookingsRef.current.length === 0) setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('authToken');

      if (!token) {
        throw new Error('No authentication token found. Please log in again.');
      }

      const statusQuery = activeFilter && activeFilter !== 'all' ? `&status=${encodeURIComponent(activeFilter)}` : '';
      const response = await fetch(`${API_BASE_URL}/api/bookings/my?page=${page}&pageSize=${PAGE_SIZE}${statusQuery}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (seq !== fetchSeqRef.current) return; // stale response; a newer fetch owns the UI

      if (!response.ok) {
        if (response.status === 401) {
          // Full logout (storage + AuthContext state). Clearing storage alone
          // left the in-memory session "authenticated" and bounced back here.
          await logout();
          navigate('/sign-in', { state: { from: '/my-bookings' }, replace: true });
          return;
        }
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to fetch bookings');
      }

      const data = await response.json();
      if (seq !== fetchSeqRef.current) return;
      const allBookings = data.bookings || [];
      const meta = data.pagination || { page, pageSize: PAGE_SIZE, total: allBookings.length, hasMore: false };
      // A direct link (or a shrinking list) can point past the last page. The
      // server answers with an empty page but a real total, which used to show
      // "No bookings found" beside "Page 99 of 2". Clamp and refetch instead.
      const totalPages = Math.max(1, Math.ceil((Number(meta.total) || 0) / (Number(meta.pageSize) || PAGE_SIZE)));
      if ((Number(meta.total) || 0) > 0 && page > totalPages) {
        setPage(totalPages);
        return;
      }
      if ((Number(meta.total) || 0) === 0 && page > 1) {
        setPage(1);
        return;
      }
      bookingsRef.current = allBookings;
      setBookings(allBookings);
      setPagination(meta);
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setError(err instanceof TypeError
        ? "Cannot reach the server. Please check your connection and try again."
        : err.message);
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  };

  // New function to filter bookings
  const filterBookings = (filterType) => {
    setActiveFilter(filterType);
    // The backend filters by status, so every tab covers the full booking
    // history. Reset to page 1 when the tab changes.
    setPage(1);
  };

  // Stay dates are stored date-only at UTC midnight; render them in UTC so
  // guests west of Greenwich don't see the previous day.
  const formatDate = (dateString) => {
    if (!dateString) return "Not specified";
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return "Not specified";
    const options = { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' };
    return d.toLocaleDateString(undefined, options);
  };

  // Booking address lives inside userDetails (possibly as a JSON string).
  // Returns a single display line, or '' when the booking has no address.
  const resolveBookingAddress = (booking) => {
    let details = booking?.userDetails;
    if (typeof details === 'string') {
      try { details = JSON.parse(details); } catch { details = null; }
    }
    let address = details?.address;
    if (typeof address === 'string') {
      try { address = JSON.parse(address); } catch { address = { street: address }; }
    }
    if (!address || typeof address !== 'object') return '';
    return [address.street, address.city, address.state, address.country, address.zipCode].filter(Boolean).join(', ');
  };

  // Short, human-friendly booking reference. The full ID stays available in
  // the tooltip so support can identify a booking without exposing a wall of
  // UUID text on a card.
  const getBookingRef = (booking) => {
    const raw = String(booking?.id ?? booking?._id ?? '');
    return raw.replace(/[^a-z0-9]/gi, '').slice(-8).toUpperCase() || '—';
  };

  // Get status badge color based on booking status
  const getStatusBadge = (status) => {
    switch(status) {
      case 'confirmed':
        return 'bg-emerald-100 text-emerald-700';
      case 'pending':
        return 'bg-amber-100 text-amber-700';
      case 'cancelled':
        return 'bg-red-100 text-red-700';
      case 'completed':
        return 'bg-blue-100 text-blue-700';
      case 'expired':
        return 'bg-orange-100 text-orange-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };
  
  // Get status icon based on booking status
  const getStatusIcon = (status) => {
    switch(status) {
      case 'confirmed':
        return <CheckCircle className="w-4 h-4 text-emerald-600" />;
      case 'pending':
        return <Clock className="w-4 h-4 text-amber-600" />;
      case 'cancelled':
        return <AlertCircle className="w-4 h-4 text-red-600" />;
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-blue-600" />;
      case 'expired':
        return <Clock className="w-4 h-4 text-orange-600" />;
      default:
        return <Clock className="w-4 h-4 text-gray-600" />;
    }
  };

  // Enhanced loading state with more feedback
  if (loading) {
    return (
      <div className="min-h-screen pt-28 flex flex-col items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-16 w-16 border-4 border-yellow-500 border-t-transparent mb-4"></div>
        <p className="text-yellow-600">Loading your booking details...</p>
      </div>
    );
  }

  // Enhanced error state with retry button
  if (error && bookings.length === 0) {
    return (
      <div className="min-h-screen pt-28 px-4 md:px-16 lg:px-24 xl:px-32 bg-gray-50">
        <div className="bg-white border border-red-200 p-6 rounded-xl text-gray-800 shadow-lg">
          <h2 className="text-2xl font-bold mb-4 text-red-600">Error Loading Bookings</h2>
          <p className="mb-4 text-gray-600">{error}</p>
          <div className="flex flex-col sm:flex-row gap-4">
            <button 
              onClick={fetchBookings} 
              className="bg-yellow-600 text-white px-6 py-2 rounded hover:bg-yellow-700 transition-colors duration-300"
            >
              Retry
            </button>
            <button 
              onClick={() => navigate('/')} 
              className="bg-transparent border border-yellow-500 text-yellow-600 px-6 py-2 rounded hover:bg-yellow-50 transition-colors duration-300"
            >
              Go to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-28 px-4 md:px-16 lg:px-24 xl:px-32 pb-16 bg-gray-50 relative">
      {/* Light pattern overlay */}
      <div className="absolute top-0 right-0 w-full h-full bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCIgdmlld0JveD0iMCAwIDYwIDYwIj48cGF0aCBkPSJNMzAgNTIuNWwtNS01LTUtNSAxMC0xMCAxMCAxMC01IDV6IiBmaWxsPSIjMEYxNzJBIiBmaWxsLW9wYWNpdHk9IjAuMDUiLz48L3N2Zz4=')] opacity-20 pointer-events-none"></div>
      
      <div className="relative z-10">
        <div className="flex flex-col items-start text-left mb-5">
          <h1 className="font-playfair text-3xl md:text-4xl lg:text-5xl text-gray-800 leading-tight">My Bookings</h1>
          <p className="text-gray-600 mt-2 md:text-lg">View and manage your luxury villa experiences</p>
        </div>

        {/* Filter buttons - NEW SECTION */}
        <div className="mb-6 bg-white p-3 rounded-lg shadow-sm flex flex-wrap gap-2 border border-gray-200">
          <button
            type="button" aria-pressed={activeFilter === 'all'}
            onClick={() => filterBookings('all')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 ${
              activeFilter === 'all' 
                ? 'bg-yellow-100 text-yellow-800 border border-yellow-200' 
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            All Bookings
          </button>
          
          <button
            type="button" aria-pressed={activeFilter === 'confirmed'}
            onClick={() => filterBookings('confirmed')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
              activeFilter === 'confirmed' 
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' 
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            <CheckCircle className="w-4 h-4" /> Confirmed
          </button>
          
          <button
            type="button" aria-pressed={activeFilter === 'pending'}
            onClick={() => filterBookings('pending')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
              activeFilter === 'pending'
                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            <Clock className="w-4 h-4" /> Pending
          </button>
          
          <button
            type="button" aria-pressed={activeFilter === 'cancelled'}
            onClick={() => filterBookings('cancelled')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
              activeFilter === 'cancelled'
                ? 'bg-red-100 text-red-800 border border-red-200'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            <AlertCircle className="w-4 h-4" /> Cancelled
          </button>
          
                    <button
            type="button" aria-pressed={activeFilter === 'completed'}
            onClick={() => filterBookings('completed')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
              activeFilter === 'completed' 
                ? 'bg-blue-100 text-blue-800 border border-blue-200' 
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            <CheckCircle className="w-4 h-4" /> Completed
          </button>
          
          <button
            type="button" aria-pressed={activeFilter === 'expired'}
            onClick={() => filterBookings('expired')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
              activeFilter === 'expired' 
                ? 'bg-orange-100 text-orange-800 border border-orange-200' 
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            <Clock className="w-4 h-4" /> Expired
          </button>
        </div>

        {error && bookings.length > 0 && (
          <div className="mb-6 bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm flex flex-wrap items-center justify-between gap-3" role="alert">
            <span>{error}</span>
            <button type="button" onClick={fetchBookings} className="font-semibold underline underline-offset-2 hover:text-amber-900">Retry</button>
          </div>
        )}

        {/* Message when no bookings match the filter */}
        {bookings.length === 0 && !loading ? (
          <div className="bg-white border border-gray-200 p-8 rounded-xl shadow-lg text-center">
            <div className="w-20 h-20 mx-auto bg-gray-100 rounded-full flex items-center justify-center mb-6">
              <Calendar className="h-10 w-10 text-yellow-600" />
            </div>
            <h2 className="text-2xl font-medium mb-4 text-gray-800">
              {activeFilter === 'all' ? 'No bookings found' : `No ${activeFilter} bookings found`}
            </h2>
            <p className="text-gray-600 mb-6">
              {activeFilter === 'all'
                ? "You haven't made any bookings yet."
                : `You don't have any bookings with ${activeFilter} status.`}
            </p>
            <button
              onClick={() => (activeFilter === 'all' ? navigate('/') : filterBookings('all'))}
              className="bg-yellow-600 hover:bg-yellow-700 text-white px-6 py-2 rounded-lg transition duration-300"
            >
              {activeFilter === 'all' ? 'Browse Villas' : 'Show All Bookings'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8">
            {bookings.map((booking) => (
              <div key={booking.id ?? booking._id} className="bg-white rounded-xl overflow-hidden shadow-md border border-gray-200 hover:shadow-lg transition duration-300">
                <div className="md:flex">
                  {/* Villa Image */}
                  <div className="md:w-1/3 h-72 md:h-auto relative overflow-hidden">
                    <img
                      src={coverSrc(booking.villaName, true)}
                      alt={booking.villaName || 'Villa'}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-500 hover:scale-110"
                      onError={(e) => {
                        if (e.currentTarget.dataset.fbk) return;
                        e.currentTarget.dataset.fbk = "1";
                        e.currentTarget.src = "/placeholder.svg";
                      }}
                    />
                    <div className="absolute top-0 left-0 m-4">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium capitalize ${getStatusBadge(booking.status)}`}>
                        {getStatusIcon(booking.status)}
                        {booking.status}
                      </span>
                    </div>
                    {/* Light gradient overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-50"></div>
                  </div>
                  
                  {/* Booking Details */}
                  <div className="md:w-2/3 p-6">
                    <div className="md:flex justify-between items-start">
                      <div>
                        <h2 className="font-playfair text-2xl md:text-3xl font-bold mb-2 text-gray-800">{booking.villaName || 'Villa'}</h2>
                        <p className="text-gray-600 flex items-center mb-3">
                          <MapPin className="h-4 w-4 mr-1 text-yellow-600" />
                          {booking.location || 'Location not specified'}
                        </p>
                        {resolveBookingAddress(booking) && (
                          <p className="text-gray-500 text-sm flex items-start mb-3">
                            <MapPin className="h-4 w-4 mr-1 mt-0.5 text-yellow-600 flex-shrink-0" />
                            <span className="break-words">
                              <span className="text-gray-400">Booking address: </span>
                              {resolveBookingAddress(booking)}
                            </span>
                          </p>
                        )}
                      </div>
                      
                      {/* Price Display */}
                      {booking.totalAmount > 0 && (
                        <div className="mt-2 md:mt-0 bg-emerald-50 border border-emerald-100 px-4 py-2 rounded-lg">
                          <div className="text-sm text-emerald-700 mb-1">Total</div>
                          <div className="text-lg font-bold text-gray-800">
                            ₹{booking.totalAmount.toLocaleString('en-IN')}
                          </div>
                        </div>
                      )}
                    </div>
                    
                    {/* Booking Information Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
                      <div className="bg-gray-50 p-4 rounded-lg flex items-center gap-3 border border-gray-100">
                        <div className="bg-yellow-100 p-2 rounded-lg">
                          <Calendar className="h-5 w-5 text-yellow-600" />
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">Check-in</p>
                          <p className="font-medium text-gray-800">{formatDate(booking.checkIn)}</p>
                          {booking.checkInTime && (
                            <p className="text-xs text-gray-500">
                              {formatTimeFor12Hour(booking.checkInTime)}
                            </p>
                          )}
                        </div>
                      </div>
                      
                      <div className="bg-gray-50 p-4 rounded-lg flex items-center gap-3 border border-gray-100">
                        <div className="bg-yellow-100 p-2 rounded-lg">
                          <Calendar className="h-5 w-5 text-yellow-600" />
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">Check-out</p>
                          <p className="font-medium text-gray-800">{formatDate(booking.checkOut)}</p>
                          {booking.checkOutTime && (
                            <p className="text-xs text-gray-500">
                              {formatTimeFor12Hour(booking.checkOutTime)}
                            </p>
                          )}
                        </div>
                      </div>
                      
                      <div className="bg-gray-50 p-4 rounded-lg flex items-center gap-3 border border-gray-100 sm:col-span-2 lg:col-span-1">
                        <div className="bg-yellow-100 p-2 rounded-lg">
                          <Users className="h-5 w-5 text-yellow-600" />
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">Guests</p>
                          <p className="font-medium text-gray-800">{Number(booking.guests) > 0 ? `${booking.guests} ${booking.guests === 1 ? 'Guest' : 'Guests'}` : '—'}</p>
                          {booking.infants > 0 && (
                            <p className="text-xs text-gray-500">+ {booking.infants} infant{booking.infants > 1 ? 's' : ''}</p>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    {/* Additional Booking Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
                      <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                        <p className="text-sm text-gray-500">Guest Name</p>
                        <p className="font-medium text-gray-800">{booking.guestName || 'Not specified'}</p>
                      </div>

                      <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                        <p className="text-sm text-gray-500">Booking ID</p>
                        <p className="font-medium text-gray-800" title={booking.id ?? booking._id}>
                          #{getBookingRef(booking)}
                        </p>
                        <p className="text-[10px] text-gray-400 font-mono break-all mt-0.5">{booking.id ?? booking._id}</p>
                      </div>

                      <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                        <p className="text-sm text-gray-500">Duration</p>
                        <p className="font-medium text-gray-800">{Number(booking.totalDays) > 0 ? `${booking.totalDays} ${booking.totalDays === 1 ? 'Night' : 'Nights'}` : '—'}</p>
                      </div>
                    </div>

                    {booking.createdAt && (
                      <p className="text-xs text-gray-400 mt-2">
                        Booked on {formatDate(booking.createdAt)} · {new Date(booking.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()}
                      </p>
                    )}

                    {/* Expiry Information - Show only for expired bookings */}
                    {booking.status === 'expired' && booking.expiredAt && (
                      <div className="mt-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-orange-600" />
                          <p className="text-sm text-orange-700">
                            <span className="font-medium">Expired on:</span> {formatDate(booking.expiredAt)}
                          </p>
                        </div>
                        <p className="text-xs text-orange-600 mt-1">
                          This booking has expired as the checkout date has passed.
                        </p>
                      </div>
                    )}
                    
                    {/* Payment Info & Actions */}
                    <div className="mt-6 pt-5 border-t border-gray-200 flex flex-col sm:flex-row sm:justify-between items-start sm:items-center gap-4">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-5 w-5 text-yellow-600" />
                        <span className="text-gray-600">{booking.paymentMethod || 'Payment method not specified'}</span>
                        {booking.isPaid && (
                          <span className="ml-2 inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                            Paid
                          </span>
                        )}
                      </div>
                      
                      <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                        <button 
                          onClick={() => navigate(`/booking/${booking.id ?? booking._id}`, { 
                            state: { 
                              bookingId: booking.id ?? booking._id,
                              villaName: booking.villaName,
                              villaImage: coverSrc(booking.villaName)
                            }
                          })} 
                          className="flex-1 sm:flex-none bg-yellow-600 text-white px-6 py-3 rounded-lg hover:bg-yellow-700 transition-colors duration-300 flex items-center justify-center gap-2 font-medium"
                        >
                          View Details
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <PaginationControls {...pagination} onPageChange={setPage} />
      </div>
    </div>
  );
};

export default MyBookings;
