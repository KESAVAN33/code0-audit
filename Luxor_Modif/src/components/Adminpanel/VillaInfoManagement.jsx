import React, { useState, useEffect, useRef } from 'react';
import { friendlyErrorMessage, readError } from "../../utils/apiClient"
import { formatTime12h } from "../../utils/time"
import { API_BASE_URL } from '../../config/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useServerRecovery } from '../../context/ServerStatusContext';
import {
  PencilIcon,
  TrashIcon,
  PlusIcon,
  XMarkIcon,
  HomeIcon,
  MapPinIcon,
  DocumentTextIcon,
} from '@heroicons/react/24/outline';

// VillaInfo.rules and VillaAmenity.amenities are JSONB string lists. Normalise
// defensively (array, JSON string, or single string) so rendering, counting and
// edit round-trips never treat a stored string as a character list.
function toStringList(value) {
  let list = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      list = Array.isArray(parsed) ? parsed : [value];
    } catch {
      list = [value];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => (typeof item === 'string' ? item : item == null ? '' : String(item)))
    .filter((item) => item.trim() !== '');
}

const SESSION_EXPIRED_MESSAGE = 'Your session has expired. Please sign in again.';
const BLOCKED_SAVE_ERROR = 'Failed to save villa information. Please try again.';
// Server response errors already carry a readable message. Only network
// exceptions should be run through friendlyErrorMessage (which maps browser
// "Failed to fetch" TypeErrors); otherwise a backend 500 whose text happens to
// contain "Failed to fetch ..." would be misreported as a connection outage.
class ResponseError extends Error {}
const readableError = (error, fallback) => {
  if (error instanceof ResponseError) {
    const msg = typeof error.message === 'string' ? error.message.trim() : '';
    return msg && !/<[a-z][\s\S]*>/i.test(msg) ? msg : fallback;
  }
  return friendlyErrorMessage(error, fallback);
};

