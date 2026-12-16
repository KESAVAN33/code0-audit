import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getToken, friendlyErrorMessage, readError, getRateLimitMessage } from '../../utils/apiClient';
import { API_BASE_URL } from '../../config/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { useServerRecovery } from '../../context/ServerStatusContext';
import PaginationControls from '../../components/PaginationControls';
import {
  TrashIcon,
  PlusIcon,
  XMarkIcon,
  EnvelopeIcon,
  ArrowDownTrayIcon,
  CheckIcon,
  MagnifyingGlassIcon
} from '@heroicons/react/24/outline';

// Subscriber shape (verified against golang-backend models.Newsletter):
// { id, email, subscribed, subscribedAt, createdAt, updatedAt }.
// Admin list: GET /api/admin/newsletter?page&pageSize&search ->
//   { success, subscribers, pagination: { page, pageSize, total, hasMore } }
//   `total` counts ALL rows matching the search (active AND inactive).
// Create: POST /api/admin/newsletter { email } (backend trim+lowercase
//   normalises; an existing address is reactivated, subscribedAt reset).
// Update: PUT /api/admin/newsletter/:id { subscribed: boolean }.
// Delete: DELETE /api/admin/newsletter/:id.
// Export: GET /api/admin/newsletter/export -> text/csv of ACTIVE subscribers
//   only, header EMAIL,SUBSCRIBED DATE, dates "2006-01-02 15:04:05".
// Send:   POST /api/admin/newsletter/send?offset=N&batch=B (B: 1..50, default
//   50) body { subject, html } -> { success, message, recipients, offset,
//   nextOffset, remaining }. NOTE: the count field is `recipients`, not
//   `sent`. One call sends ONE batch only; callers must loop with nextOffset
//   while remaining is true. A failed batch returns 502 "Retry the same
//   offset" — earlier batches in the loop have already been delivered.

const PAGE_SIZE = 50;
const SEND_BATCH = 50;
const SEND_BATCH_GUARD = 200; // max batches per run (200 x 50 = 10,000)
const EMAIL_MAX_LENGTH = 254; // backend validEmailAddress rejects >254
const SUBJECT_MAX_LENGTH = 150;
const BODY_MAX_LENGTH = 10000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
};

