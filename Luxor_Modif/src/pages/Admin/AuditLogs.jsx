import React, { useState, useEffect, useRef } from 'react';
import { friendlyErrorMessage } from "../../utils/apiClient"
import { API_BASE_URL } from '../../config/api';
import { useAuth } from '../../context/AuthContext';
import PaginationControls from '../../components/PaginationControls';
import { useServerRecovery } from '../../context/ServerStatusContext';

// Every entity value utils.RecordAudit actually writes (admin_controller,
// amenities/villa_info/blocked/offer/newsletter/cancel/booking controllers).
const ENTITIES = ['all', 'villa', 'villa_info', 'villa_amenity', 'booking', 'user', 'offer', 'blocked_date', 'cancel_request', 'newsletter'];

// Every action utils.RecordAudit currently writes; the API filters by exact
// action name. Kept in sync with golang-backend RecordAudit call sites.
const ACTIONS = [
  'all',
  'amenity.create', 'amenity.update', 'amenity.delete',
  'blocked_date.create', 'blocked_date.delete',
  'booking.manual_create', 'booking.status_update',
  'cancel_request.process',
  'newsletter.create', 'newsletter.update', 'newsletter.delete', 'newsletter.export', 'newsletter.send',
  'offer.create', 'offer.update', 'offer.delete', 'offer.toggle_status',
  'user.create', 'user.update', 'user.delete',
  'villa.create', 'villa.update', 'villa.delete', 'villa.images_update', 'villa.image_delete',
  'villa_info.create', 'villa_info.update', 'villa_info.delete',
];

// Details arrive as a JSON object (datatypes.JSON) or null for delete actions;
// tolerate a JSON string or plain text too. Rendered below only as React text
// (never innerHTML), so user-entered names/emails in details cannot inject markup.
const SECRET_KEY_RE = /(password|passwd|token|secret|otp|authorization|api[-_]?key|credential|signature|private[-_]?key|cvv|card[-_]?number)/i;
const redactSecrets = (value) => {
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRET_KEY_RE.test(k) ? '[redacted]' : redactSecrets(v)]));
  }
  return value;
};
const parseDetails = (details) => {
  if (details == null || details === '') return null;
  if (typeof details === 'string') {
    const trimmed = details.trim();
    if (!trimmed) return null;
    try { return JSON.parse(trimmed); } catch { return trimmed; }
  }
  return details;
};
const isEmptyDetailText = (text) => !text || text === '{}' || text === '[]' || text === 'null' || text === 'undefined';
const detailSummary = (details) => {
  const parsed = parseDetails(details);
  if (parsed == null) return '—';
  if (typeof parsed === 'string') return isEmptyDetailText(parsed.trim()) ? '—' : parsed;
  try {
    const text = JSON.stringify(redactSecrets(parsed));
    return isEmptyDetailText(text) ? '—' : text;
  } catch { return '—'; }
};
const detailFull = (details) => {
  const parsed = parseDetails(details);
  if (parsed == null) return '—';
  if (typeof parsed === 'string') return isEmptyDetailText(parsed.trim()) ? '—' : parsed;
  try {
    const text = JSON.stringify(redactSecrets(parsed), null, 2);
    return isEmptyDetailText(text) ? '—' : text;
  } catch { return detailSummary(details); }
};

const AuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entity, setEntity] = useState('all');
  const [action, setAction] = useState('all');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, hasMore: false });
  const [reloadKey, setReloadKey] = useState(0);
  const [expandedId, setExpandedId] = useState(null);
  const fetchSeqRef = useRef(0);
  const { authToken } = useAuth();

  // Consistent 12-hour AM/PM timestamp, same style as Bookings' Booking Date.
  const formatWhen = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    // Always show India Standard Time (Asia/Kolkata) in 12-hour AM/PM form,
    // regardless of the viewer's device timezone.
    const time = d.toLocaleTimeString('en-IN', {
      hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
    }).toUpperCase();
    const date = d.toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
    });
    return `${date}, ${time}`;
  };

  const loadLogs = async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (entity !== 'all') params.set('entity', entity);
      if (action !== 'all') params.set('action', action);
      const res = await fetch(`${API_BASE_URL}/api/admin/audit-logs?${params}`, {
        headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (seq !== fetchSeqRef.current) return; // stale response; a newer fetch owns the UI
      if (!res.ok) {
        throw new Error(res.status === 401
          ? 'Your session has expired. Please sign in again.'
          : (data.error || data.message || `Failed to load audit logs (${res.status})`));
      }
      const rows = Array.isArray(data.auditLogs) ? data.auditLogs : [];
      setLogs(rows);
      setPagination(data.pagination || { page, pageSize: 20, total: rows.length, hasMore: false });
      setExpandedId((prev) => (prev && rows.some((r) => String(r.id) === String(prev)) ? prev : null));
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setError(friendlyErrorMessage(err, 'Failed to load audit logs. Please try again.'));
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, entity, action, authToken, reloadKey]);

  // Server recovered from an outage: reload the current list automatically.
  useServerRecovery(() => {
    loadLogs();
  });

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Audit Logs</h1>
          <p className="text-sm text-gray-500">Who created, edited, approved, cancelled or deleted what — and when. Records are append-only.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <select
            aria-label="Filter by entity"
            className="w-full sm:w-auto min-w-0 border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={entity}
            onChange={(e) => { setEntity(e.target.value); setPage(1); setExpandedId(null); }}
          >
            {ENTITIES.map((e) => (
              <option key={e} value={e}>{e === 'all' ? 'All entities' : e}</option>
            ))}
          </select>
          <select
            aria-label="Filter by action"
            className="w-full sm:w-auto min-w-0 border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={action}
            onChange={(e) => { setAction(e.target.value); setPage(1); setExpandedId(null); }}
          >
            {ACTIONS.map((a) => (
              <option key={a} value={a}>{a === 'all' ? 'All actions' : a}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={loading}
            onClick={() => { if (!loading) setReloadKey((k) => k + 1); }}
            className="shrink-0 border border-gray-300 rounded-md px-3 py-2 text-sm bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
          <span className="ml-3 text-gray-500">Loading audit logs…</span>
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-md p-4" role="alert">
          {error}{' '}
          <button type="button" className="underline font-medium" disabled={loading} onClick={() => { if (!loading) setReloadKey((k) => k + 1); }}>Retry</button>
        </div>
      ) : logs.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500">
          {pagination.total > 0
            ? 'No audit entries on this page — try the previous page.'
            : 'No audit entries yet for this filter. Actions you take in the admin panel will appear here.'}
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <p className="sm:hidden px-4 pt-3 text-xs text-gray-400">Swipe the table sideways to see all columns →</p>
          <div className="overflow-x-auto">
            <table className="min-w-[680px] w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left font-medium text-gray-600">When</th>
                  <th scope="col" className="px-4 py-3 text-left font-medium text-gray-600">Actor</th>
                  <th scope="col" className="px-4 py-3 text-left font-medium text-gray-600">Action</th>
                  <th scope="col" className="px-4 py-3 text-left font-medium text-gray-600">Entity</th>
                  <th scope="col" className="px-4 py-3 text-left font-medium text-gray-600">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {logs.map((log, index) => {
                  const rowKey = log.id ? String(log.id) : `row-${index}`;
                  const summary = detailSummary(log.details);
                  const expanded = expandedId === rowKey;
                  return (
                    <React.Fragment key={rowKey}>
                      <tr className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatWhen(log.createdAt)}</td>
                        <td className="px-4 py-3 break-all min-w-[160px]">{log.actorEmail || 'unknown'}{log.actorRole ? <span className="block text-xs text-gray-400">{log.actorRole}</span> : null}</td>
                        <td className="px-4 py-3 whitespace-nowrap font-medium">{log.action || '—'}</td>
                        <td className="px-4 py-3 break-all min-w-[140px]">{log.entity || '—'}<span className="block text-xs text-gray-400 font-mono break-all">{log.entityId ? String(log.entityId) : '—'}</span></td>
                        <td className="px-4 py-3 text-xs text-gray-500">
                          <span className="block max-w-xs truncate" title={summary}>{summary}</span>
                          {summary !== '—' && (
                            <button
                              type="button"
                              aria-expanded={expanded}
                              aria-controls={`audit-details-${rowKey}`}
                              onClick={() => setExpandedId(expanded ? null : rowKey)}
                              className="mt-1 text-blue-600 underline font-medium"
                            >
                              {expanded ? 'Hide details' : 'Show details'}
                            </button>
                          )}
                        </td>
                      </tr>
                      {expanded && (
                        <tr>
                          <td colSpan={5} className="px-4 py-3 bg-gray-50">
                            <pre id={`audit-details-${rowKey}`} className="whitespace-pre-wrap break-all text-xs text-gray-700">{detailFull(log.details)}</pre>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PaginationControls {...pagination} onPageChange={(p) => { if (!loading) { setPage(p); setExpandedId(null); } }} />
    </div>
  );
};

export default AuditLogs;