// The picker offers on-the-hour slots, but a stored value may be off-grid
// (e.g. "14:30") or already 12-hour. Keep the stored value selectable so
// editing never silently shows a blank select or overwrites it on save.
function buildTimeOptions(current) {
  const options = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`);
  const value = typeof current === 'string' ? current.trim() : '';
  if (value && !options.includes(value)) options.unshift(value);
  return options;
}

const VillaInfoManagement = () => {
  const [villaInfos, setVillaInfos] = useState([]);
  const [villas, setVillas] = useState([]);
  const [amenities, setAmenities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [amenitiesError, setAmenitiesError] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fetchSeqRef = useRef(0);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const addButtonRef = useRef(null);
  const formPanelRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const deleteCancelRef = useRef(null);
  const lastFocusedRef = useRef(null);
  const [showModal, setShowModal] = useState(false);
  const [editingVillaInfo, setEditingVillaInfo] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  // Mirrors models.VillaInfo only: villaId, villaName (derived server-side from
  // the villa row), checkIn/checkOut, description, address, contactPhone,
  // mapLocation, and rules (stored from `amenities` below).
  const emptyForm = {
    villaId: '',
    villaName: '',
    checkIn: '14:00',
    checkOut: '12:00',
    contactPhone: '',
    fullDescription: '',
    amenities: [],
    location: { address: '', mapUrl: '' },
  };
  const [formData, setFormData] = useState(emptyForm);
  const [deleteConfirmation, setDeleteConfirmation] = useState(null);
  const { authToken } = useAuth();
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState('basic');

  const fetchData = async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setLoadError('');
    try {
      // Villa-info list and villas are unpaginated on the backend (Find all);
      // admin amenities is paginated (default 50, max 100), so ask for 100.
      const [villaInfoResult, villasResult, amenitiesResult] = await Promise.allSettled([
        fetch(`${API_BASE_URL}/api/villa-info`, {
          // Backend sends Cache-Control: public, max-age=60 on this GET, so a
          // default-cache refetch right after save serves pre-save data.
          cache: 'no-store',
          headers: { 'Authorization': `Bearer ${authToken}`, 'Content-Type': 'application/json' },
        }),
        fetch(`${API_BASE_URL}/api/villas`, {
          headers: { 'Authorization': `Bearer ${authToken}`, 'Content-Type': 'application/json' },
        }),
        fetch(`${API_BASE_URL}/api/admin/amenities?pageSize=100`, {
          headers: { 'Authorization': `Bearer ${authToken}`, 'Content-Type': 'application/json' },
        }),
      ]);
      if (seq !== fetchSeqRef.current) return;

      const parseResult = async (result, fallback) => {
        if (result.status === 'rejected') {
          throw result.reason instanceof Error ? result.reason : new Error(fallback);
        }
        const res = result.value;
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.success === false) {
          if (res.status === 401) throw new ResponseError(SESSION_EXPIRED_MESSAGE);
          throw new ResponseError(readError(data, fallback));
        }
        return data;
      };

      const [villaInfoData, villasData] = await Promise.all([
        parseResult(villaInfoResult, 'Failed to load villa information'),
        parseResult(villasResult, 'Failed to load villas'),
      ]);
      if (seq !== fetchSeqRef.current) return;

      setVillaInfos(
        Array.isArray(villaInfoData) ? villaInfoData
          : Array.isArray(villaInfoData.data) ? villaInfoData.data
          : Array.isArray(villaInfoData.villaInfo) ? villaInfoData.villaInfo
          : []
      );
      setVillas(
        Array.isArray(villasData) ? villasData
          : Array.isArray(villasData.villas) ? villasData.villas
          : Array.isArray(villasData.data) ? villasData.data
          : []
      );
      setLoadError('');

      // Amenities only feed the Amenities tab; their failure must not blank
      // the villa-info list or the villa picker.
      try {
        const amenitiesData = await parseResult(amenitiesResult, 'Failed to load amenities');
        if (seq !== fetchSeqRef.current) return;
        setAmenities(
          Array.isArray(amenitiesData.data) ? amenitiesData.data
            : Array.isArray(amenitiesData.amenities) ? amenitiesData.amenities
            : []
        );
        setAmenitiesError(false);
      } catch {
        if (seq === fetchSeqRef.current) setAmenitiesError(true);
      }
    } catch (error) {
      if (seq !== fetchSeqRef.current) return;
      setLoadError(readableError(error, 'Failed to load villa information. Please try again.'));
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useServerRecovery(() => {
    fetchData();
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    if (name.includes('.')) {
      const [parent, child] = name.split('.');
      setFormData((prev) => ({
        ...prev,
        [parent]: {
          ...prev[parent],
          [child]: value
        }
      }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleAmenityChange = (amenityName) => {
    setFormData((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenityName)
        ? prev.amenities.filter((a) => a !== amenityName)
        : [...prev.amenities, amenityName]
    }));
  };

  const handleVillaSelect = (e) => {
    const villaId = e.target.value;
    const selectedVilla = villas.find((v) => String(v.id || v._id || '') === String(villaId));

    if (selectedVilla) {
      setFormData((prev) => ({
        ...prev,
        villaId: String(selectedVilla.id || selectedVilla._id || ''),
        villaName: selectedVilla.name || '',
      }));
    } else {
      setFormData((prev) => ({ ...prev, villaId: '', villaName: '' }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    // Backend requires only a villaId that resolves to a real villa row
    // (CreateVillaInfo 400s otherwise and derives villaName itself; Update
    // needs villaId for the same lookup). Everything else is optional text.
    const villaIdToSend = formData.villaId || editingVillaInfo?.villaId || '';
    if (!villaIdToSend) {
      setFormError('Please select a villa.');
      setActiveTab('basic');
      return;
    }
    const description = (formData.fullDescription || '').trim();
    if (description.length > 10000) {
      setFormError('Description must be at most 10,000 characters.');
      setActiveTab('description');
      return;
    }
    const contactPhone = (formData.contactPhone || '').trim();
    if (contactPhone.length > 50) {
      setFormError('Contact phone must be at most 50 characters.');
      setActiveTab('basic');
      return;
    }
    setFormError('');
    savingRef.current = true;
    setSaving(true);
    try {
      const vInfoId = editingVillaInfo ? (editingVillaInfo.id || editingVillaInfo._id || '') : '';
      const rules = (formData.amenities || [])
        .map((item) => String(item).trim())
        .filter((item) => item !== '');
      const payload = {
        villaId: villaIdToSend,
        villaName: (formData.villaName || editingVillaInfo?.villaName || '').trim(),
        rules,
        checkIn: formData.checkIn || '14:00',
        checkOut: formData.checkOut || '12:00',
        description,
        address: (formData.location?.address || '').trim(),
        contactPhone,
        mapLocation: (formData.location?.mapUrl || '').trim()
      };
      const url = editingVillaInfo
        ? `${API_BASE_URL}/api/admin/villa-info/${vInfoId}`
        : `${API_BASE_URL}/api/admin/villa-info`;
      const method = editingVillaInfo ? 'PUT' : 'POST';
      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const errorData = await response.json().catch(() => ({}));
      if (!response.ok || errorData.success === false) {
        if (response.status === 401) throw new ResponseError(SESSION_EXPIRED_MESSAGE);
        throw new ResponseError(readError(errorData, BLOCKED_SAVE_ERROR));
      }

      addToast({
        type: 'success',
        message: `Villa information ${editingVillaInfo ? 'updated' : 'created'} successfully!`,
      });

      closeModal();
      fetchData();
    } catch (error) {
      setFormError(readableError(error, BLOCKED_SAVE_ERROR));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/villa-info/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
      });

      const errorData = await response.json().catch(() => ({}));
      if (!response.ok || errorData.success === false) {
        if (response.status === 401) throw new ResponseError(SESSION_EXPIRED_MESSAGE);
        throw new ResponseError(readError(errorData, 'Failed to delete villa info'));
      }

      addToast({
        type: 'success',
        message: 'Villa information deleted successfully!',
      });

      setDeleteConfirmation(null);
      restoreTriggerFocus();
      fetchData();
    } catch (error) {
      addToast({
        type: 'error',
        message: readableError(error, 'Failed to delete villa information. Please try again.'),
      });
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const openEditModal = (villaInfo) => {
    lastFocusedRef.current = document.activeElement;
    setFormError('');
    setEditingVillaInfo(villaInfo);
    setFormData({
      ...emptyForm,
      villaId: villaInfo.villaId || '',
      villaName: villaInfo.villaName || '',
      fullDescription: villaInfo.description || '',
      amenities: toStringList(villaInfo.rules),
      location: {
        ...emptyForm.location,
        address: villaInfo.address || '',
        mapUrl: villaInfo.mapLocation || ''
      },
      checkIn: villaInfo.checkIn || '14:00',
      checkOut: villaInfo.checkOut || '12:00',
      contactPhone: villaInfo.contactPhone || ''
    });
    setShowModal(true);
  };

  const openCreateModal = () => {
    lastFocusedRef.current = document.activeElement;
    setFormError('');
    setEditingVillaInfo(null);
    setFormData({ ...emptyForm, location: { ...emptyForm.location } });
    setShowModal(true);
  };

  const restoreTriggerFocus = () => {
    window.setTimeout(() => {
      const el = lastFocusedRef.current;
      if (el && document.contains(el)) el.focus();
      else addButtonRef.current?.focus();
    }, 0);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingVillaInfo(null);
    setFormError('');
    setActiveTab('basic');
    restoreTriggerFocus();
  };

  const openDeleteConfirm = (villaInfo) => {
    lastFocusedRef.current = document.activeElement;
    setDeleteConfirmation(villaInfo);
  };

  const closeDeleteConfirm = () => {
    if (deletingRef.current) return;
    setDeleteConfirmation(null);
    restoreTriggerFocus();
  };

  // Focus and reveal the inline create/edit panel when it opens, and let
  // Escape close it (unless a save is in flight).
  useEffect(() => {
    if (!showModal) return;
    const panel = formPanelRef.current;
    if (panel) {
      panel.scrollIntoView?.({ block: 'nearest' });
      const first = panel.querySelector('select:not([disabled]), input:not([disabled]), textarea:not([disabled])');
      (first || panel).focus?.();
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !savingRef.current) {
        e.preventDefault();
        closeModal();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showModal]);

  // Accessible delete dialog: initial focus, Escape/backdrop close, and a
  // Tab focus trap while it is open.
  useEffect(() => {
    if (!deleteConfirmation) return;
    deleteCancelRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (!deletingRef.current) {
          e.preventDefault();
          closeDeleteConfirm();
        }
        return;
      }
      if (e.key !== 'Tab') return;
      const dialog = deleteDialogRef.current;
      if (!dialog) return;
      const focusables = [...dialog.querySelectorAll('button:not([disabled])')];
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deleteConfirmation]);

  // /api/admin/amenities returns VillaAmenity records
  // ({ id, name, location, amenities: string[] }) — one record per villa
  // grouping, not flat amenities with a category. The checkbox list is the
  // flattened, de-duplicated amenity strings from those records. Values
  // already stored in rules but no longer present in any record are kept in
  // the list so they stay visible and can be unchecked.
  const amenityOptions = [
    ...new Set([
      ...amenities.flatMap((record) => toStringList(record?.amenities)),
      ...toStringList(formData.amenities),
    ]),
  ];

  const filteredVillaInfos = villaInfos.filter(
    (villaInfo) => (villaInfo.villaName || '').toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const timeOptions = buildTimeOptions(formData.checkIn);
  const checkOutOptions = buildTimeOptions(formData.checkOut);

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex flex-wrap gap-3 justify-between items-center mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800 min-w-0">Villa Information Management</h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fetchData()}
            disabled={loading}
            className="border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 py-2 px-4 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Refresh
          </button>
          <button
            ref={addButtonRef}
            type="button"
            onClick={openCreateModal}
            className="flex items-center bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-md transition-colors"
          >
            <PlusIcon className="h-5 w-5 mr-2" aria-hidden="true" />
            Add Villa Information
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex flex-wrap items-center gap-3">
          <p className="text-sm text-red-700 flex-1 min-w-[200px]">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchData()}
            className="bg-red-600 text-white px-4 py-2 rounded-md text-sm hover:bg-red-700 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Create/Edit — inline panel (was modal) */}
      {showModal && (
        <div
          id="villa-info-form-panel"
          ref={formPanelRef}
          tabIndex={-1}
          role="region"
          aria-labelledby="villa-info-form-title"
          className="bg-white rounded-xl shadow-md border border-blue-300 p-4 sm:p-6 mb-6 focus:outline-none"
        >
            <div className="flex justify-between items-center gap-3 mb-4">
              <h2 id="villa-info-form-title" className="text-xl font-bold text-gray-800 min-w-0">
                {editingVillaInfo ? `Edit ${editingVillaInfo.villaName} Information` : 'Create New Villa Information'}
              </h2>
              <button type="button" onClick={closeModal} disabled={saving} className="text-gray-400 hover:text-gray-600 disabled:opacity-50 disabled:cursor-not-allowed shrink-0" aria-label="Close villa information form">
                <XMarkIcon className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>
            
            {/* Tabs */}
            <div className="border-b border-gray-200 mb-6">
              <nav className="flex flex-wrap -mb-px">
                <button
                  type="button"
                  aria-pressed={activeTab === 'basic'}
                  onClick={() => setActiveTab('basic')}
                  className={`py-3 px-4 text-center border-b-2 text-sm font-medium ${
                    activeTab === 'basic'
                      ? 'border-yellow-500 text-yellow-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <HomeIcon className="h-5 w-5 inline mr-2" />
                  Basic Info
                </button>
                <button
                  type="button"
                  aria-pressed={activeTab === 'description'}
                  onClick={() => setActiveTab('description')}
                  className={`py-3 px-4 text-center border-b-2 text-sm font-medium ${
                    activeTab === 'description'
                      ? 'border-yellow-500 text-yellow-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <DocumentTextIcon className="h-5 w-5 inline mr-2" />
                  Description
                </button>
                <button
                  type="button"
                  aria-pressed={activeTab === 'location'}
                  onClick={() => setActiveTab('location')}
                  className={`py-3 px-4 text-center border-b-2 text-sm font-medium ${
                    activeTab === 'location'
                      ? 'border-yellow-500 text-yellow-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <MapPinIcon className="h-5 w-5 inline mr-2" />
                  Location
                </button>
                <button
                  type="button"
                  aria-pressed={activeTab === 'amenities'}
                  onClick={() => setActiveTab('amenities')}
                  className={`py-3 px-4 text-center border-b-2 text-sm font-medium ${
                    activeTab === 'amenities'
                      ? 'border-yellow-500 text-yellow-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <HomeIcon className="h-5 w-5 inline mr-2" />
                  Amenities
                </button>
              </nav>
            </div>
            
            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              {/* Basic Info Tab */}
              {activeTab === 'basic' && (
                <div>
                  <h3 className="text-lg font-semibold mb-4">Basic Villa Information</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    {!editingVillaInfo && (
                      <div>
                        <label htmlFor="villa-info-villa" className="block text-sm font-medium text-gray-700 mb-1">
                          Select Villa *
                        </label>
                        <select
                          id="villa-info-villa"
                          value={formData.villaId}
                          onChange={handleVillaSelect}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                        >
                          <option value="">-- Select a Villa --</option>
                          {villas.map((villa) => (
                            <option key={villa.id || villa._id} value={villa.id || villa._id}>
                              {villa.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label htmlFor="villa-info-name" className="block text-sm font-medium text-gray-700 mb-1">
                        Villa Name *
                      </label>
                      <input
                        id="villa-info-name"
                        type="text"
                        name="villaName"
                        maxLength={255}
                        value={formData.villaName}
                        onChange={handleInputChange}
                        disabled={!!formData.villaId}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500 disabled:bg-gray-100"
                      />
                    </div>

                    <div>
                      <label htmlFor="villa-info-checkin" className="block text-sm font-medium text-gray-700 mb-1">
                        Check-in Time
                      </label>
                      <select
                        id="villa-info-checkin"
                        name="checkIn"
                        value={formData.checkIn}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                      >
                        {timeOptions.map((time) => (
                          <option key={time} value={time}>{formatTime12h(time) || time}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="villa-info-checkout" className="block text-sm font-medium text-gray-700 mb-1">
                        Check-out Time
                      </label>
                      <select
                        id="villa-info-checkout"
                        name="checkOut"
                        value={formData.checkOut}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                      >
                        {checkOutOptions.map((time) => (
                          <option key={time} value={time}>{formatTime12h(time) || time}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="villa-info-contact" className="block text-sm font-medium text-gray-700 mb-1">
                        Contact Phone
                      </label>
                      <input
                        id="villa-info-contact"
                        type="tel"
                        name="contactPhone"
                        maxLength={50}
                        aria-describedby="villa-info-contact-hint"
                        value={formData.contactPhone}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                      />
                      <p id="villa-info-contact-hint" className="mt-1 text-xs text-gray-500">Optional, up to 50 characters.</p>
                    </div>
                    
                    
                    
                    
                    
                    
                  </div>
                </div>
              )}
              
              {/* Description Tab */}
              {activeTab === 'description' && (
                <div>
                  <h3 className="text-lg font-semibold mb-4">Villa Description</h3>
                  
                  <div className="mb-4">
                    <label htmlFor="villa-info-description" className="block text-sm font-medium text-gray-700 mb-1">
                      Description
                    </label>
                    <textarea
                      id="villa-info-description"
                      name="fullDescription"
                      maxLength={10000}
                      value={formData.fullDescription}
                      onChange={handleInputChange}
                      rows={8}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                      placeholder="Detailed description of the villa (for villa details page)"
                    ></textarea>
                  </div>
                </div>
              )}
              
              {/* Location Tab */}
              {activeTab === 'location' && (
                <div>
                  <h3 className="text-lg font-semibold mb-4">Villa Location</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div className="md:col-span-2">
                      <label htmlFor="villa-info-address" className="block text-sm font-medium text-gray-700 mb-1">
                        Address
                      </label>
                      <input
                        id="villa-info-address"
                        type="text"
                        name="location.address"
                        maxLength={1000}
                        value={formData.location.address}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                      />
                    </div>
                    
                    
                    <div>
                      <label htmlFor="villa-info-map" className="block text-sm font-medium text-gray-700 mb-1">
                        Map Location (URL or coordinates)
                      </label>
                      <input
                        id="villa-info-map"
                        type="text"
                        name="location.mapUrl"
                        maxLength={2000}
                        value={formData.location.mapUrl}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                      />
                    </div>
                    
                    
                  </div>
                </div>
              )}
              
              {/* Amenities Tab */}
              {activeTab === 'amenities' && (
                <div>
                  <h3 className="text-lg font-semibold mb-4">Villa Amenities</h3>
                  {amenitiesError && (
                    <p className="text-gray-600 mb-2" role="alert">Amenities could not be loaded. Already-selected amenities are shown below and will be kept when you save.</p>
                  )}
                  {amenityOptions.length === 0 ? (
                    <p className="text-gray-600 mb-2">No amenities available. Please add amenities first.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {amenityOptions.map((amenityName) => (
                        <label key={amenityName} className="flex items-center space-x-3">
                          <input
                            type="checkbox"
                            checked={formData.amenities.includes(amenityName)}
                            onChange={() => handleAmenityChange(amenityName)}
                            className="h-5 w-5 text-yellow-600 focus:ring-yellow-500 border-gray-300 rounded"
                          />
                          <span className="text-sm text-gray-900">{amenityName}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
              
              {formError && (
                <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">{formError}</p>
              )}

              <div className="flex flex-wrap justify-end gap-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? 'Saving…' : editingVillaInfo ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
        </div>
      )}

      {/* Search Bar */}
      <div className="mb-6">
        <label htmlFor="villa-info-search" className="sr-only">Search by villa name</label>
        <input
          id="villa-info-search"
          type="text"
          placeholder="Search by villa name..."
          className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Villa Info List */}
      {loading ? (
        <div className="text-center py-10">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Loading villa information...</p>
        </div>
      ) : filteredVillaInfos.length === 0 ? (
        <div className="text-center py-10">
          <p className="text-gray-600">{loadError ? 'Villa information could not be loaded. Use Retry above.' : `No villa information found. ${searchTerm ? 'Try a different search term.' : ''}`}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg shadow">
          <p className="sm:hidden px-4 py-2 text-xs text-gray-400 whitespace-nowrap">Swipe the table sideways to see all columns →</p>
          <table className="min-w-[680px] w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Villa Name
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Location
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Contact / Times
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Amenities
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredVillaInfos.map((villaInfo) => (
                <tr key={villaInfo.id || villaInfo._id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{villaInfo.villaName || '—'}</div>
                    <div className="text-sm text-gray-500">
                      Check-in {formatTime12h(villaInfo.checkIn) || '—'} • Check-out {formatTime12h(villaInfo.checkOut) || '—'}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm text-gray-900 max-w-xs truncate">
                      {villaInfo.address || 'No address specified'}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {villaInfo.contactPhone || '—'}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm text-gray-900">
                      {toStringList(villaInfo.rules).length} amenities
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <button
                      type="button"
                      onClick={() => openEditModal(villaInfo)}
                      className="text-blue-600 hover:text-blue-900 mr-3"
                      aria-label={`Edit villa information for ${villaInfo.villaName || 'villa'}`}
                    >
                      <PencilIcon className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeleteConfirm(villaInfo)}
                      className="text-red-600 hover:text-red-900"
                      aria-label={`Delete villa information for ${villaInfo.villaName || 'villa'}`}
                    >
                      <TrashIcon className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmation && (
        <div
          className="fixed inset-0 bg-gray-900/75 flex items-center justify-center z-[100]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeDeleteConfirm();
          }}
        >
          <div
            ref={deleteDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="villa-info-delete-title"
            aria-describedby="villa-info-delete-desc"
            className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md mx-4"
          >
            <h2 id="villa-info-delete-title" className="text-xl font-bold text-gray-800 mb-4">Confirm Delete</h2>
            <p id="villa-info-delete-desc" className="text-gray-600 mb-6 break-words">
              Are you sure you want to delete information for villa "{deleteConfirmation.villaName}"? This action cannot be undone.
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <button
                ref={deleteCancelRef}
                type="button"
                onClick={closeDeleteConfirm}
                disabled={deleting}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => handleDelete(deleteConfirmation.id || deleteConfirmation._id)}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VillaInfoManagement;
