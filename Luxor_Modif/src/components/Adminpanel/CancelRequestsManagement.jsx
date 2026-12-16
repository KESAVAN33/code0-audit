import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, friendlyErrorMessage, readError } from '../../utils/apiClient';
import { useToast } from '../../context/ToastContext';
import { useServerRecovery } from '../../context/ServerStatusContext';
import PaginationControls from '../PaginationControls';
import {
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  ExclamationCircleIcon,
  CalendarIcon,
  UserIcon,
  CurrencyRupeeIcon,
  HomeIcon
} from '@heroicons/react/24/outline';

const CancelRequestsManagement = () => {
  const [cancelRequests, setCancelRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [adminResponse, setAdminResponse] = useState('');
  const [processingId, setProcessingId] = useState(null);
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, hasMore: false });
  const [loadError, setLoadError] = useState('');
  const fetchSeqRef = useRef(0);
  const inFlightRef = useRef(null);
  const processingRef = useRef(false);
  const panelRef = useRef(null);

  const { addToast } = useToast();
  const navigate = useNavigate();
  const busy = processingId !== null;

  const PAGE_SIZE = 20;

  const friendlyRequestError = (error, fallback) => {
    const message = friendlyErrorMessage(error, fallback);
    if (error && typeof error === 'object' && error.status >= 500) return fallback;
    if (/^Request failed \(\d+\)$/.test(message)) return fallback;
    return message;
  };

  const fetchCancelRequests = async (pageToLoad = page, filterToLoad = filter) => {
    const key = `${pageToLoad}|${filterToLoad}`;
    // Dedupe identical in-flight loads (e.g. React StrictMode's double effect
    // on mount, or a recovery tick landing while a retry is already running).
    if (inFlightRef.current && inFlightRef.current.key === key) return inFlightRef.current.promise;
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    const promise = (async () => {
      try {
        // Server-paginated (backend: ?status&page&pageSize). Search has no
        // backend param for this endpoint, so it filters the loaded page only
        // (labelled as such in the UI).
        const params = new URLSearchParams({ page: String(pageToLoad), pageSize: String(PAGE_SIZE) });
        if (filterToLoad !== 'all') params.set('status', filterToLoad);
        const data = await api(`/api/admin/cancel-requests?${params}`);
        if (seq !== fetchSeqRef.current) return;
        if (data?.success === false) throw new Error(readError(data, 'Failed to load cancellation requests. Please try again.'));
        const rows = Array.isArray(data?.requests) ? data.requests : [];
        setCancelRequests(rows);
        const total = Number(data?.pagination?.total ?? rows.length);
        setPagination({
          page: Number(data?.pagination?.page ?? pageToLoad),
          pageSize: Number(data?.pagination?.pageSize ?? PAGE_SIZE),
          total,
          hasMore: Boolean(data?.pagination?.hasMore),
        });
        setLoadError('');
        // Stranded-page guard: processing the last row of a later page (under a
        // status filter) can leave this page empty — step back a page.
        const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        if (pageToLoad > totalPages) setPage(totalPages);
      } catch (error) {
        if (seq !== fetchSeqRef.current) return;
        if (error?.status === 401) {
          navigate('/sign-in', { replace: true });
          return;
        }
        // Inline banner only: keep any already-shown list on screen.
        setLoadError(friendlyRequestError(error, 'Failed to load cancellation requests. Please try again.'));
      } finally {
        if (inFlightRef.current?.promise === promise) inFlightRef.current = null;
        if (seq === fetchSeqRef.current) setLoading(false);
      }
    })();
    inFlightRef.current = { key, promise };
    return promise;
  };

  useEffect(() => {
    fetchCancelRequests(page, filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filter]);

  useServerRecovery(() => {
    fetchCancelRequests(page, filter);
  });

  useEffect(() => {
    if (showDetailsModal) {
      const panel = panelRef.current || document.getElementById('cancel-request-panel');
      panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      panel?.focus?.({ preventScroll: true });
    }
  }, [showDetailsModal]);

  // Escape closes the panel (unless an approval/rejection is mid-flight).
  useEffect(() => {
    if (!showDetailsModal) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !busy) setShowDetailsModal(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showDetailsModal, busy]);

  // Keep the open panel in sync after a refetch (e.g. server-recovery or a
  // refresh) so it never acts on a stale snapshot.
  useEffect(() => {
    if (!showDetailsModal || !selectedRequest) return;
    const id = selectedRequest.id || selectedRequest._id;
    const fresh = cancelRequests.find((r) => (r.id || r._id) === id);
    if (fresh && fresh !== selectedRequest) setSelectedRequest(fresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cancelRequests]);

  const viewRequestDetails = (request) => {
    setSelectedRequest(request);
    setShowDetailsModal(true);
    setAdminResponse('');
  };

  const parseDate = (value) => {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  const formatDate = (value) => {
    const d = parseDate(value);
    if (!d) return '—';
    return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
  };

  const formatDateOnly = (value) => {
    const d = parseDate(value);
    if (!d) return '—';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const formatMoney = (value) => {
    if (value === null || value === undefined || value === '') return '—';
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  };

  const formatPercent = (value) => {
    if (value === null || value === undefined || value === '') return '—';
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    return `${n}%`;
  };

  // Backend-computed preview only (refundAmount/refundPercentage set at
  // submission) — never recomputed client-side.
  const refundConsequenceText = (request) => {
    if (!request) return null;
    const pct = Number(request.refundPercentage);
    const amt = Number(request.refundAmount);
    const hasPct = request.refundPercentage !== null && request.refundPercentage !== undefined && request.refundPercentage !== '' && Number.isFinite(pct);
    const hasAmt = request.refundAmount !== null && request.refundAmount !== undefined && request.refundAmount !== '' && Number.isFinite(amt);
    if (hasPct && pct === 0) return 'no refund will be issued';
    if (hasAmt) return `a refund of ${formatMoney(request.refundAmount)}${hasPct ? ` (${formatPercent(request.refundPercentage)})` : ''} will be processed`;
    if (hasPct) return `a refund of ${formatPercent(request.refundPercentage)} will be processed`;
    return null;
  };

  const calculateNights = (checkIn, checkOut) => {
    const a = parseDate(checkIn);
    const b = parseDate(checkOut);
    if (!a || !b) return null;
    const diffMs = b - a;
    if (diffMs <= 0) return null;
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  };

  // Signed days until the 14:00 check-in moment (mirrors the backend's
  // checkInMoment anchor; no absolute value, so a past check-in reads as
  // passed rather than as days remaining). The refund % itself is NOT
  // recomputed here — it was fixed by the backend at submission time.
  const calculateDaysUntilCheckIn = (checkIn) => {
    const d = parseDate(checkIn);
    if (!d) return null;
    const moment = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 14, 0, 0, 0);
    return Math.ceil((moment - new Date()) / (1000 * 60 * 60 * 24));
  };

  const handleProcessRequest = async (status) => {
    if (busy || processingRef.current) return;
    if (!selectedRequest) return;
    const reqId = selectedRequest.id || selectedRequest._id;
    if (!reqId) {
      addToast({
        type: 'error',
        message: 'This request is missing its ID, so it cannot be processed. Please refresh and try again.',
      });
      return;
    }

    if (status === 'approved') {
      const consequence = refundConsequenceText(selectedRequest);
      const prompt = consequence
        ? `Approve this cancellation? The booking will be cancelled and ${consequence}.`
        : 'Approve this cancellation? The booking will be cancelled and any refund processed.';
      if (!window.confirm(prompt)) return;
    } else if (!window.confirm('Reject this cancellation request? The booking will remain active.')) {
      return;
    }

    try {
      processingRef.current = true;
      setProcessingId(reqId);
      const data = await api(`/api/admin/cancel-requests/${encodeURIComponent(reqId)}`, {
        method: 'PUT',
        body: { status, adminResponse },
      });
      if (data?.success === false) throw new Error(readError(data, 'Failed to process cancellation request. Please try again.'));

      setShowDetailsModal(false);
      setSelectedRequest(null);

      if (status === 'approved' && data?.refundStatus === 'failed') {
        addToast({
          type: 'error',
          message: 'Cancellation approved, but the refund could not be issued. Please check the booking payment status and retry the refund.',
        });
      } else {
        addToast({
          type: 'success',
          message: `Cancellation request ${status === 'approved' ? 'approved' : 'rejected'} successfully!`,
        });
      }

      // Refetch so the row shows its processed status (and, under a status
      // filter, drops off this page — fetchCancelRequests steps back a page
      // if that strands us on an empty later page).
      await fetchCancelRequests(page, filter);
    } catch (error) {
      if (error?.status === 401) {
        navigate('/sign-in', { replace: true });
        return;
      }
      if (error?.status === 409) {
        // Another admin/tab already processed it: close the stale panel and
        // refetch so the row is no longer shown as actionable pending.
        addToast({
          type: 'error',
          message: 'This cancellation request has already been processed. The list has been refreshed.',
        });
        setShowDetailsModal(false);
        setSelectedRequest(null);
        await fetchCancelRequests(page, filter);
      } else {
        addToast({
          type: 'error',
          message: friendlyRequestError(error, `Failed to ${status} cancellation request. Please try again.`),
        });
      }
    } finally {
      processingRef.current = false;
      setProcessingId(null);
    }
  };

  const getStatusBadge = (status) => {
    switch(status) {
      case 'pending':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
            <ClockIcon className="w-4 h-4 mr-1" />
            Pending
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
            <CheckCircleIcon className="w-4 h-4 mr-1" />
            Approved
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
            <XCircleIcon className="w-4 h-4 mr-1" />
            Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
            <ExclamationCircleIcon className="w-4 h-4 mr-1" />
            Unknown
          </span>
        );
    }
  };

  // Status filtering is server-side; search filters the loaded page.
  const filteredRequests = cancelRequests.filter(request => {
    // Search filter
    if (!searchTerm) return true;
    
    const searchLower = searchTerm.toLowerCase();
    const reqId = String(request.id || request._id || '').toLowerCase();
    const bookId = String(request.bookingId?.id || request.bookingId?._id || request.bookingId || '').toLowerCase();
    return (
      (request.userEmail || '').toLowerCase().includes(searchLower) ||
      (request.villaName || '').toLowerCase().includes(searchLower) ||
      reqId.includes(searchLower) ||
      bookId.includes(searchLower)
    );
  });

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex flex-wrap gap-3 justify-between items-center mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800 min-w-0">Cancellation Requests Management</h1>
        <button
          type="button"
          onClick={() => fetchCancelRequests(page, filter)}
          disabled={loading}
          className="flex items-center bg-yellow-500 hover:bg-yellow-600 text-white py-2 px-4 rounded-md disabled:opacity-50"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </button>
      </div>
      
      {/* Filter and Search */}
      <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="flex space-x-2">
          <button
            type="button"
            aria-pressed={filter === 'all'}
            onClick={() => { setFilter('all'); setPage(1); }}
            className={`px-4 py-2 rounded-md ${filter === 'all' ? 'bg-yellow-500 text-white' : 'bg-gray-200 text-gray-800'}`}
          >
            All
          </button>
          <button
            type="button"
            aria-pressed={filter === 'pending'}
            onClick={() => { setFilter('pending'); setPage(1); }}
            className={`px-4 py-2 rounded-md ${filter === 'pending' ? 'bg-yellow-500 text-white' : 'bg-gray-200 text-gray-800'}`}
          >
            Pending
          </button>
          <button
            type="button"
            aria-pressed={filter === 'approved'}
            onClick={() => { setFilter('approved'); setPage(1); }}
            className={`px-4 py-2 rounded-md ${filter === 'approved' ? 'bg-yellow-500 text-white' : 'bg-gray-200 text-gray-800'}`}
          >
            Approved
          </button>
          <button
            type="button"
            aria-pressed={filter === 'rejected'}
            onClick={() => { setFilter('rejected'); setPage(1); }}
            className={`px-4 py-2 rounded-md ${filter === 'rejected' ? 'bg-yellow-500 text-white' : 'bg-gray-200 text-gray-800'}`}
          >
            Rejected
          </button>
        </div>
        
        <div>
          <label htmlFor="cancel-request-search" className="sr-only">Search cancellation requests on this page</label>
          <input
            id="cancel-request-search"
            type="text"
            placeholder="Search this page by email, villa name, or ID..."
            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <p className="text-xs text-gray-400 mt-1">Search applies to the current page.</p>
        </div>
      </div>
      
      {loadError && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3">
          <p className="text-sm text-red-700">{loadError}</p>
          <button type="button" onClick={() => fetchCancelRequests(page, filter)} disabled={loading} className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm text-red-700 hover:bg-red-100 disabled:opacity-50">
            Retry
          </button>
        </div>
      )}
      {loading && cancelRequests.length > 0 && (
        <p role="status" className="mb-3 text-sm text-gray-500">Refreshing…</p>
      )}

      {/* Cancel Requests Table */}
      {loading && cancelRequests.length === 0 ? (
        <div className="text-center py-10" role="status" aria-label="Loading cancellation requests">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Loading cancellation requests...</p>
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="text-center py-10">
          <p className="text-gray-600">
            {cancelRequests.length === 0
              ? (filter === 'all' ? 'No cancellation requests found.' : `No ${filter} cancellation requests found.`)
              : 'No cancellation requests on this page match your search.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg shadow">
          <p className="sm:hidden px-4 py-2 text-xs text-gray-400 whitespace-nowrap">Swipe the table sideways to see all columns →</p>
          <table className="min-w-[680px] w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Request ID
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Villa & User
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Dates
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Submitted
                </th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredRequests.map((request) => (
                <tr key={request.id || request._id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{(request.id || request._id) ? `#${String(request.id || request._id).substring(0, 8).toUpperCase()}` : '—'}</div>
                    <div className="text-sm text-gray-500">{(request.bookingId?.id || request.bookingId?._id || request.bookingId) ? `Booking #${String(request.bookingId?.id || request.bookingId?._id || request.bookingId).substring(0, 6)}` : '—'}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm font-medium text-gray-900">{request.villaName || '—'}</div>
                    <div className="text-sm text-gray-500">{request.userEmail || 'Not provided'}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col text-sm text-gray-500">
                      <span>{formatDateOnly(request.checkIn)}</span>
                      <span>to</span>
                      <span>{formatDateOnly(request.checkOut)}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {getStatusBadge(request.status)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {formatDate(request.createdAt)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <button
                      type="button"
                      onClick={() => viewRequestDetails(request)}
                      className="text-yellow-600 hover:text-yellow-900"
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaginationControls page={page} pageSize={pagination.pageSize || PAGE_SIZE} total={pagination.total} hasMore={pagination.hasMore} onPageChange={(p) => setPage(Math.max(1, p))} />

      {/* Details — inline panel (was modal) */}
      {showDetailsModal && selectedRequest && (
        <div id="cancel-request-panel" ref={panelRef} tabIndex={-1} role="dialog" aria-modal="false" aria-labelledby="cancel-request-panel-title" className="scroll-mt-32 bg-white rounded-xl shadow-md border border-blue-300 p-6 mb-6 focus:outline-none">
            <div className="flex justify-between items-center mb-4">
              <h2 id="cancel-request-panel-title" className="text-xl font-bold text-gray-800">
                Cancellation Request Details
              </h2>
              <button type="button" aria-label="Close details" disabled={busy} onClick={() => setShowDetailsModal(false)} className="text-gray-400 hover:text-gray-600 disabled:opacity-50">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <div className="mb-6">
              {getStatusBadge(selectedRequest.status)}
              {selectedRequest.status !== 'pending' && (
                <div className="mt-2 text-sm text-gray-600">
                  <span className="font-medium">Processed on:</span> {formatDate(selectedRequest.adminActionDate)}
                </div>
              )}
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              {/* Request Info */}
              <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                <h3 className="font-bold text-lg mb-3 text-gray-800">Request Information</h3>
                <div className="space-y-2">
                  <div className="flex items-start">
                    <ClockIcon className="h-5 w-5 text-gray-500 mr-2 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium">Requested on</p>
                      <p className="text-sm text-gray-600">{formatDate(selectedRequest.createdAt)}</p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <ExclamationCircleIcon className="h-5 w-5 text-gray-500 mr-2 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium">Reason for cancellation</p>
                      <p className="text-sm text-gray-600">{selectedRequest.reason || 'No reason provided'}</p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <UserIcon className="h-5 w-5 text-gray-500 mr-2 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium">Guest Email</p>
                      <p className="text-sm text-gray-600">{selectedRequest.userEmail || 'Not provided'}</p>
                    </div>
                  </div>
                  {selectedRequest.adminResponse && selectedRequest.status !== 'pending' && (
                    <div className="flex items-start">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500 mr-2 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                      </svg>
                      <div>
                        <p className="text-sm font-medium">Admin Response</p>
                        <p className="text-sm text-gray-600">{selectedRequest.adminResponse}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              
              {/* Booking Info */}
              <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                <h3 className="font-bold text-lg mb-3 text-gray-800">Booking Information</h3>
                <div className="space-y-2">
                  <div className="flex items-start">
                    <HomeIcon className="h-5 w-5 text-gray-500 mr-2 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium">Villa</p>
                      <p className="text-sm text-gray-600">{selectedRequest.villaName || '—'}</p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <ExclamationCircleIcon className="h-5 w-5 text-gray-500 mr-2 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium">Booking ID</p>
                      <p className="text-sm text-gray-600 break-all">
                        {selectedRequest.bookingId?.id || selectedRequest.bookingId?._id || selectedRequest.bookingId
                          ? `#${String(selectedRequest.bookingId?.id || selectedRequest.bookingId?._id || selectedRequest.bookingId)}`
                          : '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <CalendarIcon className="h-5 w-5 text-gray-500 mr-2 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium">Stay Duration</p>
                      <p className="text-sm text-gray-600">
                        {formatDateOnly(selectedRequest.checkIn)} to {formatDateOnly(selectedRequest.checkOut)}
                        {calculateNights(selectedRequest.checkIn, selectedRequest.checkOut) !== null && (
                          <span className="block text-xs">
                            ({calculateNights(selectedRequest.checkIn, selectedRequest.checkOut)} nights)
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <ClockIcon className="h-5 w-5 text-gray-500 mr-2 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium">Days until check-in</p>
                      <p className="text-sm text-gray-600">
                        {calculateDaysUntilCheckIn(selectedRequest.checkIn) === null
                          ? '—'
                          : calculateDaysUntilCheckIn(selectedRequest.checkIn) <= 0
                            ? 'Check-in has passed'
                            : `${calculateDaysUntilCheckIn(selectedRequest.checkIn)} day${calculateDaysUntilCheckIn(selectedRequest.checkIn) === 1 ? '' : 's'}`}
                      </p>
                      <p className="text-xs text-gray-500">Refund % was set when the guest submitted the request.</p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <CurrencyRupeeIcon className="h-5 w-5 text-gray-500 mr-2 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium">Refund Amount</p>
                      <p className="text-sm text-gray-600">
                        {formatMoney(selectedRequest.refundAmount)} ({formatPercent(selectedRequest.refundPercentage)})
                      </p>
                      {selectedRequest.status === 'pending' && refundConsequenceText(selectedRequest) && (
                        <p className="text-xs text-gray-500">Approving this request: {refundConsequenceText(selectedRequest)}.</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Admin Response Section */}
            {selectedRequest.status === 'pending' && (
              <div className="mb-6">
                <label htmlFor="adminResponse" className="block text-sm font-medium text-gray-700 mb-1">
                  Response to Guest (optional)
                </label>
                <textarea
                  id="adminResponse"
                  rows={3}
                  maxLength={500}
                  disabled={busy}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-yellow-500 disabled:opacity-50"
                  placeholder="Enter a response for the guest..."
                  value={adminResponse}
                  onChange={(e) => setAdminResponse(e.target.value)}
                ></textarea>
                <p className="text-xs text-gray-500 mt-1">This message will be sent to the guest via email. ({adminResponse.length}/500)</p>
              </div>
            )}
            
            {/* Action Buttons */}
            <div className="flex justify-end space-x-3 pt-4 border-t">
              <button
                type="button"
                onClick={() => setShowDetailsModal(false)}
                disabled={busy}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Close
              </button>

              {selectedRequest.status === 'pending' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleProcessRequest('rejected')}
                    disabled={busy}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md disabled:opacity-50"
                  >
                    {busy ? 'Processing...' : 'Reject Cancellation'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleProcessRequest('approved')}
                    disabled={busy}
                    className="px-4 py-2 bg-yellow-500 hover:bg-yellow-600 text-white rounded-md disabled:opacity-50"
                  >
                    {busy ? 'Processing...' : 'Approve Cancellation'}
                  </button>
                </>
              )}
            </div>
        </div>
      )}
    </div>
  );
};

export default CancelRequestsManagement;