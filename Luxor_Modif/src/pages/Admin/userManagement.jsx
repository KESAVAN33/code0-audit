import React, { useState, useEffect, useRef } from "react"
import { useAuth } from "../../context/AuthContext"
import { useToast } from "../../context/ToastContext"
import { api, readError, friendlyErrorMessage } from "../../utils/apiClient"
import { useServerRecovery } from "../../context/ServerStatusContext"
import {
  UserIcon,
  EnvelopeIcon,
  ShieldCheckIcon,
  TrashIcon,
  PencilIcon,
  PlusIcon,
  XMarkIcon,
  MagnifyingGlassIcon,
  ArrowPathIcon
} from "@heroicons/react/24/outline"
import PaginationControls from "../../components/PaginationControls"

const emptyNewUser = () => ({
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  phoneNumber: "",
  role: "user",
  isVerified: true,
  isActive: true
})

// Sort values map to the backend's ?sort=&dir= contract (adminSortOrder).
const SORT_OPTIONS = [
  { value: "newest", label: "Newest first", sort: "createdAt", dir: "desc" },
  { value: "oldest", label: "Oldest first", sort: "createdAt", dir: "asc" },
  { value: "name-asc", label: "Name A–Z", sort: "name", dir: "asc" },
  { value: "name-desc", label: "Name Z–A", sort: "name", dir: "desc" },
]

// Mirrors the backend protectedAdminEmails() defaults (admin_controller.go).
// The backend also honours PROTECTED_ADMIN_EMAILS env extras the UI cannot
// know about; for those, the server 403 message is surfaced on delete.
const PROTECTED_ADMIN_EMAILS = new Set([
  "luxorholidayhomestays@gmail.com",
  "r@gmail.com"
])

const formatJoined = (value) => {
  if (!value) return "—"
  const joined = new Date(value)
  if (Number.isNaN(joined.getTime())) return "—"
  return `${joined.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })} · ${joined.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()}`
}

// Display the role value as returned by the API (backend only sends
// "user" | "admin"), capitalised for the badge.
const roleLabel = (role) => role ? role.charAt(0).toUpperCase() + role.slice(1).toLowerCase() : "User"

const emailLooksValid = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

// A real HTTP response (ApiError with a status) is not a connectivity problem.
// Keep backend validation messages (409/403/400), but never let a server-side
// "Failed to fetch users" string get mistaken for an offline error.
const pageErrorMessage = (error, fallback) => {
  if (error && typeof error === "object" && error.status) {
    const message = error.message || ""
    if (!message || /^Failed to fetch/i.test(message) || /^Request failed/i.test(message)) return fallback
    return message
  }
  return friendlyErrorMessage(error, fallback)
}

