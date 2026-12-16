import React, { useEffect, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import AOS from 'aos';
import 'aos/dist/aos.css';
import { Route, Routes, useLocation, Navigate } from 'react-router-dom'
import { FaWhatsapp } from 'react-icons/fa';
import "./App.css";
import { ToastProvider } from './context/ToastContext';
import Toast from './components/Toast';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider } from './context/AuthContext';
import { ServerStatusProvider } from './context/ServerStatusContext';
import ServerStatusBanner from './components/ServerStatusBanner';

// Always loaded components
import Navbar from './components/Navbar'
import SEOHead from './components/SEO/SEOHead';
import Footer from './components/Footer'
import AuthGuard from './components/AuthGuard';
import Layout from './components/Adminpanel/Layout';
import ProtectedRoute from './components/Adminpanel/Protected';
import ErrorBoundary from './components/ErrorBoundary';

// Lazy loaded components - main pages
const Home = lazy(() => import('./pages/Home'))
const AllRooms = lazy(() => import('./pages/AllRooms'))
const VillaDetails = lazy(() => import('./pages/VillaDetails'))
const MyBookings = lazy(() => import('./pages/MyBookings'))
const BookingDetails = lazy(() => import('./pages/BookingDetails'));
const Contact = lazy(() => import('./pages/Contact'))
const About = lazy(() => import('./pages/About'));
const SearchResults = lazy(() => import('./pages/SearchResults'));
const SignIn = lazy(() => import('./pages/SignIn'));
const PhotoGallery = lazy(() => import('./pages/PhotoGallery'));
const BookingReview = lazy(() => import('./pages/BookingReview'));

// Lazy loaded components - admin pages
const AdminDashboard = lazy(() => import('./pages/Dashboard'));
const VillaManagement = lazy(() => import('./pages/Admin/VillaManagement'));
const BookingManagement = lazy(() => import('./pages/Admin/BookingManagement'));
const UserManagement = lazy(() => import('./pages/Admin/userManagement'));
const VillaInfoManagementPage = lazy(() => import('./pages/Admin/VillaInfoManagementPage'));
const AmenitiesManagement = lazy(() => import('./pages/Admin/AmenitiesManagement'));
const NewsletterManagement = lazy(() => import('./pages/Admin/NewsletterManagement'));
const ManualBookingManagement = lazy(() => import('./pages/Admin/ManualBookingManagement'));
const OffersManagement = lazy(() => import('./pages/Admin/OffersManagement'));
const BlockedDatesManagement = lazy(() => import('./pages/Admin/BlockedDatesManagement'));
const CancelRequestsManagementPage = lazy(() => import('./pages/Admin/CancelRequestsManagementPage'));
const AuditLogs = lazy(() => import('./pages/Admin/AuditLogs'));

