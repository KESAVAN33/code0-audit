import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaPlus, FaEdit, FaTrash, FaEye, FaToggleOn, FaToggleOff, FaCalendarAlt, FaPercent, FaRupeeSign } from 'react-icons/fa';
import Swal from 'sweetalert2';
import { useAuth } from '../../context/AuthContext';
import { API_BASE_URL } from '../../config/api';
import { readError, friendlyErrorMessage } from '../../utils/apiClient';
import PaginationControls from '../../components/PaginationControls';
import { useServerRecovery } from '../../context/ServerStatusContext';

const OffersManagement = () => {
  const [offers, setOffers] = useState([]);
  const [villas, setVillas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [actionId, setActionId] = useState(null);
  const [villasError, setVillasError] = useState('');
  const fetchSeqRef = useRef(0);
  const savingRef = useRef(false);
  const actionRef = useRef(false);
  const unauthorizedHandledRef = useRef(false);
  const formHeadingRef = useRef(null);
  const [page, setPage] = useState(1);
  const [totalOffers, setTotalOffers] = useState(0);
  const [hasMoreOffers, setHasMoreOffers] = useState(false);
  const OFFERS_PAGE_SIZE = 20;
  const [showModal, setShowModal] = useState(false);
  const [editingOffer, setEditingOffer] = useState(null);
  const [formData, setFormData] = useState({
    villaName: '',
    offerAmount: '',
    offerDateFrom: '',
    offerDateTo: '',
    title: 'Special Offer',
    description: '',
    isActive: true
  });

  const { authToken, logout, clearLoggingOut } = useAuth();
  const navigate = useNavigate();

  const handleUnauthorizedResponse = (status) => {
    if (status !== 401 && status !== 403) return false;
    if (!unauthorizedHandledRef.current) {
      unauthorizedHandledRef.current = true;
      logout();
      // Clear the stored session immediately so the redirect can never leave
      // an expired token behind (AuthContext.logout also clears it on settle).
      try {
        localStorage.removeItem('authToken');
        localStorage.removeItem('userData');
      } catch { /* storage unavailable */ }
      clearLoggingOut();
      navigate('/sign-in', { replace: true });
    }
    return true;
  };

  const getResponseError = (response, data, fallback) => {
    if (response.status === 401 || response.status === 403) {
      return 'Your session has expired. Please sign in again.';
    }
    if (response.status >= 500) return fallback;
    return readError(data, fallback);
  };

  useEffect(() => {
    if (!showModal) return;
    document.getElementById('offer-form-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    formHeadingRef.current?.focus({ preventScroll: true });
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape' || savingRef.current) return;
      closeOfferForm();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showModal]);

  // Fetch offers (server-paginated)
  const fetchOffers = async (pageToLoad = page) => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/offers?page=${pageToLoad}&pageSize=${OFFERS_PAGE_SIZE}`, {
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json().catch(() => ({}));
      if (seq !== fetchSeqRef.current) return;
      if (response.ok) {
        setOffers(data.offers || []);
        setTotalOffers(data.pagination?.total || (data.offers || []).length);
        setHasMoreOffers(Boolean(data.pagination?.hasMore));
        setLoadError('');
      } else {
        if (handleUnauthorizedResponse(response.status)) {
          setLoadError('Your session has expired. Please sign in again.');
          return;
        }
        throw new Error(getResponseError(response, data, 'Offers could not be loaded. Please try again.'));
      }
    } catch (error) {
      if (seq !== fetchSeqRef.current) return;
      setLoadError(friendlyErrorMessage(error, 'Offers could not be loaded. Please try again.'));
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  };

  // Fetch villas
  const fetchVillas = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/villas`, {
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setVillas(data.villas || []);
        setVillasError('');
      } else {
        if (handleUnauthorizedResponse(response.status)) {
          setVillasError('Your session has expired. Please sign in again.');
          return;
        }
        const data = await response.json().catch(() => ({}));
        throw new Error(getResponseError(response, data, 'Villas could not be loaded. Please try again.'));
      }
    } catch (error) {
      // No popup: the offers load-error banner already signals the outage,
      // and server recovery below retries this fetch automatically. The
      // inline notice in the form explains why the villa picker is empty.
      setVillasError(friendlyErrorMessage(error, 'Villas could not be loaded. Please try again.'));
    }
  };

  useEffect(() => {
    fetchOffers();
    fetchVillas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useServerRecovery(() => {
    fetchOffers();
    if (villas.length === 0) fetchVillas();
  });

  // Handle form submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    // Client-side mirror of the backend rules, with inline errors.
    const amountText = String(formData.offerAmount ?? '').trim();
    const amount = Number(amountText);
    const validAmount = /^\d+(\.\d{1,2})?$/.test(amountText) && Number.isFinite(amount) && amount > 0;
    const isValidDateInput = (v) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) return false;
      const [y, m, d] = v.split('-').map(Number);
      const parsed = new Date(Date.UTC(y, m - 1, d));
      return parsed.getUTCFullYear() === y && parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d;
    };
    if (!formData.villaName) { setFormError('Please select a villa.'); return; }
    if (!validAmount) {
      setFormError('Offer amount must be a number greater than 0 (up to 2 decimal places) — it is the final per-night price.'); return;
    }
    if (!formData.offerDateFrom || !formData.offerDateTo) { setFormError('Please set both the start and end dates.'); return; }
    if (!isValidDateInput(formData.offerDateFrom) || !isValidDateInput(formData.offerDateTo)) {
      setFormError('Please enter valid start and end dates.'); return;
    }
    if (formData.offerDateTo <= formData.offerDateFrom) { setFormError('Offer end date must be after the start date.'); return; }
    if ((formData.title || '').length > 100) { setFormError('Offer title must be 100 characters or fewer.'); return; }
    if ((formData.description || '').length > 500) { setFormError('Description must be 500 characters or fewer.'); return; }
    setFormError('');
    savingRef.current = true;
    setSaving(true);

    try {
      const wasEditing = Boolean(editingOffer);
      const offerId = wasEditing ? (editingOffer.id || editingOffer._id) : '';
      const url = wasEditing
        ? `${API_BASE_URL}/api/admin/offers/${offerId}`
        : `${API_BASE_URL}/api/admin/offers`;

      const method = wasEditing ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ...formData, offerAmount: amountText })
      });

      if (response.ok) {
        Swal.fire('Success', `Offer ${wasEditing ? 'updated' : 'created'} successfully`, 'success');
        setShowModal(false);
        setEditingOffer(null);
        resetForm();
        if (!wasEditing && page !== 1) {
          setPage(1);
          fetchOffers(1);
        } else {
          fetchOffers(page);
        }
      } else {
        if (handleUnauthorizedResponse(response.status)) return;
        const errorData = await response.json().catch(() => ({}));
        // The Go backend reports validation failures as { "error": "..." }; surfacing
        // that beats the generic "Failed to save offer".
        throw new Error(getResponseError(response, errorData, 'Failed to save the offer. Please try again.'));
      }
    } catch (error) {
      Swal.fire('Error', friendlyErrorMessage(error, 'Failed to save the offer. Please try again.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // Handle delete
  const handleDelete = async (offerId) => {
    if (actionRef.current) return;
    actionRef.current = true;
    try {
      const result = await Swal.fire({
        title: 'Are you sure?',
        text: 'This will permanently delete the offer!',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Yes, delete it!'
      });

      if (!result.isConfirmed) return;
      setActionId(offerId);
      const response = await fetch(`${API_BASE_URL}/api/admin/offers/${offerId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        Swal.fire('Deleted!', 'Offer has been deleted.', 'success');
        // Deleting the last row of a later page would strand an empty page.
        if (offers.length === 1 && page > 1) {
          setPage(page - 1);
          fetchOffers(page - 1);
        } else {
          fetchOffers();
        }
      } else {
        if (handleUnauthorizedResponse(response.status)) return;
        const errorData = await response.json().catch(() => ({}));
        throw new Error(getResponseError(response, errorData, 'Failed to delete the offer. Please try again.'));
      }
    } catch (error) {
      Swal.fire('Error', friendlyErrorMessage(error, 'Failed to delete the offer. Please try again.'), 'error');
    } finally {
      actionRef.current = false;
      setActionId(null);
    }
  };

  // Handle toggle status
  const handleToggleStatus = async (offerId, currentStatus) => {
    if (actionRef.current) return;
    actionRef.current = true;
    setActionId(offerId);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/offers/${offerId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ isActive: !currentStatus })
      });

      if (response.ok) {
        Swal.fire('Success', `Offer ${!currentStatus ? 'activated' : 'deactivated'} successfully`, 'success');
        fetchOffers();
      } else {
        if (handleUnauthorizedResponse(response.status)) return;
        const errorData = await response.json().catch(() => ({}));
        throw new Error(getResponseError(response, errorData, 'Failed to update offer status. Please try again.'));
      }
    } catch (error) {
      Swal.fire('Error', friendlyErrorMessage(error, 'Failed to update offer status. Please try again.'), 'error');
    } finally {
      actionRef.current = false;
      setActionId(null);
    }
  };

  // Reset form
  const resetForm = () => {
    setFormData({
      villaName: '',
      offerAmount: '',
      offerDateFrom: '',
      offerDateTo: '',
      title: 'Special Offer',
      description: '',
      isActive: true
    });
  };

  const closeOfferForm = () => {
    if (savingRef.current) return;
    setShowModal(false);
    setEditingOffer(null);
    setFormError('');
    resetForm();
  };

  // Calendar date <-> input value helpers. Offer dates are calendar days, so
  // never shift them through the browser's local timezone.
  const toDateInputValue = (value) => {
    if (!value) return '';
    const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '';
    return parsed.toISOString().slice(0, 10);
  };

  // Handle edit
  const handleEdit = (offer) => {
    setFormError('');
    setEditingOffer(offer);
    setFormData({
      villaName: offer.villaName || '',
      offerAmount: offer.offerAmount != null ? String(offer.offerAmount) : '',
      offerDateFrom: toDateInputValue(offer.offerDateFrom),
      offerDateTo: toDateInputValue(offer.offerDateTo),
      title: offer.title || 'Special Offer',
      description: offer.description || '',
      isActive: offer.isActive !== undefined ? offer.isActive : true
    });
    setShowModal(true);
  };

  // Get villa name by ID
  const getVillaName = (villaName) => {
    return villaName || 'Unknown Villa';
  };

  // Get villa pricing for strikethrough display. Exact name match first —
  // a partial match can pick the wrong villa (e.g. "Lavish Villa" hitting
  // "Lavish Villa 1").
  const getVillaPricing = (villaName) => {
    const needle = (villaName || '').toLowerCase();
    const villa = villas.find(v => v.name && v.name.toLowerCase() === needle)
      || villas.find(v => v.name && v.name.toLowerCase().includes(needle));
    if (villa) {
      return {
        weekdayPrice: villa.weekdayPrice || villa.price || 0,
        weekendPrice: villa.weekendPrice || 0
      };
    }
    return { weekdayPrice: 0, weekendPrice: 0 };
  };

  // The amount entered here is the FINAL per-night price after the offer,
  // not a discount subtracted from the price. It can never raise the price.
  const calculateOfferPrice = (originalPrice, offer) => {
    const finalPrice = Number(offer.offerAmount) || 0;
    if (finalPrice <= 0) return originalPrice;
    return Math.min(originalPrice, finalPrice);
  };

  // Format calendar dates without a local-timezone day shift.
  const formatDate = (dateString) => {
    const match = dateString ? String(dateString).match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
    const d = match
      ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
      : new Date(dateString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC'
    });
  };

  return (
    <div className="p-6">
      <div className="flex flex-wrap gap-3 justify-between items-center mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800 min-w-0">Offers Management</h1>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setEditingOffer(null);
            setFormError('');
            setShowModal(true);
          }}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
        >
          <FaPlus /> Add New Offer
        </button>
      </div>

      {loadError && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex flex-wrap items-center gap-3">
          <p className="text-sm text-red-700 flex-1 min-w-[200px]">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchOffers()}
            className="bg-red-600 text-white px-4 py-2 rounded-md text-sm hover:bg-red-700 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Offers List */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        {loading ? (
          <div className="p-8 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading offers...</p>
          </div>
        ) : offers.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <FaCalendarAlt className="mx-auto h-12 w-12 text-gray-400 mb-4" />
            <p>No offers found. Create your first offer!</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <p className="sm:hidden px-4 py-2 text-xs text-gray-400 whitespace-nowrap">Swipe the table sideways to see all columns →</p>
            <table className="min-w-[680px] w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Villa</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Pricing</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Offer Price</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Valid Period</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Title</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {offers.map((offer) => {
                  const villaName = getVillaName(offer.villaName);
                  const pricing = getVillaPricing(offer.villaName);
                  const weekdayOfferPrice = calculateOfferPrice(pricing.weekdayPrice, offer);
                  const weekendOfferPrice = calculateOfferPrice(pricing.weekendPrice, offer);

                  return (
                    <tr key={offer.id || offer._id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{villaName}</div>
                        <div className="text-sm text-gray-500">{offer.description}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm">
                          <div className="mb-1">
                            <span className="text-gray-500">Weekday: </span>
                            <span className="line-through text-red-500">₹{pricing.weekdayPrice.toLocaleString()}</span>
                            <span className="ml-2 text-green-600 font-semibold">₹{weekdayOfferPrice.toLocaleString()}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">Weekend: </span>
                            <span className="line-through text-red-500">₹{pricing.weekendPrice.toLocaleString()}</span>
                            <span className="ml-2 text-green-600 font-semibold">₹{weekendOfferPrice.toLocaleString()}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm">
                          <div className="flex items-center text-green-600">
                            <FaRupeeSign className="mr-1" />
                            {offer.offerAmount == null ? '—' : `₹${Number(offer.offerAmount).toLocaleString()} /night final`}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        <div>{formatDate(offer.offerDateFrom)}</div>
                        <div className="text-gray-500">to {formatDate(offer.offerDateTo)}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
                          {offer.title || 'Special Offer'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={Boolean(actionId)}
                          aria-pressed={Boolean(offer.isActive)}
                          aria-label={`${offer.isActive ? 'Deactivate' : 'Activate'} offer for ${villaName}`}
                          onClick={() => handleToggleStatus(offer.id || offer._id, offer.isActive)}
                          className={`flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                            offer.isActive
                              ? 'bg-green-100 text-green-800 hover:bg-green-200'
                              : 'bg-red-100 text-red-800 hover:bg-red-200'
                          }`}
                        >
                          {offer.isActive ? <FaToggleOn /> : <FaToggleOff />}
                          {offer.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleEdit(offer)}
                            className="text-blue-600 hover:text-blue-900 transition-colors"
                            title="Edit Offer"
                            aria-label={`Edit offer for ${villaName}`}
                          >
                            <FaEdit />
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(actionId) || saving}
                            onClick={() => handleDelete(offer.id || offer._id)}
                            className="text-red-600 hover:text-red-900 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Delete Offer"
                            aria-label={`Delete offer for ${villaName}`}
                          >
                            <FaTrash />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <PaginationControls
          page={page}
          pageSize={OFFERS_PAGE_SIZE}
          total={totalOffers}
          hasMore={hasMoreOffers}
          onPageChange={(p) => {
            setPage(p);
            fetchOffers(p);
          }}
        />
      </div>

      {/* Add/Edit Offer — inline panel (was modal) */}
      {showModal && (
        <div id="offer-form-panel" role="region" aria-labelledby="offer-form-title" className="scroll-mt-32 bg-white rounded-xl shadow-md border border-blue-300 mb-6">
            <div className="p-6">
              <h2 id="offer-form-title" ref={formHeadingRef} tabIndex={-1} className="text-xl font-bold text-gray-800 mb-6 focus:outline-none">
                {editingOffer ? 'Edit Offer' : 'Add New Offer'}
              </h2>
              
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {/* Villa Selection */}
                {villasError && (
                  <div role="alert" className="bg-red-50 border border-red-200 rounded-md p-3 flex flex-wrap items-center gap-2">
                    <p className="text-sm text-red-700 flex-1 min-w-[160px]">{villasError}</p>
                    <button
                      type="button"
                      onClick={() => fetchVillas()}
                      className="bg-red-600 text-white px-3 py-1.5 rounded-md text-xs hover:bg-red-700 transition-colors"
                    >
                      Retry villas
                    </button>
                  </div>
                )}
                <div>
                  <label htmlFor="offer-villa" className="block text-sm font-medium text-gray-700 mb-1">Villa Name</label>
                  <select
                    id="offer-villa"
                    value={formData.villaName}
                    onChange={(e) => setFormData((prev) => ({ ...prev, villaName: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">Select Villa</option>
                    {villas.map((villa) => (
                      <option key={villa.id || villa._id} value={villa.name}>
                        {villa.name} - ₹{villa.weekdayPrice || villa.price || 0}/night
                      </option>
                    ))}
                  </select>
                </div>

                {/* Offer Amount */}
                <div>
                  <label htmlFor="offer-amount" className="block text-sm font-medium text-gray-700 mb-1">Final Price After Offer (₹ per night)</label>
                  <input
                    id="offer-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    value={formData.offerAmount}
                    onChange={(e) => setFormData((prev) => ({ ...prev, offerAmount: e.target.value }))}
                    placeholder="e.g. 35000 — final price per night after offer"
                    className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                  />
                  <p className="mt-1 text-xs text-gray-500">This is the actual per-night price the guest pays during the offer dates — not a discount amount. It never increases the villa price.</p>
                </div>

                {/* Valid From */}
                <div>
                  <label htmlFor="offer-from" className="block text-sm font-medium text-gray-700 mb-1">Valid From</label>
                  <input
                    id="offer-from"
                    type="date"
                    value={formData.offerDateFrom}
                    onChange={(e) => setFormData((prev) => ({ ...prev, offerDateFrom: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* Valid To */}
                <div>
                  <label htmlFor="offer-to" className="block text-sm font-medium text-gray-700 mb-1">Valid To</label>
                  <input
                    id="offer-to"
                    type="date"
                    value={formData.offerDateTo}
                    onChange={(e) => setFormData((prev) => ({ ...prev, offerDateTo: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* Title */}
                <div>
                  <label htmlFor="offer-title" className="block text-sm font-medium text-gray-700 mb-1">Offer Title</label>
                  <input
                    id="offer-title"
                    type="text"
                    maxLength={100}
                    value={formData.title}
                    onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                    placeholder="Enter offer title"
                    className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* Description */}
                <div>
                  <label htmlFor="offer-description" className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea
                    id="offer-description"
                    maxLength={500}
                    value={formData.description}
                    onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Enter offer description"
                    rows="3"
                    className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                  ></textarea>
                </div>

                {/* Active Status */}
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="isActive"
                    checked={formData.isActive}
                    onChange={(e) => setFormData((prev) => ({ ...prev, isActive: e.target.checked }))}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                  <label htmlFor="isActive" className="ml-2 block text-sm text-gray-900">
                    Active
                  </label>
                </div>

                {formError && (
                  <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">{formError}</p>
                )}

                {/* Buttons */}
                <div className="flex gap-3 pt-4">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving ? 'Saving...' : (editingOffer ? 'Update Offer' : 'Create Offer')}
                  </button>
                  <button
                    type="button"
                    onClick={closeOfferForm}
                    disabled={saving}
                    className="flex-1 bg-gray-300 hover:bg-gray-400 text-gray-700 py-2 px-4 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
        </div>
      )}
    </div>
  );
};

export default OffersManagement;