const UserManagement = () => {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState("all")
  const [sortOrder, setSortOrder] = useState("newest")
  const [showForm, setShowForm] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [savingUser, setSavingUser] = useState(false)
  const [adminTotal, setAdminTotal] = useState(0)
  const editPanelRef = useRef(null)
  const editNameRef = useRef(null)
  const savingRef = useRef(false)
  const deletingRef = useRef(false)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ page: 1, pageSize: 50, total: 0, hasMore: false })
  const [selectedUser, setSelectedUser] = useState(null)
  const [newUserData, setNewUserData] = useState(emptyNewUser)
  const [loadError, setLoadError] = useState("")
  const [createError, setCreateError] = useState("")
  const [editError, setEditError] = useState("")
  const [deletingId, setDeletingId] = useState(null)
  const fetchSeqRef = useRef(0)
  const statsSeqRef = useRef(0)

  const { userData } = useAuth()
  const { addToast } = useToast()

  // The backend has no self-protection on update/delete (only the protected
  // admin emails above are blocked from deletion server-side), so the UI
  // guards self-delete/self-deactivate and the backend gap is reported.
  const currentUserId = userData?.id || userData?._id
  const currentEmail = (userData?.email || "").toLowerCase()
  const isSelfUser = (user) => {
    const id = user?.id || user?._id
    if (currentUserId && id) return String(currentUserId) === String(id)
    return Boolean(currentEmail && (user?.email || "").toLowerCase() === currentEmail)
  }
  const isProtectedUser = (user) => PROTECTED_ADMIN_EMAILS.has((user?.email || "").toLowerCase().trim())

  useEffect(() => {
    fetchUsers(page, debouncedSearch, roleFilter, sortOrder)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedSearch, roleFilter, sortOrder]);

  // Debounce search typing (300ms); a new query always restarts at page 1.
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    if (showEditModal) {
      editPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      editNameRef.current?.focus({ preventScroll: true });
    }
  }, [showEditModal]);

  // Escape closes the edit panel (unless a save is in flight).
  useEffect(() => {
    if (!showEditModal) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !savingRef.current) {
        setShowEditModal(false);
        setSelectedUser(null);
        setEditError("");
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showEditModal]);

  // Admin-count stat from the server total (not page-local rows).
  const fetchAdminTotal = async () => {
    const seq = ++statsSeqRef.current;
    try {
      const data = await api("/api/admin/users?role=admin&page=1&pageSize=1");
      if (seq !== statsSeqRef.current) return;
      setAdminTotal(data?.pagination?.total ?? 0);
    } catch {
      // Stat only: the load-error banner on the main list already signals
      // an outage, and server recovery below retries automatically.
    }
  };

  useEffect(() => {
    fetchAdminTotal();
  }, []);

  useServerRecovery(() => {
    fetchUsers(page, debouncedSearch, roleFilter, sortOrder);
    fetchAdminTotal();
  });

  const fetchUsers = async (pageToLoad = page, searchToLoad = debouncedSearch, roleToLoad = roleFilter, sortToLoad = sortOrder) => {
    const seq = ++fetchSeqRef.current;
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(pageToLoad), pageSize: "50" });
      if (searchToLoad) params.set("search", searchToLoad);
      if (roleToLoad && roleToLoad !== "all") params.set("role", roleToLoad);
      const sortOption = SORT_OPTIONS.find((option) => option.value === sortToLoad);
      if (sortOption) {
        params.set("sort", sortOption.sort);
        params.set("dir", sortOption.dir);
      }
      const data = await api(`/api/admin/users?${params}`)
      if (seq !== fetchSeqRef.current) return;
      if (Array.isArray(data)) {
        setUsers(data)
        setPagination({ page: pageToLoad, pageSize: 50, total: data.length, hasMore: false })
      } else {
        const rows = Array.isArray(data?.users) ? data.users : []
        setUsers(rows)
        setPagination(data?.pagination || { page: pageToLoad, pageSize: 50, total: rows.length, hasMore: false })
      }
      setLoadError("")
    } catch (error) {
      if (seq !== fetchSeqRef.current) return;
      // Preserve the current list on a failed refetch; only the banner shows.
      setLoadError(pageErrorMessage(error, "Users could not be loaded. Please try again."))
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false)
    }
  }

  const deleteUser = async (user) => {
    const userId = user?.id || user?._id
    if (!userId || deletingRef.current) return
    if (isSelfUser(user)) {
      addToast("You cannot delete your own account.", "error")
      return
    }
    if (isProtectedUser(user)) {
      addToast("Cannot delete protected admin account.", "error")
      return
    }
    if (!window.confirm(`Delete ${user.name || user.email || "this user"}? This cannot be undone.`)) return

    deletingRef.current = true
    setDeletingId(userId)
    try {
      const data = await api(`/api/admin/users/${userId}`, { method: "DELETE" })
      if (data?.success === false) throw new Error(readError(data, "Failed to delete user"))
      addToast("User deleted successfully", "success")
      if (users.length === 1 && page > 1) {
        // Deleted the last row on this page: step back (the effect refetches).
        setPage((prev) => Math.max(1, prev - 1))
      } else {
        await fetchUsers(page, debouncedSearch, roleFilter, sortOrder)
      }
      fetchAdminTotal()
    } catch (error) {
      // Surfaces backend 403 (protected account) / 409 (booking history) text.
      addToast(pageErrorMessage(error, "Failed to delete user"), "error")
    } finally {
      deletingRef.current = false
      setDeletingId(null)
    }
  }

  const handleCreateUser = async () => {
    if (savingRef.current) return;
    const name = newUserData.name.trim();
    const email = newUserData.email.trim();
    const phoneNumber = (newUserData.phoneNumber || "").trim();
    if (!name) { setCreateError("Full name is required."); return; }
    if (!email) { setCreateError("Email address is required."); return; }
    if (!emailLooksValid(email)) { setCreateError("Please enter a valid email address."); return; }
    if (!newUserData.password) { setCreateError("Password is required."); return; }
    if (!newUserData.password.trim()) { setCreateError("Password cannot be blank."); return; }
    if (newUserData.password.length < 8) { setCreateError("Password must be at least 8 characters."); return; }
    if (!newUserData.confirmPassword) { setCreateError("Please confirm the password."); return; }
    if (newUserData.password !== newUserData.confirmPassword) { setCreateError("Passwords do not match."); return; }
    setCreateError("");

    savingRef.current = true;
    setSavingUser(true);
    try {
      // Explicit allowlist: never send confirmPassword or extra fields.
      // isActive is sent as-is: an unchecked "Active Account" creates an
      // inactive user (regression-covered), who cannot sign in until reactivated.
      const data = await api("/api/admin/users", {
        method: "POST",
        body: {
          name,
          email,
          password: newUserData.password,
          phoneNumber,
          role: "user",
          isVerified: !!newUserData.isVerified,
          isActive: newUserData.isActive !== false,
        },
      })
      if (data?.success === false) throw new Error(readError(data, "User creation failed"))

      addToast("User created successfully", "success")
      setShowForm(false)
      setNewUserData(emptyNewUser())
      fetchAdminTotal()
      fetchUsers(page, debouncedSearch, roleFilter, sortOrder)
    } catch (error) {
      const message = pageErrorMessage(error, "User could not be created. Please try again.")
      setCreateError(message)
      addToast(message, "error")
    } finally {
      savingRef.current = false;
      setSavingUser(false)
    }
  }

  const handleEditUser = async () => {
    const userId = selectedUser?.id || selectedUser?._id
    if (!userId || savingRef.current) return

    const name = (selectedUser.name || "").trim();
    const email = (selectedUser.email || "").trim();
    const phoneNumber = (selectedUser.phoneNumber || selectedUser.phone || "").trim();
    const address = (selectedUser.address || "").trim();
    if (!name) { setEditError("Full name is required."); return; }
    if (!email) { setEditError("Email address is required."); return; }
    if (!emailLooksValid(email)) { setEditError("Please enter a valid email address."); return; }
    if (selectedUser.isActive === false && isSelfUser(selectedUser)) {
      setEditError("You cannot deactivate your own account.");
      return;
    }
    const original = users.find((item) => String(item.id || item._id) === String(userId));
    const wasActive = original ? original.isActive !== false : true;
    if (wasActive && selectedUser.isActive === false) {
      if (!window.confirm(`Deactivate ${name || email}? They will no longer be able to sign in.`)) return;
    }
    setEditError("");

    savingRef.current = true
    setSavingUser(true)
    try {
      // Explicit allowlist only: never send a password (edit has no password
      // field) and never send `role` (role changes stay restricted in this UI).
      const data = await api(`/api/admin/users/${userId}`, {
        method: "PUT",
        body: {
          name,
          email,
          phoneNumber,
          address,
          isVerified: !!selectedUser.isVerified,
          isActive: selectedUser.isActive !== false,
        },
      })
      if (data?.success === false) throw new Error(readError(data, "Failed to update user"))

      fetchUsers(page, debouncedSearch, roleFilter, sortOrder)
      setShowEditModal(false)
      addToast("User updated successfully", "success")
      setSelectedUser(null)
    } catch (error) {
      const message = pageErrorMessage(error, "User could not be updated. Please try again.")
      setEditError(message)
      addToast(message, "error")
    } finally {
      savingRef.current = false
      setSavingUser(false)
    }
  }

  const openEditUser = (user) => {
    // Strip any credential fields so they can never round-trip through the form.
    const { passwordHash, password, ...safeUser } = user || {}
    void passwordHash; void password;
    setSelectedUser(safeUser);
    setEditError("");
    setShowForm(false);
    setShowEditModal(true);
  }

  // Search now happens server-side over all users (previously only within
  // the current 50-row page, so results depended on which page you were on).
  const filteredUsers = users
  const hasActiveFilters = roleFilter !== "all" || Boolean(debouncedSearch)
  const reloadUsers = () => fetchUsers(page, debouncedSearch, roleFilter, sortOrder)

  if (loading && users.length === 0 && !loadError) {
    return (
      <div className="flex items-center justify-center h-64" role="status" aria-label="Loading users">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">User Management</h1>
          <p className="mt-1 text-gray-600">Manage user accounts and permissions</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { reloadUsers(); fetchAdminTotal(); }}
            disabled={loading}
            className="bg-white text-gray-600 border border-gray-300 px-4 py-2 rounded-md hover:bg-gray-50 transition-colors flex items-center disabled:opacity-60"
          >
            <ArrowPathIcon className="h-5 w-5 mr-2" />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => {
              setShowForm(!showForm);
              setCreateError("");
              setNewUserData(emptyNewUser());
            }}
            disabled={savingUser}
            className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors flex items-center disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {showForm ? (
              <>
                <XMarkIcon className="h-5 w-5 mr-2" />
                Cancel
              </>
            ) : (
              <>
                <PlusIcon className="h-5 w-5 mr-2" />
                Add New User
              </>
            )}
          </button>
        </div>
      </div>

      {/* Add User Form - Inline version */}
      {showForm && (
        <div className="bg-white rounded-xl shadow-md border border-gray-200 mb-6">
          <div className="border-b border-gray-200 px-6 py-4 flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-800">Add New User</h2>
            <button
              onClick={() => { setShowForm(false); setCreateError(""); setNewUserData(emptyNewUser()); }}
              disabled={savingUser}
              className="text-gray-400 hover:text-gray-500 disabled:opacity-50"
              type="button"
              aria-label="Close add user form"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="p-6">
            <form noValidate onSubmit={(e) => { e.preventDefault(); handleCreateUser(); }} className="space-y-4">
              {createError && (
                <p role="alert" className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{createError}</p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-gray-700">
                    Full Name
                  </label>
                  <input
                    type="text"
                    id="name"
                    autoComplete="name"
                    maxLength={255}
                    value={newUserData.name}
                    onChange={(e) => setNewUserData((prev) => ({...prev, name: e.target.value}))}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                    Email Address
                  </label>
                  <input
                    type="email"
                    id="email"
                    autoComplete="email"
                    maxLength={255}
                    value={newUserData.email}
                    onChange={(e) => setNewUserData((prev) => ({...prev, email: e.target.value}))}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                    Password
                  </label>
                  <input
                    type="password"
                    id="password"
                    autoComplete="new-password"
                    value={newUserData.password}
                    onChange={(e) => setNewUserData((prev) => ({...prev, password: e.target.value}))}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">At least 8 characters.</p>
                </div>

                <div>
                  <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    id="confirmPassword"
                    autoComplete="new-password"
                    value={newUserData.confirmPassword}
                    onChange={(e) => setNewUserData((prev) => ({...prev, confirmPassword: e.target.value}))}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="phoneNumber" className="block text-sm font-medium text-gray-700">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    id="phoneNumber"
                    autoComplete="tel"
                    maxLength={50}
                    value={newUserData.phoneNumber || ""}
                    onChange={(e) => setNewUserData((prev) => ({...prev, phoneNumber: e.target.value}))}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    placeholder="+91 ..."
                  />
                </div>

                <div>
                  <span className="block text-sm font-medium text-gray-700">
                    Role
                  </span>
                  {/* Always set to user (backend value "user"); role is sent explicitly in the submit body */}
                  <div className="mt-1 block w-full py-2">
                    <span className="px-2.5 py-0.5 inline-flex text-xs leading-5 font-medium rounded-full bg-blue-100 text-blue-800">
                      User
                    </span>
                    <p className="text-xs text-gray-500 mt-1">All new accounts are created as standard users.</p>
                  </div>
                </div>
              </div>
                
              {/* Additional fields */}
              <div className="border-t border-gray-200 pt-4 mt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">User Status & Authentication</h3>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="flex items-center">
                    <input
                      id="isVerified"
                      name="isVerified"
                      type="checkbox"
                      checked={newUserData.isVerified}
                      onChange={(e) => setNewUserData((prev) => ({...prev, isVerified: e.target.checked}))}
                      className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                    />
                    <label htmlFor="isVerified" className="ml-2 block text-sm text-gray-900">
                      Verified User
                    </label>
                  </div>
                  
                  <div className="flex items-center">
                    <input
                      id="isActive"
                      name="isActive"
                      type="checkbox"
                      checked={newUserData.isActive}
                      onChange={(e) => setNewUserData((prev) => ({...prev, isActive: e.target.checked}))}
                      className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                    />
                    <label htmlFor="isActive" className="ml-2 block text-sm text-gray-900">
                      Active Account
                    </label>
                    <span className="ml-2 text-xs text-gray-400">(unchecked: cannot sign in)</span>
                  </div>
                  
                  
                  
                  
                  
                  
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => { setShowForm(false); setCreateError(""); setNewUserData(emptyNewUser()); }}
                  disabled={savingUser}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {savingUser ? "Creating..." : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Search & Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-2 bg-white p-4 rounded-xl shadow">
          <div className="relative">
            <label htmlFor="user-search" className="sr-only">Search users by name or email</label>
            <input
              type="text"
              id="user-search"
              placeholder="Search users by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" />
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="role-filter" className="block text-xs font-medium text-gray-500 mb-1">Role</label>
              <select
                id="role-filter"
                value={roleFilter}
                onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
                className="w-full border border-gray-300 rounded-lg py-2 px-3 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="all">All roles</option>
                <option value="user">User</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label htmlFor="sort-order" className="block text-xs font-medium text-gray-500 mb-1">Sort</label>
              <select
                id="sort-order"
                value={sortOrder}
                onChange={(e) => { setSortOrder(e.target.value); setPage(1); }}
                className="w-full border border-gray-300 rounded-lg py-2 px-3 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow p-4 flex items-center">
          <div className="p-3 bg-blue-100 rounded-full mr-4">
            <UserIcon className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <div className="text-sm font-medium text-gray-500">{hasActiveFilters ? "Matching Users" : "Total Users"}</div>
            <div className="text-2xl font-bold text-gray-900">{pagination.total}</div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow p-4 flex items-center">
          <div className="p-3 bg-purple-100 rounded-full mr-4">
            <ShieldCheckIcon className="h-6 w-6 text-purple-600" />
          </div>
          <div>
            <div className="text-sm font-medium text-gray-500">Admin Users</div>
            <div className="text-2xl font-bold text-gray-900">
              {adminTotal}
            </div>
          </div>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex flex-wrap items-center justify-between gap-3">
          <span>
            {loadError}{users.length > 0 ? " Showing the previous list." : ""}
          </span>
          <button
            type="button"
            onClick={() => { reloadUsers(); fetchAdminTotal(); }}
            disabled={loading}
            className="px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-60"
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
        </div>
      )}
      {loading && users.length > 0 && (
        <p role="status" className="text-sm text-gray-400">Updating users…</p>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-xl shadow-md overflow-hidden" aria-busy={loading}>
        <div className="overflow-x-auto">
          <p className="sm:hidden px-4 py-2 text-xs text-gray-400 whitespace-nowrap">Swipe the table sideways to see all columns →</p>
          <table className="min-w-[680px] w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  User
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Role
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Joined
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredUsers.length > 0 ? (
                filteredUsers.map((user) => (
                  <tr key={user.id || user._id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="flex-shrink-0 h-12 w-12">
                          {(user.profilePicture || user.profileImage) ? (
                            <img
                              className="h-12 w-12 rounded-full object-cover"
                              src={user.profilePicture || user.profileImage}
                              alt={user.name || ""}
                            />
                          ) : (
                            <div className="h-12 w-12 rounded-full bg-gray-200 flex items-center justify-center">
                              <UserIcon className="h-6 w-6 text-gray-500" />
                            </div>
                          )}
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">
                            {user.name}
                            {isProtectedUser(user) && (
                              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                                {(user.email || "").toLowerCase() === "luxorholidayhomestays@gmail.com" ? "Main Admin" : "Protected Admin"}
                              </span>
                            )}
                            {isSelfUser(user) && (
                              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-gray-500 flex items-center">
                            <EnvelopeIcon className="h-4 w-4 mr-1 flex-shrink-0" />
                            {user.email}
                          </div>
                          {user.phoneNumber && (
                            <div className="text-xs text-gray-400 mt-0.5">{user.phoneNumber}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 inline-flex text-xs leading-5 font-medium rounded-full ${
                            user.isVerified
                              ? "bg-green-100 text-green-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {user.isVerified ? "Verified" : "Unverified"}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 inline-flex text-xs leading-5 font-medium rounded-full ${
                            user.isActive !== false
                              ? "bg-green-100 text-green-800"
                              : "bg-gray-200 text-gray-700"
                          }`}
                        >
                          {user.isActive !== false ? "Active" : "Inactive"}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {/* Show role as text instead of dropdown for all users */}
                      <span className={`px-2.5 py-0.5 inline-flex text-xs leading-5 font-medium rounded-full
                        ${user.role === "admin" ? "bg-purple-100 text-purple-800" : "bg-blue-100 text-blue-800"}`}>
                        {roleLabel(user.role)}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatJoined(user.createdAt)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      {isProtectedUser(user) ? (
                        // Protected accounts (backend delete block) get no row actions.
                        <span className="text-gray-400 text-sm italic">Protected Account</span>
                      ) : (
                        <div className="flex justify-end space-x-2">
                          <button
                            type="button"
                            onClick={() => openEditUser(user)}
                            disabled={deletingId === (user.id || user._id)}
                            className="p-1.5 bg-blue-50 rounded-full text-blue-600 hover:text-white hover:bg-blue-600 transition-colors disabled:opacity-50"
                            title="Edit User"
                            aria-label={`Edit ${user.name || user.email || "user"}`}
                          >
                            <PencilIcon className="h-5 w-5" />
                          </button>

                          {!isSelfUser(user) && (
                            <button
                              type="button"
                              onClick={() => deleteUser(user)}
                              disabled={deletingId === (user.id || user._id)}
                              className="p-1.5 bg-red-50 rounded-full text-red-600 hover:text-white hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Delete User"
                              aria-label={`Delete ${user.name || user.email || "user"}`}
                            >
                              <TrashIcon className="h-5 w-5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="px-6 py-10 text-center text-gray-500">
                    {loadError ? (
                      <>Users could not be loaded — use Retry or Refresh to try again.</>
                    ) : debouncedSearch ? (
                      <>No users found matching &ldquo;{debouncedSearch}&rdquo;</>
                    ) : searchTerm ? (
                      <>No users found matching your search</>
                    ) : roleFilter !== "all" ? (
                      <>No users found with this role.</>
                    ) : page > 1 ? (
                      <>No users on this page.</>
                    ) : (
                      <>No users found. Add your first user!</>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit User — inline panel (was modal) */}
      {showEditModal && selectedUser && (
        <div ref={editPanelRef} role="region" aria-labelledby="edit-user-heading" className="scroll-mt-32 bg-white rounded-xl shadow-md border border-blue-300 mb-6">
          <div className="border-b border-gray-200 px-6 py-4 flex justify-between items-center">
            <h2 id="edit-user-heading" className="text-lg font-semibold text-gray-800">Edit User</h2>
            <button
              type="button"
              disabled={savingUser}
              onClick={() => {
                setShowEditModal(false);
                setSelectedUser(null);
                setEditError("");
              }}
              className="text-gray-400 hover:text-gray-500 disabled:opacity-50"
              aria-label="Close edit user"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="p-6">
            <form noValidate onSubmit={(e) => { e.preventDefault(); handleEditUser(); }} className="space-y-4">
              {editError && (
                <p role="alert" className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{editError}</p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="edit-name" className="block text-sm font-medium text-gray-700">
                    Full Name
                  </label>
                  <input
                    ref={editNameRef}
                    type="text"
                    id="edit-name"
                    autoComplete="off"
                    maxLength={255}
                    value={selectedUser.name || ""}
                    onChange={(e) => setSelectedUser((prev) => prev ? {...prev, name: e.target.value} : prev)}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="edit-email" className="block text-sm font-medium text-gray-700">
                    Email Address
                  </label>
                  <input
                    type="email"
                    id="edit-email"
                    autoComplete="off"
                    maxLength={255}
                    value={selectedUser.email || ""}
                    onChange={(e) => setSelectedUser((prev) => prev ? {...prev, email: e.target.value} : prev)}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="edit-phoneNumber" className="block text-sm font-medium text-gray-700">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    id="edit-phoneNumber"
                    autoComplete="off"
                    maxLength={50}
                    value={selectedUser.phoneNumber || selectedUser.phone || ""}
                    onChange={(e) => setSelectedUser((prev) => prev ? {...prev, phoneNumber: e.target.value} : prev)}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    placeholder="+91 ..."
                  />
                </div>

                <div>
                  <span className="block text-sm font-medium text-gray-700">Role</span>
                  <div className="mt-2 block w-full py-1">
                    <span className={`px-2.5 py-0.5 inline-flex text-xs leading-5 font-medium rounded-full ${selectedUser.role === "admin" ? "bg-purple-100 text-purple-800" : "bg-blue-100 text-blue-800"}`}>
                      {roleLabel(selectedUser.role)}
                    </span>
                    <p className="text-xs text-gray-500 mt-1">Role changes are restricted for security reasons.</p>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="edit-address" className="block text-sm font-medium text-gray-700">
                  Address
                </label>
                <textarea
                  id="edit-address"
                  autoComplete="off"
                  value={selectedUser.address || ""}
                  onChange={(e) => setSelectedUser((prev) => prev ? {...prev, address: e.target.value} : prev)}
                  rows={2}
                  className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                />
              </div>

              <div className="border-t border-gray-200 pt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">User Status</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-center">
                    <input
                      id="edit-isVerified"
                      name="isVerified"
                      type="checkbox"
                      checked={!!selectedUser.isVerified}
                      onChange={(e) => setSelectedUser((prev) => prev ? {...prev, isVerified: e.target.checked} : prev)}
                      className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                    />
                    <label htmlFor="edit-isVerified" className="ml-2 block text-sm text-gray-900">
                      Verified User
                    </label>
                  </div>
                  <div className="flex items-center">
                    <input
                      id="edit-isActive"
                      name="isActive"
                      type="checkbox"
                      checked={selectedUser.isActive !== false}
                      disabled={isSelfUser(selectedUser)}
                      onChange={(e) => setSelectedUser((prev) => prev ? {...prev, isActive: e.target.checked} : prev)}
                      className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded disabled:opacity-50"
                    />
                    <label htmlFor="edit-isActive" className="ml-2 block text-sm text-gray-900">
                      Active Account
                    </label>
                    <span className="ml-2 text-xs text-gray-400">(inactive users cannot sign in{isSelfUser(selectedUser) ? "; you cannot deactivate your own account" : ""})</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditModal(false);
                    setSelectedUser(null);
                    setEditError("");
                  }}
                  disabled={savingUser}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {savingUser ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <PaginationControls {...pagination} onPageChange={setPage} />
    </div>
  )
}

export default UserManagement