// Lazy loaded components - footer pages
const AboutGallery = lazy(() => import('./components/About/Gallery'))
const GuestReviews = lazy(() => import('./components/Footer/GuestReviews'));
const PrivacyPolicy = lazy(() => import('./components/Footer/PrivacyPolicy'));
const TermsConditions = lazy(() => import('./components/Footer/TermsConditions'));
function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    // Initialize AOS animation library
    AOS.init({
      duration: 1000,
      once: true,
    });


  }, []);

  // Scroll to top when route changes
  useEffect(() => {
    window.scrollTo(0, 0);

    // Ensure body scroll is enabled when routes change
    document.body.style.overflow = '';
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.width = '';
  }, [pathname]);

  // Check if current path is in the admin section or villa details page
  const isOwnerPath = pathname.startsWith('/owner');
  const isVillaPage = pathname.startsWith('/villa') || pathname.startsWith('/villas');
  const hideNavbar = isOwnerPath || isVillaPage;
  // These pages render the admin Layout with its own sidebar/top bar. The
  // public language selector and WhatsApp button would otherwise sit on top
  // of tables and form fields on narrow screens.
  const adminPaths = ['/dashboard', '/bookings', '/villas', '/manual-booking',
    '/blocked-dates', '/cancel-requests', '/offers', '/amenities', '/users',
    '/newsletter', '/audit-logs', '/villa-info'];
  const isAdminPath = adminPaths.includes(pathname);

  // Default SEO configuration for the entire app
  const getDefaultSEO = () => {
    // Base SEO settings
    let seoProps = {
      title: 'Luxor Holiday Home Stays | Luxury Villas in Chennai & Pondicherry',
      description: 'Experience premium luxury villa stays in Chennai and Pondicherry with Luxor Holiday Home Stays. Book our exclusive villas with private pools and luxury amenities.',
      keywords: 'luxor, luxor holiday, luxorstay, luxor holiday homestays, luxury villas, chennai villas, pondicherry villas'
    };

    // Route-specific SEO settings
    if (pathname === '/') {
      seoProps.title = 'Luxury Villas in Chennai & Pondicherry | Luxor Holiday Home Stays';
      seoProps.description = 'Discover Luxor Holiday Home Stays - browse handpicked luxury villas with private pools and premium amenities in Chennai and Pondicherry.';
      seoProps.keywords = 'luxor, luxor holiday, luxorstay, luxor holiday homestays, luxury villas, chennai villas, pondicherry villas';
    } else if (pathname === '/home') {
      seoProps.title = 'Luxor Holiday Home Stays | Premium Luxury Villas in South India';
      seoProps.description = 'Discover Luxor Holiday Home Stays - the ultimate luxury villa experience in Chennai and Pondicherry. Book your perfect getaway today.';
    } else if (pathname.includes('chennai-villas')) {
      seoProps.title = 'Luxury Villas in Chennai | Luxor Holiday Home Stays';
      seoProps.description = 'Explore our exclusive collection of luxury villas in Chennai. Private pools, premium amenities, and exceptional service by Luxor Holiday Home Stays.';
      seoProps.keywords = 'luxor, luxor chennai, luxury villas in chennai, private pool villas, chennai homestays';
    } else if (pathname.includes('pondicherry-villas')) {
      seoProps.title = 'Beachfront Villas in Pondicherry | Luxor Holiday Home Stays';
      seoProps.description = 'Book your dream beachfront villa in Pondicherry. Experience luxury accommodations with ocean views by Luxor Holiday Home Stays.';
      seoProps.keywords = 'luxor, luxor pondicherry, pondicherry beach villas, luxury stay pondicherry';
    } else if (pathname.includes('about')) {
      seoProps.title = 'About Luxor Holiday Home Stays | Our Story & Vision';
      seoProps.description = 'Learn about Luxor Holiday Home Stays - our journey, vision, and commitment to providing exceptional luxury vacation experiences in South India.';
    } else if (pathname.includes('contact')) {
      seoProps.title = 'Contact Luxor Holiday Home Stays | Booking Inquiries';
      seoProps.description = "Reach out to Luxor Holiday Home Stays for booking inquiries, special requests, or customer support. We're here to help plan your perfect stay.";
    } else if (pathname.includes('gallery')) {
      seoProps.title = 'Photo Gallery | Luxor Holiday Home Stays Premium Villas';
      seoProps.description = 'Browse our gallery of stunning luxury villas in Chennai and Pondicherry. See the premium accommodations and amenities offered by Luxor Holiday Home Stays.';
      seoProps.keywords = 'luxor gallery, luxury villa photos, chennai villas, pondicherry villas, luxury accommodations';
    }

    return seoProps;
  };

  // Loading fallback component
  const LoadingFallback = () => (
    <div className="flex h-[50vh] items-center justify-center">
      <div className="animate-pulse flex flex-col items-center justify-center">
        <div className="w-16 h-16 border-t-4 border-b-4 border-primary rounded-full animate-spin mb-4"></div>
        <p className="text-gray-600">Loading...</p>
      </div>
    </div>
  );

  return (
    <AuthProvider>
      <ServerStatusProvider>
        <ToastProvider>
          <LanguageProvider>
            <SEOHead {...getDefaultSEO()} />
            <ServerStatusBanner />
            <div className="w-full max-w-[100vw] overflow-x-hidden">
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[10000] focus:bg-white focus:text-gray-900 focus:px-4 focus:py-2 focus:rounded-lg focus:shadow-lg focus:font-semibold"
            >
              Skip to main content
            </a>
            {!hideNavbar && <Navbar />}
            <main id="main-content" tabIndex={-1} className={`min-h-[90vh] ${hideNavbar ? '' : 'pt-[3rem] md:pt-[4rem]'}`}>
              <ErrorBoundary resetKeys={[pathname]}>
                <Suspense fallback={<LoadingFallback />}>
                  <Routes>
                    {/* Public routes */}
                    <Route path='/' element={<AllRooms />} />
                    <Route path='/home' element={<Home />} />
                    <Route path='/villa/:id' element={<VillaDetails />} />
                    <Route path='/villas/:id' element={<VillaDetails />} /> {/* Support both URL patterns */}
                    <Route path='/search-results' element={<SearchResults />} />
                    <Route path='/contact' element={<Contact />} />
                    <Route path='/gallery' element={<AboutGallery />} />
                    <Route path='/about' element={<About />} />
                    <Route path="/sign-in" element={<SignIn />} />
                    <Route path="/photogallery/:villaname" element={<PhotoGallery />} />
                    <Route path="/reviews" element={<GuestReviews />} />
                    <Route path="/privacy" element={<PrivacyPolicy />} />
                    <Route path="/terms" element={<TermsConditions />} />

                    {/* User protected routes */}
                    <Route path="/my-bookings" element={
                      <AuthGuard>
                        <MyBookings />
                      </AuthGuard>
                    } />
                    <Route path="/booking/:id" element={
                      <AuthGuard>
                        <BookingDetails />
                      </AuthGuard>
                    } />
                    <Route path="/booking-review" element={
                      <AuthGuard>
                        <BookingReview />
                      </AuthGuard>
                    } />

                    {/* Admin protected routes */}
                    <Route path="/dashboard" caseSensitive element={
                      <ProtectedRoute>
                        <Layout>
                          <AdminDashboard />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/cancel-requests" element={
                      <ProtectedRoute>
                        <Layout>
                          <CancelRequestsManagementPage />
                        </Layout>
                      </ProtectedRoute>
                    } />
                    <Route path="/amenities" element={
                      <ProtectedRoute>
                        <Layout>
                          <AmenitiesManagement />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/bookings" element={
                      <ProtectedRoute>
                        <Layout>
                          <BookingManagement />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/villas" element={
                      <ProtectedRoute>
                        <Layout>
                          <VillaManagement />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/users" element={
                      <ProtectedRoute>
                        <Layout>
                          <UserManagement />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/villa-info" element={
                      <ProtectedRoute>
                        <Layout>
                          <VillaInfoManagementPage />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/newsletter" element={
                      <ProtectedRoute>
                        <Layout>
                          <NewsletterManagement />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/manual-booking" element={
                      <ProtectedRoute>
                        <Layout>
                          <ManualBookingManagement />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/offers" element={
                      <ProtectedRoute>
                        <Layout>
                          <OffersManagement />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/audit-logs" element={
                      <ProtectedRoute>
                        <Layout>
                          <AuditLogs />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/blocked-dates" element={
                      <ProtectedRoute>
                        <Layout>
                          <BlockedDatesManagement />
                        </Layout>
                      </ProtectedRoute>
                    } />

                    <Route path="/Dashboard" element={
                      <ProtectedRoute>
                        <Navigate to="/dashboard" replace />
                      </ProtectedRoute>
                    } />

                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </main>
            {!isOwnerPath && <Footer />}
            {!isAdminPath && isVillaPage && createPortal(
              <>
                <div className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-[9999]">
                  <a
                    href="https://wa.me/918015924647?text=Hi%2C%20I%20am%20interested%20in%20booking%20a%20villas."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-green-500 text-white p-3 sm:p-4 rounded-full shadow-lg hover:bg-green-600 transition duration-300 text-xl sm:text-2xl whatsapp-button animate-pulse-slow"
                    style={{
                      boxShadow: '0 4px 15px rgba(0, 0, 0, 0.3), 0 0 10px rgba(37, 211, 102, 0.5)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      pointerEvents: 'auto',
                      touchAction: 'manipulation'
                    }}
                    aria-label="Contact us on WhatsApp"
                  >
                    <FaWhatsapp />
                  </a>
                </div>
              </>,
              document.body
            )}
          </div>
          <Toast />
        </LanguageProvider>
      </ToastProvider>
      </ServerStatusProvider>
    </AuthProvider>
  );
}

export default App;
