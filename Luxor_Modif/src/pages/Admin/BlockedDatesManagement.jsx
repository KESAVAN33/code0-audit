import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, friendlyErrorMessage, readError } from "../../utils/apiClient"
import { Calendar, Plus, Save, Trash2, Search, Filter } from 'lucide-react';
import Swal from 'sweetalert2';
import { useServerRecovery } from '../../context/ServerStatusContext';

// Blocked dates are date-only (YYYY-MM-DD) half-open ranges [startDate, endDate):
// the backend blocks nights from startDate up to but not including endDate, so
// endDate must be the day after the last blocked night. Parse the leading
// YYYY-MM-DD as a LOCAL date — `new Date('2030-01-05')` is UTC midnight and
// shifts a day in timezones west of UTC, and `toISOString()` shifts the local
// "today" back a day in IST before 05:30.
const pad2 = (n) => String(n).padStart(2, '0');

const todayYMD = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const parseDateOnly = (value) => {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null;
  return d;
};

const ymdOf = (value) => {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(value || ''));
  return m ? m[1] : '';
};

const addOneDayYMD = (value) => {
  const d = parseDateOnly(value);
  if (!d) return '';
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const BlockedDatesManagement = () => {
  const navigate = useNavigate();
  const [blockedDates, setBlockedDates] = useState([]);
  const [villas, setVillas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [villasError, setVillasError] = useState('');
  const fetchSeqRef = useRef(0);
  const blockedInFlightRef = useRef(null);
  const villasSeqRef = useRef(0);
  const villasInFlightRef = useRef(null);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVilla, setSelectedVilla] = useState('all');

  // Form state for adding new blocked dates. Matches BlockDateRequest in the
  // backend (villaId/startDate/endDate/reason); there is no description field
  // in the API or model, so none is collected or sent.
  const [newBlockedDate, setNewBlockedDate] = useState({
    villaId: '',
    villaName: '',
    startDate: '',
    endDate: '',
    reason: 'Maintenance'
  });

  useEffect(() => {
    fetchVillas();
    fetchBlockedDates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useServerRecovery(() => {
    fetchBlockedDates();
    if (villas.length === 0) fetchVillas();
  });

  const friendlyBlockedError = (error, fallback) => {
    if (error && typeof error === 'object' && (error.status >= 500 || error.status === 401)) return fallback;
    const message = friendlyErrorMessage(error, fallback);
    if (/^Request failed \(\d+\)$/.test(message)) return fallback;
    return message;
  };

  const fetchVillas = async () => {
    if (villasInFlightRef.current) return villasInFlightRef.current;
    const seq = ++villasSeqRef.current;
    const promise = (async () => {
      try {
        const data = await api('/api/villas', { auth: false });
        if (data?.success === false) throw new Error(readError(data, 'Failed to fetch villas'));
        const villaList = Array.isArray(data) ? data : (data?.villas || data?.data || []);
        if (!Array.isArray(villaList)) throw new Error('Villas could not be loaded. Please try again.');
        if (seq !== villasSeqRef.current) return;
        setVillas(villaList);
        setVillasError('');
      } catch (error) {
        if (seq !== villasSeqRef.current) return;
        // Inline banner + Retry (no popup): the villa selects stay honestly
        // empty instead of silently offering no villas to choose from.
        setVillasError(friendlyBlockedError(error, 'Villas could not be loaded. Please try again.'));
      } finally {
        if (villasInFlightRef.current?.promise === promise) villasInFlightRef.current = null;
      }
    })();
    villasInFlightRef.current = { promise };
    return promise;
  };

  const fetchBlockedDates = async () => {
    // Dedupe identical in-flight loads (StrictMode double effect / overlapping retry).
    if (blockedInFlightRef.current) return blockedInFlightRef.current.promise;
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    const promise = (async () => {
      try {
        // Fetch every page so search/villa filters operate on the full list,
        // not just the backend's first page of 50. The API returns rows ordered
        // by start_date asc; keep that server order (no client re-sort).
        const rows = [];
        let pageToLoad = 1;
        let hasMore = true;
        while (hasMore && pageToLoad <= 50) {
          const data = await api(`/api/admin/blocked-dates?page=${pageToLoad}&pageSize=100`);
          if (seq !== fetchSeqRef.current) return; // stale response; a newer fetch owns the UI
          if (data?.success === false) throw new Error(readError(data, 'Blocked dates could not be loaded. Please try again.'));
          const pageRows = Array.isArray(data?.blockedDates) ? data.blockedDates : [];
          rows.push(...pageRows);
          hasMore = Boolean(data?.pagination?.hasMore) && pageRows.length > 0;
          pageToLoad += 1;
        }
        setBlockedDates(rows);
        setLoadError('');
      } catch (error) {
        if (seq !== fetchSeqRef.current) return;
        if (error?.status === 401) {
          navigate('/sign-in', { replace: true });
          return;
        }
        // Keep any previously loaded rows; the banner + Retry signals the failure
        // instead of a fabricated empty "no blocked dates" state.
        setLoadError(friendlyBlockedError(error, 'Blocked dates could not be loaded. Please try again.'));
      } finally {
        if (blockedInFlightRef.current?.promise === promise) blockedInFlightRef.current = null;
        if (seq === fetchSeqRef.current) setLoading(false);
      }
    })();
    blockedInFlightRef.current = { promise };
    return promise;
  };

  const handleAddBlockedDate = async () => {
    if (saving || savingRef.current) return;
    // Validation — date-only string compares (YYYY-MM-DD sorts lexicographically).
    if (!newBlockedDate.villaId || !newBlockedDate.startDate || !newBlockedDate.endDate) {
      Swal.fire({
        icon: 'warning',
        title: 'Missing Information',
        text: 'Please fill in all required fields.',
      });
      return;
    }

    if (!parseDateOnly(newBlockedDate.startDate) || !parseDateOnly(newBlockedDate.endDate)) {
      Swal.fire({
        icon: 'warning',
        title: 'Invalid Date',
        text: 'Please enter valid start and end dates.',
      });
      return;
    }

    // Mirrors the backend: ranges are half-open, so end must be strictly after
    // start — a same-day range blocks nothing and is rejected with a 400.
    if (newBlockedDate.endDate <= newBlockedDate.startDate) {
      Swal.fire({
        icon: 'warning',
        title: 'Invalid Date Range',
        text: 'End date must be after the start date. To block a single night, use the next day as the end date.',
      });
      return;
    }

    if (newBlockedDate.startDate < todayYMD()) {
      Swal.fire({
        icon: 'warning',
        title: 'Invalid Date',
        text: 'Cannot block dates in the past.',
      });
      return;
    }

    if ((newBlockedDate.reason || '').length > 255) {
      Swal.fire({
        icon: 'warning',
        title: 'Reason Too Long',
        text: 'Reason must be at most 255 characters.',
      });
      return;
    }

    const overlapping = blockedDates.find((b) => {
      const sameVilla = String(b.villaId || b.villa_id || '') === String(newBlockedDate.villaId);
      if (!sameVilla) return false;
      const existingStart = ymdOf(b.startDate);
      const existingEnd = ymdOf(b.endDate);
      if (!existingStart || !existingEnd) return false;
      return existingStart < newBlockedDate.endDate && existingEnd > newBlockedDate.startDate;
    });
    if (overlapping) {
      Swal.fire({
        icon: 'warning',
        title: 'Dates Already Blocked',
        text: `Part of this range overlaps an existing blocked range (${formatDate(overlapping.startDate)} - ${formatDate(overlapping.endDate)}). Choose dates outside existing blocks.`,
      });
      return;
    }

    try {
      savingRef.current = true;
      setSaving(true);
      const data = await api('/api/admin/blocked-dates', {
        method: 'POST',
        body: {
          villaId: newBlockedDate.villaId,
          startDate: newBlockedDate.startDate,
          endDate: newBlockedDate.endDate,
          reason: newBlockedDate.reason,
        },
      });

      if (data?.success === false) {
        throw new Error(readError(data, 'Failed to add blocked date. Please try again.'));
      }

      Swal.fire({
        icon: 'success',
        title: 'Success!',
        text: 'Blocked date(s) added successfully.',
      });

      // Reset form
      setNewBlockedDate({
        villaId: '',
        villaName: '',
        startDate: '',
        endDate: '',
        reason: 'Maintenance'
      });

      // Refresh the list
      fetchBlockedDates();
    } catch (error) {
      if (error?.status === 401) {
        navigate('/sign-in', { replace: true });
        return;
      }
      // The backend conflict is a bare 409 { error: "Cannot block dates that
      // contain an existing booking" } — no conflicting-bookings list is ever
      // returned. Surface its message verbatim with actionable guidance.
      const message = friendlyBlockedError(error, 'Failed to add blocked date. Please try again.');
      if (error?.status === 409) {
        Swal.fire({
          icon: 'error',
          title: 'Cannot Block Dates',
          text: `${message} Please choose a range with no existing bookings for this villa, or cancel/move the booking first.`,
        });
      } else {
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: message,
        });
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDeleteBlockedDate = async (blockedDateId) => {
    if (deletingId || deletingRef.current) return;
    const result = await Swal.fire({
      title: 'Are you sure?',
      text: 'This will remove the blocked date and allow bookings for this period.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Yes, unblock it!'
    });

    if (result.isConfirmed) {
      deletingRef.current = true;
      setDeletingId(blockedDateId);
      try {
        const data = await api(`/api/admin/blocked-dates/${encodeURIComponent(blockedDateId)}`, {
          method: 'DELETE',
        });
        if (data?.success === false) {
          throw new Error(readError(data, 'Failed to delete blocked date'));
        }
        Swal.fire({
          icon: 'success',
          title: 'Deleted!',
          text: 'Blocked date has been removed.',
        });
        fetchBlockedDates();
      } catch (error) {
        if (error?.status === 401) {
          navigate('/sign-in', { replace: true });
          return;
        }
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: friendlyBlockedError(error, 'Failed to delete blocked date. Please try again.'),
        });
      } finally {
        deletingRef.current = false;
        setDeletingId(null);
      }
    }
  };

  const handleVillaChange = (villaId) => {
    const villa = villas.find(v => String(v._id || v.id) === String(villaId));
    setNewBlockedDate((prev) => ({
      ...prev,
      villaId: villaId,
      villaName: villa ? villa.name : ''
    }));
  };

  const formatDate = (dateString) => {
    const d = parseDateOnly(dateString);
    if (!d) return '—';
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  // Half-open [start, end) semantics: nights blocked = end - start days
  // (Jan 5 -> Jan 6 blocks the single night of Jan 5).
  const getNightsCount = (startDate, endDate) => {
    const start = parseDateOnly(startDate);
    const end = parseDateOnly(endDate);
    if (!start || !end) return null;
    const nights = Math.round((end.getTime() - start.getTime()) / (1000 * 3600 * 24));
    return nights >= 0 ? nights : null;
  };

  const villaLocations = {};
  villas.forEach((v) => {
    const key = String(v.id || v._id || '');
    if (key) villaLocations[key] = v.location || '';
  });

  // Filter blocked dates based on search and villa selection
  const filteredBlockedDates = blockedDates.filter(blockedDate => {
    const term = searchTerm.toLowerCase();
    const matchesSearch = blockedDate.villaName?.toLowerCase().includes(term) ||
                         blockedDate.reason?.toLowerCase().includes(term);

    const matchesVilla = selectedVilla === 'all' ||
                         String(blockedDate.villaId || blockedDate.villa_id || '') === String(selectedVilla);

    return matchesSearch && matchesVilla;
  });

  // Date-only status vs local today: Active while today is a blocked night
  // (start <= today < end); on the end (check-out) day the block is over.
  const getStatusText = (startDate, endDate) => {
    const start = ymdOf(startDate);
    const end = ymdOf(endDate);
    if (!start || !end) return 'Unknown';
    const today = todayYMD();
    if (end <= today) return 'Past';
    if (start <= today) return 'Active';
    return 'Scheduled';
  };

  const getStatusColor = (startDate, endDate) => {
    const status = getStatusText(startDate, endDate);
    if (status === 'Past' || status === 'Unknown') return 'bg-gray-100 text-gray-600';
    if (status === 'Active') return 'bg-red-100 text-red-600';
    return 'bg-yellow-100 text-yellow-600';
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Blocked Dates Management</h1>
          <p className="text-gray-600">Block specific dates to prevent bookings for maintenance, events, or other reasons.</p>
        </div>

        {loadError && (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex flex-wrap items-center gap-3">
            <p className="text-sm text-red-700 flex-1 min-w-[200px]">{loadError}</p>
            <button
              type="button"
              onClick={() => fetchBlockedDates()}
              disabled={loading}
              className="bg-red-600 text-white px-4 py-2 rounded-md text-sm hover:bg-red-700 transition-colors disabled:opacity-50"
            >
              Retry
            </button>
          </div>
        )}

        {villasError && (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex flex-wrap items-center gap-3">
            <p className="text-sm text-red-700 flex-1 min-w-[200px]">{villasError}</p>
            <button
              type="button"
              onClick={() => fetchVillas()}
              className="bg-red-600 text-white px-4 py-2 rounded-md text-sm hover:bg-red-700 transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {/* Add New Blocked Date Form */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <h2 className="text-xl font-semibold mb-4 flex items-center">
            <Plus className="h-5 w-5 mr-2 text-yellow-600" />
            Block New Dates
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
            <div>
              <label htmlFor="blocked-villa" className="block text-sm font-medium text-gray-700 mb-1">
                Villa *
              </label>
              <select
                id="blocked-villa"
                value={newBlockedDate.villaId}
                onChange={(e) => handleVillaChange(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                required
              >
                <option value="">Select a villa</option>
                {villas.map((villa) => (
                  <option key={villa.id || villa._id} value={String(villa.id || villa._id)}>
                    {villa.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="blocked-start" className="block text-sm font-medium text-gray-700 mb-1">
                Start Date *
              </label>
              <input
                id="blocked-start"
                type="date"
                value={newBlockedDate.startDate}
                onChange={(e) => setNewBlockedDate({...newBlockedDate, startDate: e.target.value})}
                min={todayYMD()}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                required
              />
            </div>

            <div>
              <label htmlFor="blocked-end" className="block text-sm font-medium text-gray-700 mb-1">
                End Date *
              </label>
              <input
                id="blocked-end"
                type="date"
                value={newBlockedDate.endDate}
                onChange={(e) => setNewBlockedDate({...newBlockedDate, endDate: e.target.value})}
                min={newBlockedDate.startDate ? addOneDayYMD(newBlockedDate.startDate) : todayYMD()}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                required
              />
              <p className="mt-1 text-xs text-gray-500">End is the first unblocked day — for one blocked night, pick the next day.</p>
            </div>

            <div>
              <label htmlFor="blocked-reason" className="block text-sm font-medium text-gray-700 mb-1">
                Reason
              </label>
              <select
                id="blocked-reason"
                value={newBlockedDate.reason}
                onChange={(e) => setNewBlockedDate({...newBlockedDate, reason: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
              >
                <option value="Maintenance">Maintenance</option>
                <option value="Private Event">Private Event</option>
                <option value="Renovation">Renovation</option>
                <option value="Owner Use">Owner Use</option>
                <option value="Seasonal Closure">Seasonal Closure</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddBlockedDate}
            disabled={saving}
            className="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 flex items-center transition-colors"
          >
            {saving ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Adding...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Block Dates
              </>
            )}
          </button>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <input
                  id="blocked-search"
                  type="text"
                  aria-label="Search blocked dates by villa name or reason"
                  placeholder="Search by villa name or reason..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                />
              </div>
            </div>
            <div className="md:w-64">
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <select
                  id="blocked-villa-filter"
                  aria-label="Filter blocked dates by villa"
                  value={selectedVilla}
                  onChange={(e) => setSelectedVilla(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                >
                  <option value="all">All Villas</option>
                  {villas.map((villa) => (
                    <option key={villa.id || villa._id} value={String(villa.id || villa._id)}>
                      {villa.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Blocked Dates List */}
        <div className="bg-white rounded-lg shadow-md">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-semibold flex items-center">
              <Calendar className="h-5 w-5 mr-2 text-yellow-600" />
              Blocked Dates ({filteredBlockedDates.length})
              {loading && blockedDates.length > 0 && (
                <span className="ml-3 text-sm font-normal text-gray-400">Refreshing…</span>
              )}
            </h2>
          </div>

          {loading && blockedDates.length === 0 && !loadError ? (
            <div className="p-12 text-center" role="status" aria-label="Loading blocked dates">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-yellow-600 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading blocked dates...</p>
            </div>
          ) : filteredBlockedDates.length === 0 ? (
            <div className="p-12 text-center">
              <Calendar className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                {loadError && blockedDates.length === 0 ? 'Could not load blocked dates' : 'No blocked dates found'}
              </h3>
              <p className="text-gray-500">
                {loadError && blockedDates.length === 0
                  ? 'Use Retry above to load the blocked dates.'
                  : searchTerm || selectedVilla !== 'all'
                    ? 'No blocked dates match your search criteria.'
                    : 'Start by blocking some dates to prevent bookings during maintenance or events.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <p className="sm:hidden px-4 py-2 text-xs text-gray-400 whitespace-nowrap">Swipe the table sideways to see all columns →</p>
              <table className="min-w-[680px] w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Villa
                    </th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Date Range
                    </th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Nights
                    </th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Reason
                    </th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredBlockedDates.map((blockedDate) => {
                    const rowId = blockedDate.id || blockedDate._id;
                    const nights = getNightsCount(blockedDate.startDate, blockedDate.endDate);
                    const isDeleting = deletingId === rowId;
                    return (
                    <tr key={rowId} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          {blockedDate.villaName || 'Unknown villa'}
                        </div>
                        {villaLocations[String(blockedDate.villaId || blockedDate.villa_id || '')] && (
                          <div className="text-xs text-gray-500">
                            {villaLocations[String(blockedDate.villaId || blockedDate.villa_id || '')]}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          {formatDate(blockedDate.startDate)}
                          {ymdOf(blockedDate.startDate) !== ymdOf(blockedDate.endDate) && (
                            <> - {formatDate(blockedDate.endDate)}</>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          {nights === null ? '—' : `${nights} night${nights === 1 ? '' : 's'}`}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">{blockedDate.reason || '—'}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(blockedDate.startDate, blockedDate.endDate)}`}>
                          {getStatusText(blockedDate.startDate, blockedDate.endDate)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <button
                          type="button"
                          disabled={!!deletingId}
                          aria-label={`Remove blocked dates for ${blockedDate.villaName || 'villa'}`}
                          onClick={() => handleDeleteBlockedDate(rowId)}
                          className="p-2 rounded-md text-red-600 hover:bg-red-50 flex items-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="h-4 w-4 mr-1" />
                          {isDeleting ? 'Removing…' : 'Remove'}
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BlockedDatesManagement;
