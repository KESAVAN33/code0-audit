import { useState, useEffect, useRef, useMemo } from "react"
import { useNavigate } from "react-router-dom"
import { api, friendlyErrorMessage, readError } from "../../utils/apiClient"
import { withCoverFirst, storageThumbUrl, isStorageImageUrl, getAccurateVillaPrice } from "../../utils/villaImageUtils"
import { useAuth } from "../../context/AuthContext"
import { useToast } from "../../context/ToastContext"
import { useServerRecovery } from "../../context/ServerStatusContext"
import PaginationControls from "../../components/PaginationControls"
import {
  PencilIcon,
  TrashIcon,
  PlusIcon,
  XMarkIcon,
  PhotoIcon,
  MapPinIcon,
  UsersIcon,
  BanknotesIcon,
  HomeIcon,
} from "@heroicons/react/24/outline"

import StarRating from "../../components/StarRating";
// Honest placeholder tile for a villa with no stored photo — never another
// villa's picture passed off as this villa's.
const getVillaPlaceholder = (villaName) => {
  return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='600' viewBox='0 0 800 600'%3E%3Crect width='800' height='600' fill='%23f3f4f6'/%3E%3Ctext x='400' y='300' font-family='Arial' font-size='32' text-anchor='middle' fill='%23666'%3E${encodeURIComponent(villaName || 'Villa')}%3C/text%3E%3C/svg%3E`;
}

const villaIdOf = (villa) => villa?.id || villa?._id || ""

// Cover invariant: mainImage / images[0] from the API only.
const villaCoverUrl = (villa) => {
  if (typeof villa?.mainImage === "string" && villa.mainImage.trim()) return villa.mainImage;
  if (Array.isArray(villa?.images)) {
    const first = villa.images.find((u) => typeof u === "string" && u.trim());
    if (first) return first;
  }
  return null;
}

const formatINR = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`

const PAGE_SIZE = 12
const weekdayPriceOf = (villa) => Number(villa?.weekdayPrice || villa?.price) || 0

const emptyForm = () => ({
  name: "",
  description: "",
  location: "",
  price: "",
  weekendPrice: "",
  maxGuests: 1,
  bedrooms: 1,
  bathrooms: 1,
  mainImage: null,
})

const VillaManagement = () => {


  const [villas, setVillas] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingVilla, setEditingVilla] = useState(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [locationFilter, setLocationFilter] = useState("all")
  const [sortBy, setSortBy] = useState("default")
  const [page, setPage] = useState(1)
  const [formData, setFormData] = useState(emptyForm)
  const [loadError, setLoadError] = useState("")
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [deleteError, setDeleteError] = useState("")
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState("")
  const [pendingCreateImage, setPendingCreateImage] = useState(null)
  const fetchSeqRef = useRef(0)
  const loadedOnceRef = useRef(false)
  const photosRef = useRef([])
  const [deleteConfirmation, setDeleteConfirmation] = useState(null)
  const [photos, setPhotos] = useState([])
  const [photoBusy, setPhotoBusy] = useState(false)
  const [uploadPct, setUploadPct] = useState(null)
  const [failedPhotos, setFailedPhotos] = useState([])
  const photoInputRef = useRef(null)
  const formSnapshotRef = useRef(null)
  const [dragIdx, setDragIdx] = useState(null)
  const [dragOverIdx, setDragOverIdx] = useState(null)
  const savingRef = useRef(false)
  const deletingRef = useRef(false)
  const photoBusyRef = useRef(false)
  const deleteModalRef = useRef(null)
  const deleteCancelRef = useRef(null)
  const deletePrevFocusRef = useRef(null)
  const unauthorizedHandledRef = useRef(false)
  const navigate = useNavigate()
  const { logout, clearLoggingOut } = useAuth()
  const { addToast } = useToast()

  photosRef.current = photos;

  const isAuthStatus = (status) => status === 401 || status === 403;

  const handleUnauthorizedStatus = (status) => {
    if (!isAuthStatus(status)) return false;
    if (!unauthorizedHandledRef.current) {
      unauthorizedHandledRef.current = true;
      // 401 already triggered AuthContext logout through apiClient's
      // unauthorized handler; 403 does not, so clear the session here too.
      if (status === 403) logout();
      try {
        localStorage.removeItem("authToken");
        localStorage.removeItem("userData");
      } catch { /* storage unavailable */ }
      clearLoggingOut?.();
      navigate("/sign-in", { replace: true });
    }
    return true;
  };

  const actionErrorMessage = (error, fallback) => {
    if (isAuthStatus(error?.status)) return "Your session has expired. Please sign in again.";
    if (Number(error?.status) >= 500) return fallback;
    return friendlyErrorMessage(error, fallback);
  };

  useEffect(() => {
    fetchVillas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useServerRecovery(() => {
    fetchVillas();
  });

  // Snapshot the form when it opens; closing with edits asks first. Photo
  // order/cover changes save to the server immediately, so mainImage (which
  // applyVillaPhotos derives from them) is excluded from the dirty check.
  useEffect(() => {
    if (showForm) formSnapshotRef.current = JSON.stringify({ ...formData, mainImage: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showForm]);

  const closeFormGuarded = () => {
    if (saving || photoBusy) return;
    const comparable = JSON.stringify({ ...formData, mainImage: null });
    const dirty = formSnapshotRef.current !== null && comparable !== formSnapshotRef.current;
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    setShowForm(false);
  };

  const openCreateForm = () => {
    setEditingVilla(null);
    setFormData(emptyForm());
    setPhotos([]);
    setFailedPhotos([]);
    setFieldErrors({});
    setFormError("");
    clearPendingCreateImage();
    setShowForm(true);
  };


  // GET /api/villas returns every villa at once ({ success, villas }) with
  // id / guests / weekdayPrice / weekendPrice / mainImage / images — no
  // server pagination and no per-villa image fetch needed.
  const fetchVillas = async () => {
    const seq = ++fetchSeqRef.current;
    if (!loadedOnceRef.current) setLoading(true);
    try {
      const data = await api("/api/villas");
      if (seq !== fetchSeqRef.current) return;
      if (data?.success === false) {
        throw new Error(readError(data, "Villas could not be loaded. Please try again."));
      }

      const villasList = Array.isArray(data) ? data : (Array.isArray(data?.villas) ? data.villas : []);
      setVillas(villasList.map((villa) => {
        const id = villaIdOf(villa);
        const rating = Number(villa?.rating);
        return {
          ...villa,
          id: id ? String(id) : villa?.id,
          _id: id ? String(id) : villa?._id,
          averageRating: Number.isFinite(rating) ? Math.min(5, Math.max(0, rating)) : 0,
        };
      }));
      setLoadError("");
      loadedOnceRef.current = true;
    } catch (error) {
      if (seq !== fetchSeqRef.current) return;
      if (handleUnauthorizedStatus(error?.status)) {
        setLoadError("Your session has expired. Please sign in again.");
      } else {
        setLoadError(actionErrorMessage(error, "Villas could not be loaded. Please try again."));
      }
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    setFieldErrors((prev) => (prev[name] ? { ...prev, [name]: "" } : prev))
  }

  const fieldError = (name) => (
    fieldErrors[name] ? (
      <p id={`villa-field-${name}-error`} role="alert" className="mt-1 text-sm text-red-600">
        {fieldErrors[name]}
      </p>
    ) : null
  )

  // New-villa cover is held as a File and uploaded to Supabase Storage
  // after the villa row exists (sign-upload needs a villa id). Base64 data
  // URIs are rejected by the backend's stored-image validation.
  const clearPendingCreateImage = () => {
    setPendingCreateImage((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  const handleCreateImageSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const isHeic = /heic|heif/i.test(file.type || "") || /\.(heic|heif)$/i.test(file.name || "");
    if (isHeic) {
      addToast("HEIC is not supported — please convert this photo to JPG first.", "error");
      return;
    }
    const typeOk = ["image/jpeg", "image/png", "image/webp"].includes(file.type || "")
      || /\.(jpe?g|png|webp)$/i.test(file.name || "");
    if (!typeOk) {
      addToast("Please choose a JPG, PNG or WebP photo.", "error");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      addToast("Image is too large (max 25MB before compression).", "error");
      return;
    }
    clearPendingCreateImage();
    setPendingCreateImage({ file, previewUrl: URL.createObjectURL(file) });
  };

  // Mirrors backend validateVillaPayload (name/location required, varchar
  // 255; prices finite non-negative numbers; guests/bedrooms/bathrooms
  // non-negative integers; at most 40 stored image URLs).
  const validateForm = () => {
    const errors = {};
    const name = (formData.name || "").trim();
    if (!name) errors.name = "Villa name is required.";
    else if (name.length > 255) errors.name = "Villa name must be 255 characters or fewer.";

    const location = (formData.location || "").trim();
    if (!location) errors.location = "Location is required.";
    else if (location.length > 255) errors.location = "Location must be 255 characters or fewer.";

    if (!(formData.description || "").trim()) errors.description = "Description is required.";

    const priceRaw = String(formData.price ?? "").trim();
    const price = Number(priceRaw);
    if (!priceRaw || !Number.isFinite(price) || price < 0) errors.price = "Weekday price must be 0 or more.";
    else if (price > 99999999.99) errors.price = "Weekday price is too large.";

    const weekendRaw = String(formData.weekendPrice ?? "").trim();
    const weekendPrice = Number(weekendRaw);
    if (!weekendRaw || !Number.isFinite(weekendPrice) || weekendPrice < 0) errors.weekendPrice = "Weekend price must be 0 or more.";
    else if (weekendPrice > 99999999.99) errors.weekendPrice = "Weekend price is too large.";

    const intFields = [
      ["maxGuests", "Max guests"],
      ["bedrooms", "Bedrooms"],
      ["bathrooms", "Bathrooms"],
    ];
    for (const [field, label] of intFields) {
      const raw = String(formData[field] ?? "").trim();
      const value = Number(raw);
      if (!raw || !Number.isSafeInteger(value) || value < 0) {
        errors[field] = `${label} must be a whole number of 0 or more.`;
      }
    }
    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (photoBusyRef.current || photoBusy) {
      setFormError("Please wait for the photo uploads to finish, then save.");
      return;
    }

    const errors = validateForm();
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      setFormError("Please fix the highlighted fields and try again.");
      return;
    }
    if (editingVilla && photos.length > 40) {
      setFieldErrors({});
      setFormError("A villa can have at most 40 photos. Remove some photos before saving.");
      return;
    }
    setFieldErrors({});
    setFormError("");

    const priceVal = Number(formData.price);
    const weekendPriceVal = Number(formData.weekendPrice);
    const description = (formData.description || "").trim();

    savingRef.current = true;
    setSaving(true);
    try {
      // Compress/validate a new villa's cover before creating anything, so
      // a bad photo never leaves a half-created villa behind.
      let pendingBlob = null;
      let pendingBaseName = "";
      if (!editingVilla && pendingCreateImage?.file) {
        pendingBlob = await compressToWebp(pendingCreateImage.file);
        if (pendingBlob.size > 5 * 1024 * 1024) {
          setFormError("Image is too large even after compression (max 5MB). Choose a smaller photo.");
          return;
        }
        pendingBaseName = (pendingCreateImage.file.name || "photo").replace(/\.[^.]+$/, "");
      }

      const villaData = {
        name: (formData.name || "").trim(),
        description,
        longDescription: (typeof editingVilla?.longDescription === "string" && editingVilla.longDescription.trim())
          ? editingVilla.longDescription
          : description,
        location: (formData.location || "").trim(),
        price: priceVal,
        weekdayPrice: priceVal,
        weekendPrice: weekendPriceVal,
        guests: Number(formData.maxGuests),
        bedrooms: Number(formData.bedrooms),
        bathrooms: Number(formData.bathrooms),
        mainImage: editingVilla ? (photos[0] || "") : "",
        images: editingVilla ? photos : [],
        amenities: editingVilla ? (editingVilla.amenities ?? []) : [],
      };

      const villaId = editingVilla?.id || editingVilla?._id;
      const endpoint = editingVilla
        ? `/api/admin/villas/${villaId}`
        : "/api/admin/villas";
      const method = editingVilla ? "PUT" : "POST";

      const responseData = await api(endpoint, { method, body: villaData });
      if (responseData?.success === false) {
        throw new Error(readError(responseData, editingVilla ? "Could not update the villa. Please try again." : "Could not create the villa. Please try again."));
      }

      let photoWarning = "";
      if (!editingVilla && pendingBlob) {
        const newVillaId = responseData?.villa?.id || responseData?.villa?._id;
        try {
          if (!newVillaId) throw new Error("The server did not return the new villa ID.");
          const publicUrl = await uploadBlobForVilla(pendingBlob, pendingBaseName || "photo", newVillaId);
          await persistPhotos([publicUrl], publicUrl, newVillaId);
        } catch (photoErr) {
          photoWarning = `Villa created, but its cover photo could not be saved (${friendlyErrorMessage(photoErr, "upload failed")}). Open Edit Villa to add photos.`;
        }
      }

      addToast(photoWarning || `Villa ${editingVilla ? "updated" : "created"} successfully`, photoWarning ? "warning" : "success");

      // Reset form and UI state
      setShowForm(false);
      setEditingVilla(null);
      setFormData(emptyForm());
      setPhotos([]);
      setFailedPhotos([]);
      setFieldErrors({});
      setFormError("");
      clearPendingCreateImage();

      // Refresh the villas list
      fetchVillas();
    } catch (error) {
      handleUnauthorizedStatus(error?.status);
      const message = actionErrorMessage(error, "Could not save the villa. Please try again.");
      setFormError(message);
      addToast(message, "error");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const handleEdit = (villa) => {
    setEditingVilla(villa);
    setFormData({
      name: villa.name || '',
      description: villa.description || '',
      location: villa.location || '',
      price: villa.weekdayPrice || villa.price || '',
      weekendPrice: villa.weekendPrice || '',
      maxGuests: villa.guests ?? villa.maxGuests ?? 1,
      bedrooms: villa.bedrooms ?? 1,
      bathrooms: villa.bathrooms ?? 1,
      mainImage: villa.mainImage || null,
    });
    setPhotos(withCoverFirst(Array.isArray(villa.images) ? villa.images : [], villa.mainImage));
    setFailedPhotos([]);
    setFieldErrors({});
    setFormError("");
    clearPendingCreateImage();
    setShowForm(true);
  }

  // --- Supabase Storage photo management (edit mode) ---
  const applyVillaPhotos = (serverVilla) => {
    const raw = Array.isArray(serverVilla?.images) ? serverVilla.images : [];
    const cover = (typeof serverVilla?.mainImage === "string" && serverVilla.mainImage.trim())
      ? serverVilla.mainImage
      : (raw[0] || null);
    const list = withCoverFirst(raw, cover);
    setPhotos(list);
    setEditingVilla((prev) => (prev ? { ...prev, images: list, mainImage: cover } : prev));
    setFormData((prev) => ({ ...prev, mainImage: cover }));
    setVillas((prev) => prev.map((v) => ((v.id || v._id) === (serverVilla?.id || serverVilla?._id) ? { ...v, images: list, mainImage: cover } : v)));
  };

  const persistPhotos = async (nextList, cover, villaIdOverride) => {
    const data = await api("/api/admin/villa-images", {
      method: "POST",
      body: {
        villaId: villaIdOverride || editingVilla?.id || editingVilla?._id,
        images: nextList,
        mainImage: cover ?? nextList[0] ?? "",
      },
    });
    if (data?.success === false) throw new Error(readError(data, "Failed to save photo order"));
    if (!data?.villa) throw new Error("The server saved the photos but did not return the villa. Refresh the list to confirm.");
    return data.villa;
  };

  const compressToWebp = (file) =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const maxDim = 1920;
        let { width, height } = img;
        if (Math.max(width, height) > maxDim) {
          const s = maxDim / Math.max(width, height);
          width = Math.round(width * s);
          height = Math.round(height * s);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process this image"))), "image/webp", 0.82);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Could not read this file. iPhone HEIC photos must be converted to JPG first."));
      };
      img.src = url;
    });

  const uploadBlobForVilla = async (blob, baseName, villaId) => {
    const signData = await api("/api/admin/villa-images/sign-upload", {
      method: "POST",
      body: { villaId, fileName: `${baseName}.webp`, contentType: "image/webp" },
    });
    if (signData?.success === false) throw new Error(readError(signData, "Could not prepare the upload. Please try again."));
    if (!signData || typeof signData.uploadUrl !== "string" || !/^https?:\/\//i.test(signData.uploadUrl) || typeof signData.publicUrl !== "string" || !signData.publicUrl.trim()) {
      throw new Error("The server did not return a valid upload URL. Please try again.");
    }
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", signData.uploadUrl);
      xhr.timeout = 120000;
      xhr.setRequestHeader("apikey", import.meta.env.VITE_SUPABASE_ANON_KEY || "");
      xhr.setRequestHeader("Content-Type", "image/webp");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setUploadPct({ name: `${baseName}.webp`, pct: Math.round((e.loaded / e.total) * 100) });
      };
      xhr.onload = () => {
        setUploadPct(null);
        if (xhr.status >= 200 && xhr.status < 300) resolve(signData.publicUrl);
        else reject(new Error(`Storage rejected the photo (${xhr.status}). Please retry.`));
      };
      xhr.onerror = () => {
        setUploadPct(null);
        reject(new Error("Network error during upload. Please retry."));
      };
      xhr.ontimeout = () => {
        setUploadPct(null);
        reject(new Error("Upload timed out. Please retry."));
      };
      xhr.send(blob);
    });
  };

  const permanentPhotoError = (message) => {
    const err = new Error(message);
    err.permanent = true;
    return err;
  };

  const uploadOnePhoto = async (file) => {
    const isHeic = /heic|heif/i.test(file.type || "") || /\.(heic|heif)$/i.test(file.name || "");
    if (isHeic) throw permanentPhotoError("HEIC is not supported — please convert this photo to JPG first.");
    const typeOk = ["image/jpeg", "image/png", "image/webp"].includes((file.type || "").toLowerCase())
      || /\.(jpe?g|png|webp)$/i.test(file.name || "");
    if (!typeOk) throw permanentPhotoError("Please choose a JPG, PNG or WebP photo.");
    if (file.size > 25 * 1024 * 1024) throw permanentPhotoError("Image is too large (max 25MB before compression).");
    const blob = await compressToWebp(file).catch((err) => { throw permanentPhotoError(err.message); });
    if (blob.size > 5 * 1024 * 1024) throw permanentPhotoError("Image is too large even after compression (max 5MB).");
    const baseName = (file.name || "photo").replace(/\.[^.]+$/, "");
    return uploadBlobForVilla(blob, baseName, editingVilla?.id || editingVilla?._id);
  };

  const beginPhotoBusy = () => {
    if (photoBusyRef.current) return false;
    photoBusyRef.current = true;
    setPhotoBusy(true);
    return true;
  };

  const endPhotoBusy = () => {
    photoBusyRef.current = false;
    setUploadPct(null);
    setPhotoBusy(false);
  };

  const handlePhotoFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    if (photoBusyRef.current) return;
    if (photosRef.current.length + files.length > 40) {
      addToast(`A villa can have at most 40 photos. This selection would bring it to ${photosRef.current.length + files.length}.`, "error");
      return;
    }
    beginPhotoBusy();
    setFailedPhotos([]);
    const uploaded = [];
    const failed = [];
    try {
      for (const f of files) {
        try {
          uploaded.push(await uploadOnePhoto(f));
        } catch (err) {
          if (handleUnauthorizedStatus(err?.status)) {
            addToast("Your session has expired. Please sign in again.", "error");
            return;
          }
          if (!err?.permanent) failed.push(f);
          addToast(`${f.name}: ${actionErrorMessage(err, "Upload failed. Please try again.")}`, "error");
        }
      }
      if (uploaded.length) {
        const base = photosRef.current;
        const next = [...base, ...uploaded.filter((u) => !base.includes(u))];
        try {
          const serverVilla = await persistPhotos(next);
          applyVillaPhotos(serverVilla);
          addToast(`${uploaded.length} photo(s) uploaded successfully`, "success");
        } catch (err) {
          if (handleUnauthorizedStatus(err?.status)) {
            addToast("Your session has expired. Please sign in again.", "error");
            return;
          }
          // Keep the uploaded URLs visible so the admin can retry by
          // reordering, setting cover or pressing Update Villa.
          setPhotos(next);
          addToast(`${actionErrorMessage(err, "Failed to save photo order")} Uploaded photo(s) are not saved yet — reorder a photo or press Update Villa to save.`, "error");
        }
      }
      if (failed.length) setFailedPhotos(failed);
    } finally {
      endPhotoBusy();
    }
  };

  const runPhotoOp = async (op) => {
    if (!beginPhotoBusy()) return;
    try {
      await op();
    } catch (err) {
      handleUnauthorizedStatus(err?.status);
      addToast(actionErrorMessage(err, "Something went wrong. Please try again."), "error");
    } finally {
      endPhotoBusy();
    }
  };

  const setCoverPhoto = (idx) =>
    runPhotoOp(async () => {
      if (idx <= 0 || idx >= photos.length) return;
      const next = [photos[idx], ...photos.filter((_, i) => i !== idx)];
      const serverVilla = await persistPhotos(next, photos[idx]);
      applyVillaPhotos(serverVilla);
      addToast("Cover photo updated — it now shows first everywhere for this villa", "success");
    });

  const dropPhoto = (targetIdx) =>
    runPhotoOp(async () => {
      if (dragIdx === null || dragIdx === targetIdx) return;
      const next = [...photos];
      const [moved] = next.splice(dragIdx, 1);
      next.splice(targetIdx, 0, moved);
      const serverVilla = await persistPhotos(next, next[0]);
      applyVillaPhotos(serverVilla);
      addToast("Photo order updated", "success");
    });

  const movePhoto = (idx, dir) =>
    runPhotoOp(async () => {
      const j = idx + dir;
      if (j < 0 || j >= photos.length) return;
      const next = [...photos];
      [next[idx], next[j]] = [next[j], next[idx]];
      const serverVilla = await persistPhotos(next, next[0]);
      applyVillaPhotos(serverVilla);
      addToast("Photo order updated", "success");
    });

  const deletePhoto = (idx) =>
    runPhotoOp(async () => {
      const url = photos[idx];
      if (!url) return;
      if (!window.confirm("Delete this photo permanently?")) return;
      if (isStorageImageUrl(url)) {
        const data = await api("/api/admin/villa-images/delete", {
          method: "POST",
          body: { villaId: editingVilla?.id || editingVilla?._id, imageUrl: url },
        });
        if (data?.success === false) throw new Error(readError(data, "Failed to delete the photo"));
        if (!data?.villa) throw new Error("The server did not return the updated villa. Refresh the list to confirm.");
        applyVillaPhotos(data.villa);
        addToast(data.warning || "Photo deleted", data.warning ? "warning" : "success");
      } else {
        // Legacy local "/path" photo: no Supabase object to delete, just
        // remove it from the villa's ordered list.
        const remaining = photos.filter((_, i) => i !== idx);
        const serverVilla = await persistPhotos(remaining, remaining[0] ?? "");
        applyVillaPhotos(serverVilla);
        addToast("Photo removed", "success");
      }
    });

  const confirmDelete = (villa) => {
    setDeleteError("")
    setDeleteConfirmation(villa)
  }

  const cancelDelete = () => {
    if (deletingId) return
    setDeleteError("")
    setDeleteConfirmation(null)
  }

  const handleDelete = async (villa) => {
    if (deletingRef.current) return
    const villaId = typeof villa === "string" ? villa : villaIdOf(villa)
    if (!villaId) {
      setDeleteError("Unable to delete this villa: missing villa ID.")
      return
    }

    deletingRef.current = true
    setDeletingId(villaId)
    setDeleteError("")
    try {
      const data = await api(`/api/admin/villas/${villaId}`, { method: "DELETE" })
      if (data?.success === false) {
        // Backend returns e.g. 409 with a booking-history reason — surface it.
        throw new Error(readError(data, "Failed to delete villa. Please try again."))
      }
      addToast("Villa deleted successfully", "success")
      setDeleteConfirmation(null)
      fetchVillas()
    } catch (error) {
      handleUnauthorizedStatus(error?.status)
      const message = actionErrorMessage(error, "Failed to delete villa. Please try again.")
      setDeleteError(message)
      addToast(message, "error")
    } finally {
      deletingRef.current = false
      setDeletingId(null)
    }
  }

  // Delete confirmation dialog a11y: initial focus on Cancel, focus trap,
  // Escape/backdrop close (unless the request is in flight), focus restore.
  useEffect(() => {
    if (!deleteConfirmation) return undefined;
    deletePrevFocusRef.current = document.activeElement;
    const timer = setTimeout(() => deleteCancelRef.current?.focus(), 0);
    return () => {
      clearTimeout(timer);
      const prev = deletePrevFocusRef.current;
      deletePrevFocusRef.current = null;
      if (prev && typeof prev.focus === "function") {
        try { prev.focus(); } catch { /* noop */ }
      }
    };
  }, [deleteConfirmation]);

  useEffect(() => {
    if (!deleteConfirmation) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (!deletingId) cancelDelete();
        return;
      }
      if (e.key !== "Tab") return;
      const root = deleteModalRef.current;
      if (!root) return;
      const nodes = Array.from(root.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
        .filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!nodes.length) {
        e.preventDefault();
        root.focus();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const activeInside = root.contains(document.activeElement);
      if (e.shiftKey && (!activeInside || document.activeElement === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!activeInside || document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deleteConfirmation, deletingId]);

  const locationOptions = useMemo(() => {
    const set = new Set();
    villas.forEach((v) => {
      const loc = (v.location || "").trim();
      if (loc) set.add(loc);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [villas]);

  useEffect(() => {
    if (locationFilter !== "all" && !locationOptions.includes(locationFilter)) {
      setLocationFilter("all");
    }
  }, [locationFilter, locationOptions]);

  const filteredVillas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    let list = villas.filter((villa) => {
      if (!q) return true;
      return (villa.name || "").toLowerCase().includes(q)
        || (villa.location || "").toLowerCase().includes(q);
    });
    if (locationFilter !== "all") {
      list = list.filter((villa) => (villa.location || "").trim() === locationFilter);
    }
    if (sortBy === "default") return list;
    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case "name-asc": return (a.name || "").localeCompare(b.name || "");
        case "name-desc": return (b.name || "").localeCompare(a.name || "");
        case "price-asc": return weekdayPriceOf(a) - weekdayPriceOf(b);
        case "price-desc": return weekdayPriceOf(b) - weekdayPriceOf(a);
        case "rating-desc": return (Number(b.averageRating) || 0) - (Number(a.averageRating) || 0);
        default: return 0;
      }
    });
    return sorted;
  }, [villas, searchTerm, locationFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredVillas.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);
  const pagedVillas = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredVillas.slice(start, start + PAGE_SIZE);
  }, [filteredVillas, safePage]);
  const hasActiveFilters = Boolean(searchTerm.trim() || locationFilter !== "all");

  // (Removed: the old base64 upload helper posted a payload shape the
  // backend's villa-images endpoint never accepted.)
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" role="status" aria-label="Loading villas">
        <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600"></div>
        <span className="sr-only">Loading villas…</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Villa Management</h1>
          <p className="text-gray-600">Manage your luxury villas</p>
        </div>
        <button
          type="button"
          onClick={showForm ? closeFormGuarded : openCreateForm}
          className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors duration-300 flex items-center justify-center w-full sm:w-auto"
        >
          {showForm ? (
            <>
              <XMarkIcon className="h-5 w-5 mr-2" />
              Cancel
            </>
          ) : (
            <>
              <PlusIcon className="h-5 w-5 mr-2" />
              Add Villa
            </>
          )}
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 min-w-0">
          <label htmlFor="villa-search" className="sr-only">Search villas</label>
          <input
            id="villa-search"
            type="search"
            placeholder="Search villas..."
            className="border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 w-full"
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
          />
        </div>
        <div className="w-full sm:w-48">
          <label htmlFor="villa-location-filter" className="sr-only">Filter by location</label>
          <select
            id="villa-location-filter"
            value={locationFilter}
            onChange={(e) => { setLocationFilter(e.target.value); setPage(1); }}
            className="border border-gray-300 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 w-full"
          >
            <option value="all">All locations</option>
            {locationOptions.map((loc) => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-48">
          <label htmlFor="villa-sort" className="sr-only">Sort villas</label>
          <select
            id="villa-sort"
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
            className="border border-gray-300 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 w-full"
          >
            <option value="default">Sort: Default</option>
            <option value="name-asc">Name A–Z</option>
            <option value="name-desc">Name Z–A</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="rating-desc">Rating: High to Low</option>
          </select>
        </div>
      </div>

      {/* Add/Edit Villa Form - Now displayed directly on the page */}
      {showForm && (
        <div className="bg-white rounded-xl shadow-md border border-gray-200 mb-8">
          <div className="border-b border-gray-200 px-6 py-4 flex justify-between items-center">
            <h2 className="text-xl font-semibold text-gray-800">{editingVilla ? "Edit Villa" : "Add New Villa"}</h2>
            <button
              onClick={closeFormGuarded}
              disabled={saving || photoBusy}
              className="text-gray-400 hover:text-gray-500 disabled:opacity-50"
              type="button"
              aria-label="Close form"
            >
              <XMarkIcon className="h-6 w-6" />
            </button>
          </div>

          <div className="p-6">
            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
              {formError && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                  {formError}
                </p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="villa-name" className="block text-sm font-medium text-gray-700 mb-1">Villa Name</label>
                  <input
                    id="villa-name"
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    maxLength={255}
                    aria-invalid={fieldErrors.name ? true : undefined}
                    aria-describedby={fieldErrors.name ? "villa-field-name-error" : undefined}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {fieldError("name")}
                </div>

                <div>
                  <label htmlFor="villa-location" className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                  <input
                    id="villa-location"
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleChange}
                    maxLength={255}
                    aria-invalid={fieldErrors.location ? true : undefined}
                    aria-describedby={fieldErrors.location ? "villa-field-location-error" : undefined}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {fieldError("location")}
                </div>

                <div>
                  <label htmlFor="villa-price" className="block text-sm font-medium text-gray-700 mb-1">Weekday Price / Night (₹)</label>
                  <input
                    id="villa-price"
                    type="number"
                    name="price"
                    value={formData.price}
                    onChange={handleChange}
                    min="0"
                    step="any"
                    inputMode="decimal"
                    aria-invalid={fieldErrors.price ? true : undefined}
                    aria-describedby={fieldErrors.price ? "villa-field-price-error" : undefined}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {fieldError("price")}
                </div>

                <div>
                  <label htmlFor="villa-weekend-price" className="block text-sm font-medium text-gray-700 mb-1">Weekend Price / Night (₹)</label>
                  <input
                    id="villa-weekend-price"
                    type="number"
                    name="weekendPrice"
                    value={formData.weekendPrice}
                    onChange={handleChange}
                    min="0"
                    step="any"
                    inputMode="decimal"
                    aria-invalid={fieldErrors.weekendPrice ? true : undefined}
                    aria-describedby={fieldErrors.weekendPrice ? "villa-field-weekendPrice-error" : undefined}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {fieldError("weekendPrice")}
                </div>

                <div>
                  <label htmlFor="villa-max-guests" className="block text-sm font-medium text-gray-700 mb-1">Max Guests</label>
                  <input
                    id="villa-max-guests"
                    type="number"
                    name="maxGuests"
                    value={formData.maxGuests}
                    onChange={handleChange}
                    min="0"
                    step="1"
                    inputMode="numeric"
                    aria-invalid={fieldErrors.maxGuests ? true : undefined}
                    aria-describedby={fieldErrors.maxGuests ? "villa-field-maxGuests-error" : undefined}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {fieldError("maxGuests")}
                </div>

                <div>
                  <label htmlFor="villa-bedrooms" className="block text-sm font-medium text-gray-700 mb-1">Bedrooms</label>
                  <input
                    id="villa-bedrooms"
                    type="number"
                    name="bedrooms"
                    value={formData.bedrooms}
                    onChange={handleChange}
                    min="0"
                    step="1"
                    inputMode="numeric"
                    aria-invalid={fieldErrors.bedrooms ? true : undefined}
                    aria-describedby={fieldErrors.bedrooms ? "villa-field-bedrooms-error" : undefined}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {fieldError("bedrooms")}
                </div>

                <div>
                  <label htmlFor="villa-bathrooms" className="block text-sm font-medium text-gray-700 mb-1">Bathrooms</label>
                  <input
                    id="villa-bathrooms"
                    type="number"
                    name="bathrooms"
                    value={formData.bathrooms}
                    onChange={handleChange}
                    min="0"
                    step="1"
                    inputMode="numeric"
                    aria-invalid={fieldErrors.bathrooms ? true : undefined}
                    aria-describedby={fieldErrors.bathrooms ? "villa-field-bathrooms-error" : undefined}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {fieldError("bathrooms")}
                </div>
              </div>

              <div>
                <label htmlFor="villa-description" className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  id="villa-description"
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  rows="3"
                  maxLength={5000}
                  aria-invalid={fieldErrors.description ? true : undefined}
                  aria-describedby={fieldErrors.description ? "villa-field-description-error" : undefined}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                ></textarea>
                {fieldError("description")}
              </div>

              <div>
                <label htmlFor="file-upload" className="block text-sm font-medium text-gray-700 mb-1">Cover Photo (optional)</label>
                {editingVilla ? (
                  <p className="text-sm text-gray-600 border border-gray-300 rounded-md px-3 py-2">
                    Photos are managed in “Villa Photos” below — add, reorder or replace them there. Photo #1 is the cover shown everywhere for this villa.
                  </p>
                ) : (
                  <div className="mt-1 border-2 border-gray-300 border-dashed rounded-md p-6">
                    {pendingCreateImage ? (
                      <div className="relative">
                        <img
                          src={pendingCreateImage.previewUrl}
                          alt="Selected cover photo preview"
                          className="h-40 mx-auto object-cover rounded-md"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          aria-label="Remove selected cover photo"
                          onClick={clearPendingCreateImage}
                          className="absolute top-2 right-2 bg-red-500 text-white p-1 rounded-full hover:bg-red-600 disabled:opacity-50"
                        >
                          <XMarkIcon className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <p className="text-center mt-2 text-sm text-gray-500">Cover photo selected — it uploads when you create the villa</p>
                      </div>
                    ) : (
                      <div className="space-y-1 text-center">
                        <PhotoIcon className="mx-auto h-12 w-12 text-gray-400" aria-hidden="true" />
                        <div className="flex text-sm text-gray-600 justify-center">
                          <label
                            htmlFor="file-upload"
                            className="relative cursor-pointer bg-white rounded-md font-medium text-blue-600 hover:text-blue-500 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-blue-500"
                          >
                            <span>Upload file</span>
                            <input
                              id="file-upload"
                              name="file-upload"
                              type="file"
                              className="sr-only"
                              disabled={saving}
                              onChange={handleCreateImageSelect}
                              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                            />
                          </label>
                        </div>
                        <p className="text-xs text-gray-500">JPG, PNG or WebP — compressed &amp; converted to WebP on save. Without a photo, the villa shows a name placeholder until you add photos in Edit.</p>
                      </div>
                    )}
                  </div>
                )}
                {!editingVilla && uploadPct && (
                  <div className="mt-2" role="status" aria-live="polite">
                    <p className="text-xs text-gray-600">Uploading {uploadPct.name} — {uploadPct.pct}%</p>
                    <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 transition-all" style={{ width: `${uploadPct.pct}%` }} />
                    </div>
                  </div>
                )}
              </div>

              {editingVilla && (
                <div className="border border-gray-300 rounded-md p-4" aria-busy={photoBusy}>
                  <div className="flex flex-wrap items-start justify-between gap-1 mb-1">
                    <h3 className="text-sm font-semibold text-gray-800">Villa Photos (Supabase Storage) — {photos.length} of 40</h3>
                    <span className="text-xs text-gray-500">Drag photos to reorder · Photo #1 is the Cover — shown first on home, listings, villa page &amp; confirmation email</span>
                  </div>
                  {photos.length === 0 ? (
                    <p className="text-sm text-gray-500 py-3">No photos yet. Upload photos below — the first one becomes the cover.</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 py-2">
                      {photos.map((url, i) => (
                        <figure
                          key={`${url}-${i}`}
                          draggable={!photoBusy}
                          onDragStart={(e) => {
                            setDragIdx(i);
                            e.dataTransfer.effectAllowed = "move";
                            try { e.dataTransfer.setData("text/plain", String(i)); } catch { /* noop */ }
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            setDragOverIdx(i);
                          }}
                          onDragLeave={() => setDragOverIdx((cur) => (cur === i ? null : cur))}
                          onDrop={(e) => {
                            e.preventDefault();
                            dropPhoto(i);
                            setDragIdx(null);
                            setDragOverIdx(null);
                          }}
                          onDragEnd={() => {
                            setDragIdx(null);
                            setDragOverIdx(null);
                          }}
                          className={`relative cursor-grab active:cursor-grabbing rounded-md ${dragIdx === i ? "opacity-40" : ""} ${dragOverIdx === i && dragIdx !== i ? "ring-2 ring-blue-500 ring-offset-1" : ""}`}
                          title="Drag to reorder"
                        >
                          <img
                            src={storageThumbUrl(url)}
                            alt={`Villa photo ${i + 1}`}
                            loading="lazy"
                            decoding="async"
                            className="w-full aspect-[4/3] object-cover rounded-md border border-gray-200"
                            onError={(e) => {
                              if (e.currentTarget.dataset.fbk) return;
                              e.currentTarget.dataset.fbk = "1";
                              e.currentTarget.src = url;
                            }}
                          />
                          {i === 0 && (
                            <span className="absolute top-1 left-1 bg-yellow-500 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">★ Cover #1</span>
                          )}
                          <figcaption className="flex flex-wrap gap-1 mt-1 text-[11px]">
                            {i > 0 && (
                              <button type="button" disabled={photoBusy} onClick={() => setCoverPhoto(i)} className="px-2 py-1 rounded bg-yellow-100 text-yellow-800 hover:bg-yellow-200 disabled:opacity-50">
                                ★ Set as Cover
                              </button>
                            )}
                            <button type="button" disabled={photoBusy || i === 0} onClick={() => movePhoto(i, -1)} className="px-2 py-1 rounded bg-gray-100 hover:bg-gray-200 disabled:opacity-40" aria-label={`Move photo ${i + 1} earlier`}>◀</button>
                            <button type="button" disabled={photoBusy || i === photos.length - 1} onClick={() => movePhoto(i, 1)} className="px-2 py-1 rounded bg-gray-100 hover:bg-gray-200 disabled:opacity-40" aria-label={`Move photo ${i + 1} later`}>▶</button>
                            <button type="button" disabled={photoBusy} onClick={() => deletePhoto(i)} className="px-2 py-1 rounded bg-red-100 text-red-700 hover:bg-red-200 disabled:opacity-50" aria-label={`Delete photo ${i + 1}`}>Delete</button>
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => photoInputRef.current?.click()}
                    className="mt-2 w-full border-2 border-dashed border-gray-300 rounded-md py-4 text-sm text-gray-600 hover:border-blue-400 hover:text-blue-600 disabled:opacity-50"
                  >
                    {photoBusy ? "Working…" : "＋ Upload photos (JPG / PNG / WebP — auto-optimized to WebP)"}
                  </button>
                  <input
                    ref={photoInputRef}
                    type="file"
                    multiple
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      handlePhotoFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  {uploadPct && (
                    <div className="mt-2" role="status" aria-live="polite">
                      <p className="text-xs text-gray-600">Uploading {uploadPct.name} — {uploadPct.pct}%</p>
                      <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-600 transition-all" style={{ width: `${uploadPct.pct}%` }} />
                      </div>
                    </div>
                  )}
                  {failedPhotos.length > 0 && (
                    <div className="mt-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md p-2">
                      <p>{failedPhotos.length} file(s) failed: {failedPhotos.map((f) => f.name).join(", ")}</p>
                      <button type="button" disabled={photoBusy} onClick={() => handlePhotoFiles(failedPhotos)} className="mt-1 px-3 py-1 rounded bg-red-600 text-white text-xs hover:bg-red-700 disabled:opacity-50">
                        Retry failed uploads
                      </button>
                    </div>
                  )}
                  <p className="text-[11px] text-gray-400 mt-2">Photos are compressed &amp; converted to WebP in your browser, then stored in Supabase. iPhone HEIC photos must be converted to JPG first. Changes save immediately — no need to press Update Villa.</p>
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  disabled={saving || photoBusy}
                  onClick={closeFormGuarded}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving || photoBusy} className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50">
                  {saving ? "Saving…" : (editingVilla ? "Update Villa" : "Create Villa")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {loadError && !loading && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-md px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-red-700">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchVillas()}
            className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 text-sm font-medium flex-shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Villas Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {pagedVillas.map((villa) => {
          const rawWeekday = villa.weekdayPrice ?? villa.price;
          const hasWeekdayPrice = rawWeekday !== null && rawWeekday !== undefined && String(rawWeekday).trim() !== "" && Number.isFinite(Number(rawWeekday));
          const weekdayPrice = hasWeekdayPrice ? Number(rawWeekday) : 0;
          const rawWeekend = villa.weekendPrice;
          const hasWeekendPrice = rawWeekend !== null && rawWeekend !== undefined && String(rawWeekend).trim() !== "" && Number.isFinite(Number(rawWeekend));
          const weekendPrice = hasWeekendPrice ? Number(rawWeekend) : 0;
          const guestsCount = villa.guests ?? villa.maxGuests;
          const coverUrl = villaCoverUrl(villa);
          const cardKey = villaIdOf(villa) || villa.name || "villa";
          const photosCount = Array.isArray(villa.images) ? villa.images.filter(Boolean).length : 0;
          const amenitiesCount = Array.isArray(villa.amenities) ? villa.amenities.length : 0;
          const accuratePrice = getAccurateVillaPrice(villa);
          const hasSeparatePublicPrice = (accuratePrice.weekday !== weekdayPrice || accuratePrice.weekend !== weekendPrice)
            && (accuratePrice.weekday > 0 || accuratePrice.weekend > 0);
          return (
          <div
            key={cardKey}
            className="bg-white rounded-xl shadow-md overflow-hidden border border-gray-200 hover:shadow-lg transition-shadow duration-300"
          >
            <div className="h-64 relative overflow-hidden">
              <img
                src={coverUrl ? storageThumbUrl(coverUrl) : getVillaPlaceholder(villa.name)}
                alt={villa.name ? `${villa.name} cover photo` : "Villa cover photo"}
                className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                onError={(e) => {
                  const el = e.currentTarget;
                  if (el.dataset.fbk === "placeholder") return;
                  if (coverUrl && el.src !== coverUrl && !el.dataset.triedFull) {
                    el.dataset.triedFull = "1";
                    el.src = coverUrl;
                    return;
                  }
                  el.dataset.fbk = "placeholder";
                  el.src = getVillaPlaceholder(villa.name);
                }}
                style={{
                  backgroundColor: "#f3f4f6",
                  minHeight: "256px",
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent"></div>
              <div className="absolute bottom-3 left-3 right-3">
                <div className="bg-white/90 backdrop-blur-sm rounded-lg px-3 py-2">
                  <h3 className="text-lg font-semibold text-gray-800 truncate">{villa.name}</h3>
                  {villa.averageRating > 0 && (
                    <StarRating rating={villa.averageRating} showNumber />
                  )}
                </div>
              </div>
            </div>

            <div className="p-5">
              <div className="flex items-center text-gray-600 mb-3">
                <MapPinIcon className="h-4 w-4 mr-1 flex-shrink-0" aria-hidden="true" />
                <span className="truncate">{villa.location || "Location not set"}</span>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="bg-gray-50 p-2 rounded-md flex items-center">
                  <UsersIcon className="h-4 w-4 text-blue-500 mr-2 flex-shrink-0" aria-hidden="true" />
                  <span className="text-sm">{guestsCount != null ? `${guestsCount} guests` : "Guests not set"}</span>
                </div>
                <div className="bg-gray-50 p-2 rounded-md flex items-center">
                  <HomeIcon className="h-4 w-4 text-blue-500 mr-2 flex-shrink-0" aria-hidden="true" />
                  <span className="text-sm">{villa.bedrooms != null ? `${villa.bedrooms} bedrooms` : "Bedrooms not set"}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-gray-500 mb-3">
                <span>{villa.bathrooms != null ? `${villa.bathrooms} bathrooms` : "Bathrooms not set"}</span>
                <span aria-hidden="true">·</span>
                <span>{photosCount} photos</span>
                <span aria-hidden="true">·</span>
                <span>{amenitiesCount} amenities</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  {hasWeekdayPrice ? (
                    <div className="flex items-center flex-wrap">
                      <BanknotesIcon className="h-5 w-5 text-green-600 mr-1 flex-shrink-0" aria-hidden="true" />
                      <span className="text-base font-semibold text-green-600">{formatINR(weekdayPrice)}</span>
                      <span className="text-gray-500 text-xs ml-1">/weekday</span>
                    </div>
                  ) : (
                    <span className="text-sm text-gray-500">Price not set</span>
                  )}
                  {hasWeekendPrice && (
                    <div className="text-xs text-gray-600 ml-6">
                      Weekend: <span className="font-semibold text-amber-700">{formatINR(weekendPrice)}</span>
                    </div>
                  )}
                  {hasSeparatePublicPrice && (
                    <p className="text-[11px] text-amber-700 mt-1 max-w-[220px]">
                      Public checkout tier: {formatINR(accuratePrice.weekday)} weekday · {formatINR(accuratePrice.weekend)} weekend
                    </p>
                  )}
                </div>
                <div className="flex space-x-2">
                  <button
                    type="button"
                    disabled={deletingId === cardKey || saving}
                    onClick={() => handleEdit(villa)}
                    className="p-2 rounded-md text-blue-600 hover:bg-blue-50 transition-colors disabled:opacity-50"
                    title="Edit Villa"
                    aria-label={`Edit ${villa.name || "villa"}`}
                  >
                    <PencilIcon className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === cardKey || saving}
                    onClick={() => confirmDelete(villa)}
                    className="p-2 rounded-md text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                    title="Delete Villa"
                    aria-label={`Delete ${villa.name || "villa"}`}
                  >
                    <TrashIcon className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
          );
        })}

        {filteredVillas.length === 0 && !showForm && !loadError && (
          <div className="col-span-full bg-white rounded-xl p-8 text-center border border-gray-200">
            <div className="w-16 h-16 mx-auto bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <HomeIcon className="h-8 w-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-medium text-gray-900">No villas found</h3>
            <p className="text-gray-500 mt-1">
              {hasActiveFilters ? "Try adjusting your search or filters" : "Add your first villa to get started"}
            </p>
            {!hasActiveFilters && (
              <button
                type="button"
                onClick={openCreateForm}
                className="mt-4 inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                <PlusIcon className="-ml-1 mr-2 h-5 w-5" aria-hidden="true" />
                Add Villa
              </button>
            )}
          </div>
        )}
      </div>

      {filteredVillas.length > 0 && (
        <PaginationControls
          page={safePage}
          pageSize={PAGE_SIZE}
          total={filteredVillas.length}
          hasMore={safePage * PAGE_SIZE < filteredVillas.length}
          onPageChange={(p) => setPage(Math.min(Math.max(1, p), totalPages))}
        />
      )}

      {/* Delete confirmation modal */}
      {deleteConfirmation && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-gray-900/75 flex items-center justify-center p-4"
          onClick={(e) => { if (e.target === e.currentTarget) cancelDelete(); }}
        >
          <div
            ref={deleteModalRef}
            tabIndex={-1}
            className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 focus:outline-none"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-villa-title"
            aria-describedby="delete-villa-desc"
            aria-busy={Boolean(deletingId)}
          >
            <h3 id="delete-villa-title" className="text-lg font-semibold text-gray-900 mb-4">Delete Villa</h3>
            <p id="delete-villa-desc" className="text-gray-700 mb-6 break-words">
              Are you sure you want to delete <span className="font-bold">{deleteConfirmation.name}</span>?
            </p>
            {deleteError && (
              <p role="alert" className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2 break-words">
                {deleteError}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-3">
              <button
                ref={deleteCancelRef}
                type="button"
                disabled={Boolean(deletingId)}
                onClick={cancelDelete}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => handleDelete(deleteConfirmation)}
                className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
              >
                {deletingId ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default VillaManagement