const NewsletterManagement = () => {
  const [subscribers, setSubscribers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState('');
  const [addError, setAddError] = useState('');
  const [addingSubscriber, setAddingSubscriber] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [showCampaignForm, setShowCampaignForm] = useState(false);
  const [campaignSubject, setCampaignSubject] = useState('');
  const [campaignBody, setCampaignBody] = useState('');
  const [campaignError, setCampaignError] = useState('');
  const [sendingCampaign, setSendingCampaign] = useState(false);
  const [countingRecipients, setCountingRecipients] = useState(false);
  const [showSendConfirm, setShowSendConfirm] = useState(false);
  const [confirmRecipientCount, setConfirmRecipientCount] = useState(null);
  // Set on partial failure (and updated live while sending): how many people
  // have already received this campaign and where the next batch starts.
  // Resuming from nextOffset — never restarting at 0 — avoids re-emailing
  // people who already got earlier batches.
  const [sendProgress, setSendProgress] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: PAGE_SIZE, total: 0, hasMore: false });

  const { addToast } = useToast();
  const { clearLoggingOut, logout } = useAuth();
  const navigate = useNavigate();
  const fetchSeqRef = useRef(0);
  const sendingRef = useRef(false);
  const addingRef = useRef(false);
  const exportingRef = useRef(false);
  const actionRef = useRef(null);

  const redirectToSignIn = () => {
    try {
      // AuthContext.logout() awaits the logout request before clearing storage;
      // drop the expired credentials right away so /sign-in cannot reload with
      // the stale token still in localStorage.
      localStorage.removeItem('authToken');
      localStorage.removeItem('userData');
      clearLoggingOut?.();
    } catch { /* storage unavailable */ }
    navigate('/sign-in', { replace: true });
  };

  const loadSubscribers = async (pageToLoad = page, searchToLoad = debouncedSearch) => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(pageToLoad), pageSize: String(PAGE_SIZE) });
      if (searchToLoad) params.set('search', searchToLoad);
      const data = await api(`/api/admin/newsletter?${params}`);
      if (seq !== fetchSeqRef.current) return;
      if (data.success === false) {
        throw new Error(readError(data, 'Failed to fetch subscribers'));
      }
      const rows = data.subscribers || [];
      const total = typeof data.pagination?.total === 'number' ? data.pagination.total : 0;
      setSubscribers(rows);
      setPagination({
        page: typeof data.pagination?.page === 'number' ? data.pagination.page : pageToLoad,
        pageSize: typeof data.pagination?.pageSize === 'number' ? data.pagination.pageSize : PAGE_SIZE,
        total,
        hasMore: Boolean(data.pagination?.hasMore)
      });
      setLoadError('');
      // Stranded-page guard: an out-of-range page returns no rows even though
      // subscribers exist (e.g. after deletions). Step back toward page 1.
      if (rows.length === 0 && total > 0 && pageToLoad > 1) {
        setPage(pageToLoad - 1);
        return loadSubscribers(pageToLoad - 1, searchToLoad);
      }
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      if (err?.status === 401) {
        redirectToSignIn();
        return;
      }
      setLoadError(friendlyErrorMessage(err, 'Failed to fetch subscribers. Please try again.'));
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    loadSubscribers(page, debouncedSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedSearch]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useServerRecovery(() => {
    loadSubscribers(page, debouncedSearch);
  });

  // Escape closes the topmost open panel/confirmation, except while a
  // network mutation is in flight (closing then would hide its outcome).
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (showSendConfirm && !sendingCampaign) {
        setShowSendConfirm(false);
        return;
      }
      if (showForm && !addingSubscriber) {
        setShowForm(false);
        setAddError('');
      }
      if (showCampaignForm && !sendingCampaign) {
        setShowCampaignForm(false);
        setShowSendConfirm(false);
        setCampaignError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showForm, addingSubscriber, showCampaignForm, sendingCampaign, showSendConfirm]);

  // The list API has no active-only filter and its `total` includes inactive
  // rows, so the true recipient count for a send is obtained by paging the
  // list (100/page) and counting subscribed rows. Returns null when the list
  // is too large to count in this pass — callers must say "unknown" then,
  // never a fabricated number.
  const countActiveSubscribers = async () => {
    let active = 0;
    let pageToLoad = 1;
    let hasMore = true;
    let pages = 0;
    while (hasMore && pages < 200) {
      const params = new URLSearchParams({ page: String(pageToLoad), pageSize: '100' });
      const data = await api(`/api/admin/newsletter?${params}`);
      if (data.success === false) {
        throw new Error(readError(data, 'Failed to count subscribers'));
      }
      const rows = data.subscribers || [];
      active += rows.filter((s) => s.subscribed).length;
      hasMore = Boolean(data.pagination?.hasMore);
      pageToLoad += 1;
      pages += 1;
    }
    return hasMore ? null : active;
  };

  const handleAddSubscriber = async (e) => {
    e.preventDefault();
    if (addingRef.current) return;
    const trimmed = email.trim();
    if (!trimmed) {
      setAddError('Please enter an email address.');
      return;
    }
    if (trimmed.length > EMAIL_MAX_LENGTH || !EMAIL_RE.test(trimmed)) {
      setAddError('Please enter a valid email address, e.g. name@example.com.');
      return;
    }
    setAddError('');
    addingRef.current = true;
    setAddingSubscriber(true);
    try {
      // Backend canonicalises (trim + lowercase) and reactivates an existing
      // address; send the trimmed address as typed and don't fight that.
      const data = await api('/api/admin/newsletter', {
        method: 'POST',
        body: { email: trimmed }
      });
      if (data.success === false) {
        throw new Error(readError(data, 'Failed to add subscriber'));
      }
      addToast({
        type: 'success',
        message: data.message || 'Subscriber added successfully!'
      });
      setEmail('');
      setShowForm(false);
      // The new/reactivated subscriber sorts to the front by subscribedAt,
      // so go back to page 1 with no search filter where it is visible.
      const needsFilterResetFetch = page !== 1 || Boolean(debouncedSearch);
      setSearchTerm('');
      setDebouncedSearch('');
      setPage(1);
      if (!needsFilterResetFetch) await loadSubscribers(1, '');
    } catch (err) {
      if (err?.status === 401) {
        setShowForm(false);
        redirectToSignIn();
        return;
      }
      setAddError(friendlyErrorMessage(err, 'Failed to add subscriber. Please try again.'));
    } finally {
      addingRef.current = false;
      setAddingSubscriber(false);
    }
  };

  const handleUpdateSubscriber = async (id, subscribed, subscriberEmail) => {
    if (actionRef.current || actionId || !id) return;
    actionRef.current = id;
    setActionId(id);
    try {
      const data = await api(`/api/admin/newsletter/${id}`, {
        method: 'PUT',
        body: { subscribed }
      });
      if (data.success === false) {
        throw new Error(readError(data, 'Failed to update subscriber'));
      }
      addToast({
        type: 'success',
        message: `Subscriber ${subscribed ? 'activated' : 'deactivated'} successfully!`
      });
      await loadSubscribers(page, debouncedSearch);
    } catch (err) {
      if (err?.status === 401) {
        addToast({ type: 'error', message: 'Your session has expired. Please sign in again.' });
        redirectToSignIn();
        return;
      }
      addToast({
        type: 'error',
        message: friendlyErrorMessage(err, `Failed to update ${subscriberEmail || 'subscriber'}. Please try again.`)
      });
    } finally {
      actionRef.current = null;
      setActionId(null);
    }
  };

  const handleDeleteSubscriber = async (id, subscriberEmail) => {
    if (actionRef.current || actionId || !id) return;
    if (!window.confirm(`Delete subscriber ${subscriberEmail || ''}? This permanently removes the address. This action cannot be undone.`)) {
      return;
    }
    actionRef.current = id;
    setActionId(id);
    try {
      const data = await api(`/api/admin/newsletter/${id}`, { method: 'DELETE' });
      if (data.success === false) {
        throw new Error(readError(data, 'Failed to delete subscriber'));
      }
      addToast({
        type: 'success',
        message: 'Subscriber deleted successfully!'
      });
      // Deleting the last row of a later page must step back a page rather
      // than strand the admin on an empty page. The page-state change triggers
      // the fetch via the effect above (no duplicate request).
      if (subscribers.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        await loadSubscribers(page, debouncedSearch);
      }
    } catch (err) {
      if (err?.status === 401) {
        addToast({ type: 'error', message: 'Your session has expired. Please sign in again.' });
        redirectToSignIn();
        return;
      }
      addToast({
        type: 'error',
        message: friendlyErrorMessage(err, 'Failed to delete subscriber. Please try again.')
      });
    } finally {
      actionRef.current = null;
      setActionId(null);
    }
  };

  const exportSubscribers = async () => {
    if (exportingRef.current) return;
    exportingRef.current = true;
    setExporting(true);
    try {
      const token = getToken();
      const response = await fetch(`${API_BASE_URL}/api/admin/newsletter/export`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (response.status === 401) {
        try { await logout(); } catch { /* no-op */ }
        addToast({ type: 'error', message: 'Your session has expired. Please sign in again.' });
        redirectToSignIn();
        return;
      }
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        if (response.status === 429) {
          throw new Error(getRateLimitMessage(response, errData, 'Too many attempts. Please try again later.'));
        }
        throw new Error(readError(errData, 'Failed to export subscribers'));
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `newsletter-subscribers-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Revoke after a tick so the click reliably starts the download.
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      addToast({
        type: 'success',
        message: 'CSV exported. It includes active (subscribed) subscribers only.'
      });
    } catch (err) {
      addToast({
        type: 'error',
        message: friendlyErrorMessage(err, 'Failed to export subscribers. Please try again.')
      });
    } finally {
      exportingRef.current = false;
      setExporting(false);
    }
  };

  // Sends ONE batch per request (backend max 50) and loops on nextOffset
  // while the backend reports more remaining. On any mid-loop failure the
  // already-sent count and next offset are preserved in sendProgress so the
  // admin can resume exactly where it stopped instead of re-emailing the
  // earlier batches by restarting at offset 0.
  const runSend = async (startOffset, alreadySent) => {
    if (sendingRef.current) return;
    const subject = campaignSubject.trim();
    const html = campaignBody.trim();
    if (!subject || !html) {
      setCampaignError('Please provide both a subject and a message body.');
      setShowSendConfirm(false);
      return;
    }
    sendingRef.current = true;
    setSendingCampaign(true);
    setShowSendConfirm(false);
    setCampaignError('');
    setSendProgress({ sent: alreadySent, nextOffset: startOffset });

    let offset = startOffset;
    let sent = alreadySent;
    let completed = false;

    const stopMidSend = (message) => {
      setSendProgress({ sent, nextOffset: offset });
      setCampaignError(message);
      addToast({ type: 'error', message });
    };

    try {
      let guard = 0;
      while (guard < SEND_BATCH_GUARD) {
        guard += 1;
        let data;
        try {
          data = await api(`/api/admin/newsletter/send?offset=${offset}&batch=${SEND_BATCH}`, {
            method: 'POST',
            body: { subject, html }
          });
        } catch (batchErr) {
          if (batchErr?.status === 401) {
            stopMidSend('Your session has expired. Please sign in again.');
            redirectToSignIn();
            return;
          }
          stopMidSend(
            sent > 0
              ? `Sending stopped after ${sent} recipient(s) had already received this campaign. The next batch (starting at offset ${offset}) failed: ${friendlyErrorMessage(batchErr, 'Please try again.')}. Do not resend from the beginning — use Resume below so earlier recipients are not emailed again.`
              : friendlyErrorMessage(batchErr, 'Failed to send campaign. Please try again.')
          );
          return;
        }
        if (data.success === false) {
          stopMidSend(
            sent > 0
              ? `Sending stopped after ${sent} recipient(s) had already received this campaign. ${readError(data, 'The next batch failed.') } Do not resend from the beginning — use Resume below so earlier recipients are not emailed again.`
              : readError(data, 'Failed to send campaign')
          );
          return;
        }
        // Backend field is `recipients` (an earlier version read `data.sent`,
        // which is always undefined and reported "sent to 0 subscribers").
        const recipients = Number(data.recipients);
        if (!Number.isFinite(recipients) || recipients < 0) {
          stopMidSend(
            `The server sent an unexpected response, so it is unclear whether the batch at offset ${offset} was delivered. ${sent > 0 ? `${sent} recipient(s) were confirmed sent before this. ` : ''}Check before resuming — resuming may re-email that one batch.`
          );
          return;
        }
        sent += recipients;
        if (data.remaining !== true) {
          completed = true;
          break;
        }
        const next = Number(data.nextOffset);
        if (!Number.isFinite(next) || next <= offset) {
          offset = offset + Math.max(recipients, 1);
          stopMidSend(
            `Sending stopped unexpectedly after ${sent} recipient(s). Use Resume below to continue from offset ${offset}, and check the subscriber list has not changed in the meantime.`
          );
          return;
        }
        offset = next;
        setSendProgress({ sent, nextOffset: offset });
      }

      if (!completed) {
        stopMidSend(
          `Sent to ${sent} recipient(s) so far, but the per-run batch limit was reached before the list was finished. Use Resume below to continue from offset ${offset} — do not start again from the beginning.`
        );
        return;
      }

      setSendProgress(null);
      setCampaignSubject('');
      setCampaignBody('');
      setShowCampaignForm(false);
      addToast({
        type: 'success',
        message: `Campaign sent successfully to ${sent} subscriber${sent === 1 ? '' : 's'}!`
      });
    } finally {
      sendingRef.current = false;
      setSendingCampaign(false);
    }
  };

  const handleSendSubmit = async (e) => {
    e.preventDefault();
    if (sendingRef.current || sendingCampaign || countingRecipients) return;
    if (!campaignSubject.trim() || !campaignBody.trim()) {
      setCampaignError('Please provide both a subject and a message body.');
      return;
    }
    setCampaignError('');
    // Show the confirm step with a real active-recipient count (counted from
    // the server list; "unknown" if the list is too large to count here).
    setCountingRecipients(true);
    let count = null;
    try {
      count = await countActiveSubscribers();
    } catch (err) {
      if (err?.status === 401) {
        setShowCampaignForm(false);
        redirectToSignIn();
        return;
      }
      count = null;
    } finally {
      setCountingRecipients(false);
    }
    setConfirmRecipientCount(count);
    setShowSendConfirm(true);
  };

  const stoppedMidSend = Boolean(sendProgress && sendProgress.sent > 0 && !sendingCampaign);
  const totalOnFile = pagination.total;
  const isSearching = Boolean(debouncedSearch || searchTerm);

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex flex-wrap gap-3 justify-between items-center mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Newsletter Subscribers</h1>
          {!loading && !loadError && (
            <p className="text-sm text-gray-500 mt-1">
              {isSearching
                ? `${totalOnFile} matching subscriber${totalOnFile === 1 ? '' : 's'}`
                : `${totalOnFile} subscriber${totalOnFile === 1 ? '' : 's'} on file`}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={sendingCampaign}
            onClick={() => { setShowForm(!showForm); setAddError(''); }}
            className="bg-yellow-500 hover:bg-yellow-600 text-white py-2 px-4 rounded-md flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {showForm ? (
              <>
                <XMarkIcon className="h-5 w-5 mr-1" />
                Cancel
              </>
            ) : (
              <>
                <PlusIcon className="h-5 w-5 mr-1" />
                Add Subscriber
              </>
            )}
          </button>
          <button
            type="button"
            disabled={sendingCampaign}
            onClick={() => { setShowCampaignForm(!showCampaignForm); setShowSendConfirm(false); setCampaignError(''); }}
            className="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded-md flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {showCampaignForm ? (
              <>
                <XMarkIcon className="h-5 w-5 mr-1" />
                Cancel
              </>
            ) : (
              <>
                <EnvelopeIcon className="h-5 w-5 mr-1" />
                Send Campaign
              </>
            )}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={exportSubscribers}
            className="bg-gray-200 hover:bg-gray-300 text-gray-700 py-2 px-4 rounded-md flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
            title="Downloads a CSV of active (subscribed) subscribers only"
          >
            <ArrowDownTrayIcon className="h-5 w-5 mr-1" />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Add Subscriber Form - Inline */}
      {showForm && (
        <div className="bg-white rounded-xl shadow-md border border-gray-200 mb-6">
          <div className="border-b border-gray-200 px-6 py-4 flex justify-between items-center">
            <h2 className="text-xl font-semibold text-gray-800">Add New Subscriber</h2>
            <button
              onClick={() => setShowForm(false)}
              className="text-gray-400 hover:text-gray-500"
              type="button"
              aria-label="Close add subscriber form"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="p-6">
            <form onSubmit={handleAddSubscriber} noValidate className="space-y-4">
              <div>
                <label htmlFor="newsletter-new-email" className="block text-sm font-medium text-gray-700 mb-1">
                  Email Address
                </label>
                <input
                  id="newsletter-new-email"
                  type="email"
                  maxLength={EMAIL_MAX_LENGTH}
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); if (addError) setAddError(''); }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  placeholder="Enter email address"
                  autoComplete="email"
                  autoFocus
                />
              </div>

              {addError && (
                <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">{addError}</p>
              )}

              <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  disabled={addingSubscriber}
                  onClick={() => { setShowForm(false); setAddError(''); }}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingSubscriber}
                  className="px-4 py-2 bg-yellow-500 hover:bg-yellow-600 text-white rounded-md flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <CheckIcon className="h-5 w-5 mr-1" />
                  {addingSubscriber ? 'Adding…' : 'Add Subscriber'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send Campaign Form */}
      {showCampaignForm && (
        <div className="bg-white rounded-xl shadow-md border border-gray-200 mb-6">
          <div className="border-b border-gray-200 px-6 py-4 flex justify-between items-center">
            <h2 className="text-xl font-semibold text-gray-800">Send Newsletter Campaign</h2>
            <button
              onClick={() => { setShowCampaignForm(false); setShowSendConfirm(false); }}
              className="text-gray-400 hover:text-gray-500 disabled:opacity-50 disabled:cursor-not-allowed"
              type="button"
              disabled={sendingCampaign}
              aria-label="Close send campaign form"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="p-6">
            <form onSubmit={handleSendSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="campaign-subject" className="block text-sm font-medium text-gray-700 mb-1">
                  Subject
                </label>
                <input
                  id="campaign-subject"
                  type="text"
                  maxLength={SUBJECT_MAX_LENGTH}
                  disabled={sendingCampaign || showSendConfirm}
                  value={campaignSubject}
                  onChange={(e) => { setCampaignSubject(e.target.value); if (campaignError) setCampaignError(''); }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  placeholder="Enter email subject"
                  autoFocus
                />
                <p className="mt-1 text-xs text-gray-500 text-right">{campaignSubject.length}/{SUBJECT_MAX_LENGTH}</p>
              </div>

              <div>
                <label htmlFor="campaign-body" className="block text-sm font-medium text-gray-700 mb-1">
                  Message Body (HTML)
                </label>
                <textarea
                  id="campaign-body"
                  disabled={sendingCampaign || showSendConfirm}
                  maxLength={BODY_MAX_LENGTH}
                  value={campaignBody}
                  onChange={(e) => { setCampaignBody(e.target.value); if (campaignError) setCampaignError(''); }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  rows={6}
                  placeholder="Enter email HTML, e.g. <p>Your message</p>"
                />
                <p className="mt-1 text-xs text-gray-500 text-right">{campaignBody.length}/{BODY_MAX_LENGTH} — sent as the email HTML body</p>
              </div>

              <div className="text-sm text-gray-500">
                This will send, in batches of {SEND_BATCH}, to active (subscribed) subscribers only. Inactive addresses on file are skipped.
              </div>

              {sendingCampaign && sendProgress && (
                <p role="status" className="text-sm text-blue-700 bg-blue-50 border border-blue-200 rounded-md px-3 py-2">
                  Sending… {sendProgress.sent} recipient{sendProgress.sent === 1 ? '' : 's'} emailed so far. Please keep this form open and do not edit the subscriber list.
                </p>
              )}

              {campaignError && (
                <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">{campaignError}</p>
              )}

              {showSendConfirm && !sendingCampaign && (
                <div role="alertdialog" aria-label="Confirm sending this campaign" className="text-sm text-red-800 bg-red-50 border border-red-300 rounded-md px-4 py-3 space-y-2">
                  <p className="font-semibold">
                    {stoppedMidSend
                      ? 'Resume this campaign?'
                      : 'Send this campaign now?'}
                  </p>
                  <p>
                    Subject: <span className="font-medium">“{campaignSubject.trim()}”</span>
                  </p>
                  {stoppedMidSend ? (
                    <p>
                      {sendProgress.sent} recipient{sendProgress.sent === 1 ? '' : 's'} already received this campaign.
                      Resuming starts at offset {sendProgress.nextOffset} and will not re-email earlier batches, as long as the
                      subscriber list has not changed in the meantime.
                      {typeof confirmRecipientCount === 'number'
                        ? ` About ${confirmRecipientCount} active subscriber${confirmRecipientCount === 1 ? '' : 's'} are currently on file.`
                        : ''}
                    </p>
                  ) : typeof confirmRecipientCount === 'number' ? (
                    <p>
                      This will email <span className="font-semibold">{confirmRecipientCount} active subscriber{confirmRecipientCount === 1 ? '' : 's'}</span> — now, once each, in batches of {SEND_BATCH}.
                    </p>
                  ) : (
                    <p>
                      The active recipient count could not be verified (the list may be too large to count here).
                      It will go to every active (subscribed) subscriber, in batches of {SEND_BATCH}.
                    </p>
                  )}
                  <p>
                    Sending cannot be undone. Do not add, remove, or deactivate subscribers while sending is in progress,
                    or offsets may shift and some people could be emailed twice or missed.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => runSend(stoppedMidSend ? sendProgress.nextOffset : 0, stoppedMidSend ? sendProgress.sent : 0)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md"
                    >
                      {stoppedMidSend ? 'Yes, resume sending' : 'Yes, send now'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSendConfirm(false)}
                      className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 bg-white hover:bg-gray-50"
                    >
                      Back to editing
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => { setShowCampaignForm(false); setShowSendConfirm(false); setCampaignError(''); }}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={sendingCampaign}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={sendingCampaign || countingRecipients || showSendConfirm}
                >
                  {sendingCampaign ? (
                    <>
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                      Sending…
                    </>
                  ) : countingRecipients ? (
                    'Counting recipients…'
                  ) : stoppedMidSend ? (
                    <>
                      <EnvelopeIcon className="h-5 w-5 mr-1" />
                      Review resume
                    </>
                  ) : (
                    <>
                      <EnvelopeIcon className="h-5 w-5 mr-1" />
                      Review &amp; Send Campaign
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Search (server-side ?search= on email) */}
      <div className="mb-6">
        <div className="relative">
          <label htmlFor="subscriber-search" className="sr-only">Search subscribers by email</label>
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" />
          </div>
          <input
            id="subscriber-search"
            type="text"
            placeholder="Search subscribers by email..."
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {loadError && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex flex-wrap items-center gap-3">
          <p className="text-sm text-red-700 flex-1 min-w-[200px]">{loadError}</p>
          <button
            type="button"
            onClick={() => loadSubscribers(page, debouncedSearch)}
            className="bg-red-600 text-white px-4 py-2 rounded-md text-sm hover:bg-red-700 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-10">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Loading subscribers...</p>
        </div>
      ) : loadError ? null : subscribers.length === 0 ? (
        <div className="text-center py-10">
          <p className="text-gray-600">
            {isSearching
              ? 'No subscribers matching your search.'
              : 'No subscribers found. Add your first subscriber!'}
          </p>
          {!isSearching && !showForm && (
            <button
              type="button"
              onClick={() => { setShowForm(true); setAddError(''); }}
              className="mt-4 inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-yellow-500 hover:bg-yellow-600"
            >
              <PlusIcon className="h-5 w-5 mr-1" />
              Add Subscriber
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg shadow">
          <p className="lg:hidden px-4 py-2 text-xs text-gray-400 whitespace-nowrap">Swipe the table sideways to see all columns →</p>
          <table className="min-w-[960px] w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Email
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Subscribed At
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Created
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Updated
                </th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {subscribers.map((subscriber) => {
                const subscriberId = subscriber.id || subscriber._id;
                const rowBusy = actionId === subscriberId;
                return (
                  <tr key={subscriberId || subscriber.email} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <EnvelopeIcon className="h-5 w-5 text-yellow-500 mr-3" />
                        <div className="text-sm font-medium text-gray-900">{subscriber.email}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        subscriber.subscribed
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {subscriber.subscribed ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDateTime(subscriber.subscribedAt)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDateTime(subscriber.createdAt)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDateTime(subscriber.updatedAt)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button
                        type="button"
                        disabled={rowBusy || Boolean(actionId) || !subscriberId}
                        onClick={() => handleUpdateSubscriber(subscriberId, !subscriber.subscribed, subscriber.email)}
                        aria-label={`${subscriber.subscribed ? 'Deactivate' : 'Activate'} subscriber ${subscriber.email || ''}`}
                        className={`mr-3 disabled:opacity-50 disabled:cursor-not-allowed ${
                          subscriber.subscribed
                            ? 'text-red-600 hover:text-red-900'
                            : 'text-green-600 hover:text-green-900'
                        }`}
                      >
                        {subscriber.subscribed ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        disabled={rowBusy || Boolean(actionId) || !subscriberId}
                        onClick={() => handleDeleteSubscriber(subscriberId, subscriber.email)}
                        aria-label={`Delete subscriber ${subscriber.email || ''}`}
                        title="Delete subscriber"
                        className="text-red-600 hover:text-red-900 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <TrashIcon className="h-5 w-5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !loadError && <PaginationControls {...pagination} onPageChange={setPage} />}
    </div>
  );
};

export default NewsletterManagement;
