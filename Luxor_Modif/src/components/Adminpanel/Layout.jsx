import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  HomeIcon,
  BuildingOfficeIcon,
  CalendarDaysIcon,
  UsersIcon,
  Bars3Icon,
  XMarkIcon,
  ArrowRightOnRectangleIcon,
  ExclamationTriangleIcon,
  SparklesIcon,
  UserCircleIcon,
  EnvelopeIcon,
  TagIcon,
  NoSymbolIcon,
  ClipboardDocumentListIcon,
  InformationCircleIcon
} from '@heroicons/react/24/outline';

const Layout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout, clearLoggingOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const menuButtonRef = useRef(null);
  const closeButtonRef = useRef(null);
  const wasSidebarOpenRef = useRef(false);
  const logoutInFlightRef = useRef(false);

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: HomeIcon },
    { name: 'Villas', href: '/villas', icon: BuildingOfficeIcon },
    { name: 'Bookings', href: '/bookings', icon: CalendarDaysIcon },
    { name: 'Manual Booking', href: '/manual-booking', icon: CalendarDaysIcon },
    { name: 'Blocked Dates', href: '/blocked-dates', icon: NoSymbolIcon },
    { name: 'Cancel Requests', href: '/cancel-requests', icon: ExclamationTriangleIcon },
    { name: 'Offers', href: '/offers', icon: TagIcon },
    { name: 'Amenities', href: '/amenities', icon: SparklesIcon },
    { name: 'Users', href: '/users', icon: UsersIcon },
    { name: 'Newsletter', href: '/newsletter', icon: EnvelopeIcon },
    { name: 'Audit Logs', href: '/audit-logs', icon: ClipboardDocumentListIcon },
    { name: 'Villa Info', href: '/villa-info', icon: InformationCircleIcon },
  ];

  const navLinkClass = ({ isActive }) =>
    isActive
      ? 'bg-yellow-50 text-yellow-600 group flex items-center px-2 py-2 text-sm font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-inset focus:ring-yellow-500'
      : 'text-gray-600 hover:bg-gray-50 hover:text-yellow-600 group flex items-center px-2 py-2 text-sm font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-inset focus:ring-yellow-500';

  // Close the mobile drawer on navigation, lock background scroll while it is
  // open, close on Escape and move focus into/out of the drawer.
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setSidebarOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const focusTimer = setTimeout(() => closeButtonRef.current?.focus(), 0);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [sidebarOpen]);

  useEffect(() => {
    if (wasSidebarOpenRef.current && !sidebarOpen) {
      menuButtonRef.current?.focus();
    }
    wasSidebarOpenRef.current = sidebarOpen;
  }, [sidebarOpen]);

  const handleLogout = async () => {
    if (logoutInFlightRef.current) return;
    logoutInFlightRef.current = true;
    setSidebarOpen(false);
    // Leave the guarded admin tree before clearing auth, and keep
    // loggingOutRef set while the transition commits so ProtectedRoute can't
    // race us to /sign-in (same flow as the public Navbar logout).
    navigate('/home');
    try {
      await logout();
    } finally {
      logoutInFlightRef.current = false;
    }

    // Release the guard only after the /home route has actually committed
    // (admin layout unmounted and no verifier spinner). If the user navigates
    // back into an admin URL in the meantime, send them to /sign-in now
    // instead of leaving a stale guard on the verifier screen.
    const startedAt = Date.now();
    const settleTimer = setInterval(() => {
      const path = window.location.pathname;
      if (path === '/sign-in') {
        clearInterval(settleTimer);
        clearLoggingOut?.();
        return;
      }
      const onPublicLanding = path === '/home' || path === '/';
      const adminTreeMounted =
        !!document.querySelector('#admin-mobile-sidebar') ||
        !!document.querySelector('button[aria-label="Sign out"]') ||
        /Verifying access/i.test(document.body?.innerText || '');
      if (onPublicLanding && !adminTreeMounted) {
        clearInterval(settleTimer);
        clearLoggingOut?.();
        return;
      }
      if (Date.now() - startedAt > 2000) {
        clearInterval(settleTimer);
        clearLoggingOut?.();
        if (!onPublicLanding) {
          navigate('/sign-in', { replace: true });
        }
      }
    }, 25);
  };

  const displayName = (user?.name || 'Admin').includes('@')
    ? user.name.split('@')[0]
    : user?.name || 'Admin';

  return (
    <div className="min-h-screen bg-gray-50 relative">
      {/* Mobile sidebar */}
      <div
        id="admin-mobile-sidebar"
        role="dialog"
        aria-modal="true"
        aria-label="Admin navigation"
        className={`fixed inset-0 z-[60] lg:hidden ${sidebarOpen ? 'block' : 'hidden'}`}
      >
        <div className="fixed inset-0 bg-gray-600 bg-opacity-75" aria-hidden="true" onClick={() => setSidebarOpen(false)} />
        <div className="fixed inset-y-0 left-0 flex w-64 max-w-[85vw] flex-col bg-white shadow-xl">
          <div className="flex h-16 items-center justify-between px-4">
            <h1 className="text-xl font-bold text-gray-900">Luxor Admin</h1>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-md p-1 text-gray-400 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            >
              <XMarkIcon className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
          <nav className="flex-1 space-y-1 px-2 py-4 overflow-y-auto">
            {navigation.map((item) => {
              return (
                <NavLink
                  key={item.name}
                  to={item.href}
                  className={navLinkClass}
                  onClick={() => setSidebarOpen(false)}
                >
                  <item.icon className="mr-3 h-6 w-6 flex-shrink-0" aria-hidden="true" />
                  {item.name}
                </NavLink>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Desktop sidebar - adjusted to stay within footer boundaries */}
      <aside
        aria-label="Admin sidebar"
        className="hidden lg:fixed lg:flex lg:w-64 lg:flex-col bg-white border-r border-gray-200" 
        style={{ 
          top: '80px', 
          bottom: '150px', // Increased bottom margin to accommodate footer
          maxHeight: 'calc(100vh - 230px)', // Ensures sidebar doesn't exceed viewport height minus navbar and footer
          overflowY: 'auto'
        }}
      >
        <div className="flex flex-col flex-grow pt-5 pb-4">
          <div className="flex items-center flex-shrink-0 px-4">
            <h1 className="text-xl font-bold text-gray-900">Luxor Admin</h1>
          </div>
          <div className="mt-5 flex-grow flex flex-col">
            <nav aria-label="Admin navigation" className="flex-1 px-2 space-y-1">
              {navigation.map((item) => {
                return (
                  <NavLink
                    key={item.name}
                    to={item.href}
                    className={navLinkClass}
                  >
                    <item.icon className="mr-3 h-6 w-6 flex-shrink-0" aria-hidden="true" />
                    {item.name}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>
      </aside>

      {/* Main content - adjusted to accommodate fixed navbar */}
      <div className="lg:pl-64 flex flex-col flex-1 pt-16">
        {/* Top bar */}
        <div className="sticky top-[80px] z-10 flex-shrink-0 flex h-16 bg-white shadow">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={sidebarOpen}
            aria-controls="admin-mobile-sidebar"
            className="px-4 border-r border-gray-200 text-gray-500 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-yellow-500 lg:hidden"
          >
            <Bars3Icon className="h-6 w-6" aria-hidden="true" />
          </button>
          <div className="flex-1 px-4 flex justify-between">
            <div className="flex-1 flex">
              <div className="w-full flex md:ml-0">
                <div className="relative w-full text-gray-400 focus-within:text-gray-600">
                  <div className="absolute inset-y-0 left-0 flex items-center pointer-events-none">
                    <span className="text-lg font-semibold text-gray-900">
                      {navigation.find(item => item.href === location.pathname)?.name || 'Admin Panel'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div className="ml-4 flex items-center md:ml-6">
              <div className="relative ml-3">
                <div className="flex items-center space-x-4">
                  <span className="hidden md:block text-xs lg:text-sm text-gray-700 truncate max-w-[120px] lg:max-w-[240px]" title={displayName}>Welcome, {displayName}</span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    aria-label="Sign out"
                    title="Sign out"
                    className="bg-white p-1 rounded-full text-gray-400 hover:text-yellow-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500"
                  >
                    <ArrowRightOnRectangleIcon className="h-6 w-6" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Page content */}
        <main className="flex-1 pb-32"> {/* Increased padding at bottom for footer */}
          <div className="py-6">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
