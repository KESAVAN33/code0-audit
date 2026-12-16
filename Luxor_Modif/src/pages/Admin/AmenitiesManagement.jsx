import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { friendlyErrorMessage, readError, fetchAllPages } from '../../utils/apiClient';
import { API_BASE_URL } from '../../config/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import PaginationControls from '../../components/PaginationControls';
import { useServerRecovery } from '../../context/ServerStatusContext';
import {
  PencilIcon,
  TrashIcon,
  PlusIcon,
  XMarkIcon,
  CheckIcon,
  HomeIcon,
  BuildingOfficeIcon
} from '@heroicons/react/24/outline';

// Backend caps (models.VillaAmenity): name/location are varchar(255) and the
// (name, location) pair is unique. Individual amenity strings have no backend
// cap, so the 100-char form limit applies to those only.
const NAME_MAX_LENGTH = 255;
const LOCATION_MAX_LENGTH = 255;
const AMENITY_ITEM_MAX_LENGTH = 100;
// Client display page over the complete (fetchAllPages) filtered set. The
// backend paginates /admin/amenities but exposes no search/location params,
// so search/filter stay client-side over every row.
const PAGE_SIZE = 10;

let amenityFieldCounter = 0;
const newAmenityField = (value = '') => ({
  id: `amenity-field-${++amenityFieldCounter}`,
  value,
});

// The amenities column is raw JSONB: tolerate a bare string, object entries
// ({name}/{label}/{title}) and nulls instead of crashing on .map/.some.
const normalizeAmenityItems = (value) => {
  const list = Array.isArray(value)
    ? value
    : (typeof value === 'string' && value ? [value] : []);
  return list
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') return item.name || item.label || item.title || '';
      return item == null ? '' : String(item);
    })
    .filter((item) => item !== '');
};

const normalizeAmenityRow = (row) => {
  const source = row && typeof row === 'object' ? row : {};
  const id = source.id || source._id || '';
  return {
    ...source,
    id,
    _id: id,
    name: typeof source.name === 'string' ? source.name : '',
    location: typeof source.location === 'string' ? source.location : '',
    amenities: normalizeAmenityItems(source.amenities),
  };
};

const AmenitiesManagement = () => {
  const [amenities, setAmenities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [savingAmenity, setSavingAmenity] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingAmenity, setEditingAmenity] = useState(null);
  const [formData, setFormData] = useState(() => ({
    name: '',
    location: '',
    amenities: [newAmenityField('')],
  }));
  const [searchTerm, setSearchTerm] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [page, setPage] = useState(1);
  const fetchSeqRef = useRef(0);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const unauthorizedHandledRef = useRef(false);
  const formHeadingRef = useRef(null);

  const { authToken, logout, clearLoggingOut } = useAuth();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const isAuthStatus = (status) => status === 401 || status === 403;

  const handleUnauthorizedStatus = (status) => {
    if (!isAuthStatus(status)) return false;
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
    if (isAuthStatus(response.status)) return 'Your session has expired. Please sign in again.';
    if (response.status >= 500) return fallback;
    return readError(data, fallback);
  };

  const uniqueLocations = useMemo(
    () => [...new Set(amenities.map((item) => item.location).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b)),
    [amenities]
  );

  const filteredAmenities = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase();
    return amenities.filter((amenity) => {
      const matchesSearchTerm = needle === ''
        || amenity.name.toLowerCase().includes(needle)
        || amenity.location.toLowerCase().includes(needle)
        || amenity.amenities.some((item) => item.toLowerCase().includes(needle));

      const matchesLocation = locationFilter === ''
        || amenity.location.toLowerCase() === locationFilter.toLowerCase();

      return matchesSearchTerm && matchesLocation;
    });
  }, [amenities, searchTerm, locationFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredAmenities.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedAmenities = filteredAmenities.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const fetchAmenities = async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    try {
      // The endpoint paginates (default 50, max 100 per page): fetch every
      // page so search/filter/locations operate on the full list, not page 1.
      const rows = await fetchAllPages('/api/admin/amenities', 'amenities', authToken);
      if (seq !== fetchSeqRef.current) return; // stale response; a newer fetch owns the UI
      setAmenities((rows || []).map(normalizeAmenityRow));
      setLoadError('');
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      const raw = err && typeof err.message === 'string' ? err.message : '';
      const statusMatch = raw.match(/Request failed \((\d{3})\)/);
      const status = statusMatch ? Number(statusMatch[1]) : 0;
      if (handleUnauthorizedStatus(status)) {
        setLoadError('Your session has expired. Please sign in again.');
        addToast({ type: 'error', message: 'Your session has expired. Please sign in again.' });
        return;
      }
      // Keep any existing rows on a failed refetch; the banner offers a retry.
      let message = 'Amenities could not be loaded. Please try again.';
      if (err instanceof TypeError || /failed to fetch|networkerror|load failed|cannot reach/i.test(raw)) {
        message = 'Cannot reach the server. Please check your connection and try again.';
      } else if (status === 429) {
        message = 'Too many requests. Please try again in a moment.';
      }
      setLoadError(message);
      addToast({ type: 'error', message });
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    fetchAmenities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useServerRecovery(() => {
    fetchAmenities();
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormError('');
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAmenityChange = (fieldId, value) => {
    setFormError('');
    setFormData((prev) => ({
      ...prev,
      amenities: prev.amenities.map((field) => (field.id === fieldId ? { ...field, value } : field)),
    }));
  };

  const addAmenityField = () => {
    setFormData((prev) => ({
      ...prev,
      amenities: [...prev.amenities, newAmenityField('')],
    }));
  };

  const removeAmenityField = (fieldId) => {
    setFormData((prev) => {
      const next = prev.amenities.filter((field) => field.id !== fieldId);
      return { ...prev, amenities: next.length ? next : [newAmenityField('')] };
    });
  };

  useEffect(() => {
    if (!showForm) return;
    formHeadingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    formHeadingRef.current?.focus({ preventScroll: true });
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape' || savingRef.current) return;
      closeForm();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showForm]);

  const openForm = (amenity = null) => {
    setFormError('');
    if (amenity) {
      setEditingAmenity(amenity);
      const items = normalizeAmenityItems(amenity.amenities);
      setFormData({
        name: amenity.name || '',
        location: amenity.location || '',
        amenities: items.length ? items.map((item) => newAmenityField(item)) : [newAmenityField('')],
      });
    } else {
      setEditingAmenity(null);
      setFormData({
        name: '',
        location: '',
        amenities: [newAmenityField('')],
      });
    }
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingAmenity(null);
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;

    // Validate before entering the saving state: the old code set saving
    // first and returned, leaving the submit button stuck on "Saving...".
    const name = formData.name.trim();
    const location = formData.location.trim();
    const amenityValues = formData.amenities
      .map((field) => field.value.trim())
      .filter((item) => item !== '');

    if (!name) { setFormError('Villa name is required.'); return; }
    if (name.length > NAME_MAX_LENGTH) { setFormError(`Villa name must be ${NAME_MAX_LENGTH} characters or fewer.`); return; }
    if (!location) { setFormError('Location is required.'); return; }
    if (location.length > LOCATION_MAX_LENGTH) { setFormError(`Location must be ${LOCATION_MAX_LENGTH} characters or fewer.`); return; }
    if (amenityValues.some((item) => item.length > AMENITY_ITEM_MAX_LENGTH)) {
      setFormError(`Each amenity must be ${AMENITY_ITEM_MAX_LENGTH} characters or fewer.`);
      return;
    }
    if (amenityValues.length === 0) {
      setFormError('Please add at least one amenity.');
      return;
    }

    setFormError('');
    savingRef.current = true;
    setSavingAmenity(true);

    const submitData = { name, location, amenities: amenityValues };

    try {
      // Only read an id when editing: doing it unconditionally threw on create,
      // and the catch below swallowed the reason.
      const amenityId = editingAmenity ? (editingAmenity.id || editingAmenity._id) : null;
      const url = amenityId
        ? `${API_BASE_URL}/api/admin/amenities/${amenityId}`
        : `${API_BASE_URL}/api/admin/amenities`;

      const method = amenityId ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(submitData)
      });

      const data = await response.json().catch(() => ({}));

      // Backend duplicate (name, location) arrives as a 409 {error: "..."};
      // readError surfaces that text in the inline form error below.
      if (!response.ok || data.success === false) {
        if (handleUnauthorizedStatus(response.status)) return;
        throw new Error(getResponseError(response, data, 'Failed to save amenity. Please try again.'));
      }

      addToast({
        type: 'success',
        message: editingAmenity
          ? 'Amenity updated successfully!'
          : 'New amenity created successfully!'
      });
      if (!editingAmenity) {
        // Show the new record: clear filters that might hide it and go to page 1.
        setSearchTerm('');
        setLocationFilter('');
        setPage(1);
      }
      closeForm();
      fetchAmenities();
    } catch (err) {
      const message = friendlyErrorMessage(err, 'Failed to save amenity. Please try again.');
      setFormError(message);
      addToast({
        type: 'error',
        message
      });
    } finally {
      savingRef.current = false;
      setSavingAmenity(false);
    }
  };

  const handleDelete = async (amenity) => {
    if (deletingRef.current || savingRef.current) return;
    const id = amenity.id || amenity._id;
    if (!id) return;

    const label = amenity.name
      ? `"${amenity.name}"${amenity.location ? ` (${amenity.location})` : ''}`
      : 'this amenity record';
    // The backend deletes unconditionally (no in-use 409): this record is the
    // public amenities source for the villa name when present, so say what
    // deletion changes instead of a generic warning.
    deletingRef.current = true;
    if (!window.confirm(
      `Delete the amenities record for ${label}? This cannot be undone. ` +
      'Public villa pages using this record will then fall back to the villa\'s own amenities list.'
    )) {
      deletingRef.current = false;
      return;
    }

    setDeletingId(id);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/amenities/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.success === false) {
        if (handleUnauthorizedStatus(response.status)) return;
        throw new Error(getResponseError(response, data, 'Failed to delete amenity. Please try again.'));
      }

      addToast({
        type: 'success',
        message: 'Amenity deleted successfully!'
      });
      // Deleting the last row of a later page would strand an empty page.
      if (pagedAmenities.length === 1 && safePage > 1) {
        setPage(safePage - 1);
      }
      fetchAmenities();
    } catch (err) {
      addToast({
        type: 'error',
        message: friendlyErrorMessage(err, 'Failed to delete amenity. Please try again.')
      });
    } finally {
      deletingRef.current = false;
      setDeletingId(null);
    }
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex flex-wrap gap-3 justify-between items-center mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800 min-w-0">Villa Amenities Management</h1>
        <button
          type="button"
          disabled={savingAmenity}
          onClick={() => {
            if (showForm && !editingAmenity) {
              closeForm();
            } else {
              openForm();
            }
          }}
          className="bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-md flex items-center transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {showForm && !editingAmenity ? (
            <>
              <XMarkIcon className="h-5 w-5 mr-1" aria-hidden="true" />
              Cancel
            </>
          ) : (
            <>
              <PlusIcon className="h-5 w-5 mr-1" aria-hidden="true" />
              Add New Amenity
            </>
          )}
        </button>
      </div>

      {/* Add/Edit Amenity Form - Inline */}
      {showForm && (
        <div role="region" aria-labelledby="amenity-form-title" className="bg-white rounded-xl shadow-md border border-gray-200 mb-6">
          <div className="border-b border-gray-200 px-6 py-4 flex justify-between items-center">
            <h2 id="amenity-form-title" ref={formHeadingRef} tabIndex={-1} className="text-xl font-bold text-gray-800 focus:outline-none">
              {editingAmenity ? 'Edit Amenity' : 'Add New Amenity'}
            </h2>
            <button
              onClick={closeForm}
              className="text-gray-400 hover:text-gray-600 disabled:opacity-50 disabled:cursor-not-allowed"
              type="button"
              disabled={savingAmenity}
              aria-label="Close amenity form"
            >
              <XMarkIcon className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="p-6">
            <form onSubmit={handleSubmit} noValidate>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label htmlFor="amenity-villa-name" className="block text-sm font-medium text-gray-700 mb-1">
                    Villa Name
                  </label>
                  <input
                    id="amenity-villa-name"
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    maxLength={NAME_MAX_LENGTH}
                    aria-invalid={formError ? true : undefined}
                    aria-describedby={formError ? 'amenity-form-error' : undefined}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  />
                </div>

                <div>
                  <label htmlFor="amenity-location" className="block text-sm font-medium text-gray-700 mb-1">
                    Location
                  </label>
                  <input
                    id="amenity-location"
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleInputChange}
                    maxLength={LOCATION_MAX_LENGTH}
                    aria-invalid={formError ? true : undefined}
                    aria-describedby={formError ? 'amenity-form-error' : undefined}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
                  />
                </div>
              </div>

              <div className="mb-6">
                <div className="flex justify-between items-center mb-1">
                  <span className="block text-sm font-medium text-gray-700">
                    Amenities
                  </span>
                  <button
                    type="button"
                    onClick={addAmenityField}
                    disabled={savingAmenity}
                    className="text-blue-600 hover:text-blue-700 text-xs flex items-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <PlusIcon className="h-4 w-4 mr-1" aria-hidden="true" />
                    Add More
                  </button>
                </div>

                {formData.amenities.map((field, index) => (
                  <div key={field.id} className="flex items-center mt-2">
                    <label htmlFor={field.id} className="sr-only">
                      {`Amenity ${index + 1}`}
                    </label>
                    <input
                      id={field.id}
                      type="text"
                      value={field.value}
                      onChange={(e) => handleAmenityChange(field.id, e.target.value)}
                      maxLength={AMENITY_ITEM_MAX_LENGTH}
                      disabled={savingAmenity}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500 disabled:opacity-60"
                      placeholder="Enter amenity"
                    />
                    {formData.amenities.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeAmenityField(field.id)}
                        disabled={savingAmenity}
                        className="ml-2 text-red-500 hover:text-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                        aria-label={`Remove amenity ${index + 1}`}
                        title={`Remove amenity ${index + 1}`}
                      >
                        <XMarkIcon className="h-5 w-5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {formError && (
                <p
                  id="amenity-form-error"
                  role="alert"
                  className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2"
                >
                  {formError}
                </p>
              )}

              <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={savingAmenity}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAmenity}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md flex items-center transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <CheckIcon className="h-5 w-5 mr-1" aria-hidden="true" />
                  {savingAmenity ? 'Saving...' : (editingAmenity ? 'Update' : 'Save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Search and Filter */}
      <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="amenity-search" className="sr-only">Search amenities</label>
          <input
            id="amenity-search"
            type="text"
            placeholder="Search amenities..."
            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div>
          <label htmlFor="amenity-location-filter" className="sr-only">Filter by location</label>
          <select
            id="amenity-location-filter"
            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500"
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Locations</option>
            {uniqueLocations.map((location) => (
              <option key={location} value={location}>
                {location}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Refetch failure with rows already loaded: keep the list, offer a retry. */}
      {loadError && amenities.length > 0 && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex flex-wrap items-center gap-3">
          <p className="text-sm text-red-700 flex-1 min-w-[200px]">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchAmenities()}
            className="bg-red-600 text-white px-4 py-2 rounded-md text-sm hover:bg-red-700 transition-colors"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Content: Loading / Error / Empty State / Data Table */}
      {loading && amenities.length === 0 ? (
        <div className="text-center py-10" role="status" aria-label="Loading amenities">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Loading amenities...</p>
        </div>
      ) : loadError && amenities.length === 0 ? (
        <div className="text-center py-10" role="alert">
          <p className="text-red-500">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchAmenities()}
            className="mt-4 bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-md transition-colors"
          >
            Try Again
          </button>
        </div>
      ) : filteredAmenities.length === 0 ? (
        <div className="bg-white rounded-xl p-10 text-center border border-gray-200">
          <HomeIcon className="mx-auto h-12 w-12 text-gray-400" aria-hidden="true" />
          <h3 className="mt-2 text-lg font-medium text-gray-900">
            {searchTerm || locationFilter ? 'No matching amenities found' : 'No amenities found'}
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            {searchTerm || locationFilter ?
              'Try adjusting your filters' :
              'Get started by adding your first villa amenity'}
          </p>
          {!searchTerm && !locationFilter && !showForm && (
            <button
              type="button"
              onClick={() => openForm()}
              className="mt-4 inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors"
            >
              <PlusIcon className="-ml-1 mr-2 h-5 w-5" aria-hidden="true" />
              Add Amenity
            </button>
          )}
        </div>
      ) : (
        <div>
          {loading && (
            <p role="status" className="mb-3 text-sm text-gray-500">Refreshing amenities…</p>
          )}
          <div className="overflow-x-auto rounded-lg shadow" aria-busy={loading || undefined}>
            <p className="lg:hidden px-4 py-2 text-xs text-gray-400 whitespace-nowrap">Swipe the table sideways to see all columns →</p>
            <table className="min-w-[900px] w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Villa Name
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Location
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Amenities
                  </th>
                  <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {pagedAmenities.map((amenity) => {
                  const rowId = amenity.id || amenity._id;
                  const rowLabel = amenity.name || 'unnamed villa';
                  const isDeleting = deletingId === rowId;
                  return (
                    <tr key={rowId || rowLabel} className="hover:bg-gray-50">
                      <td className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <BuildingOfficeIcon className="h-5 w-5 text-yellow-500 mr-3 flex-shrink-0" aria-hidden="true" />
                          <div className="text-sm font-medium text-gray-900">{amenity.name || '—'}</div>
                        </div>
                      </td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <HomeIcon className="h-5 w-5 text-gray-400 mr-2 flex-shrink-0" aria-hidden="true" />
                          <div className="text-sm text-gray-500">{amenity.location || '—'}</div>
                        </div>
                      </td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4">
                        <div className="flex flex-wrap gap-1">
                          {/* Every amenity is shown; chips flow left to right and
                              wrap onto the next line when the column fills up. */}
                          {amenity.amenities.map((item, index) => (
                            <span key={`${item}-${index}`} title={item} className="inline-flex items-center max-w-[220px] truncate px-2 py-0.5 rounded-md text-xs font-medium bg-yellow-100 text-yellow-800">
                              {item}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-right text-sm font-medium">
                        <button
                          type="button"
                          onClick={() => openForm(amenity)}
                          disabled={savingAmenity || Boolean(deletingId)}
                          className="p-2 rounded-md text-indigo-600 hover:bg-indigo-50 transition-colors mr-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          aria-label={`Edit amenities for ${rowLabel}`}
                          title={`Edit amenities for ${rowLabel}`}
                        >
                          <PencilIcon className="h-5 w-5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(amenity)}
                          disabled={isDeleting || savingAmenity || (Boolean(deletingId) && !isDeleting)}
                          className="p-2 rounded-md text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          aria-label={isDeleting ? `Deleting amenities for ${rowLabel}` : `Delete amenities for ${rowLabel}`}
                          title={`Delete amenities for ${rowLabel}`}
                        >
                          <TrashIcon className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationControls
            page={safePage}
            pageSize={PAGE_SIZE}
            total={filteredAmenities.length}
            hasMore={safePage * PAGE_SIZE < filteredAmenities.length}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
};

export default AmenitiesManagement;
