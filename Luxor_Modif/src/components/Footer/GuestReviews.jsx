import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { API_BASE_URL } from '../../config/api';
import { fetchVillasCached } from '../../utils/apiClient';
import { useVillaCoverMap, coverForName, storageThumbUrl } from '../../utils/villaImageUtils';
import PaginationControls from '../PaginationControls';
import { useServerRecovery } from '../../context/ServerStatusContext';
import SEOHead from '../SEO/SEOHead';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const displayAuthor = (author) => {
  const name = (author || '').trim();
  if (!name) return 'Guest';
  return EMAIL_RE.test(name) ? 'Verified Guest' : name;
};

const GuestReviews = () => {
  const { userData, authToken } = useAuth();
  const navigate = useNavigate();
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const submittingRef = useRef(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [submissionError, setSubmissionError] = useState('');
  const [fetchError, setFetchError] = useState('');
  const [loading, setLoading] = useState(true);
  const [newReviews, setNewReviews] = useState([]);
  const [formData, setFormData] = useState({
    villaId: '',
    rating: 5,
    reviewText: ''
  });
  const [villaOptions, setVillaOptions] = useState([]);
  const [villaLocations, setVillaLocations] = useState({});
  const coverMap = useVillaCoverMap();
  const coverSrc = (name) => {
    const c = coverForName(coverMap, name);
    return c ? storageThumbUrl(c) : "/placeholder.svg";
  };

  const fetchReviews = async () => {
    setLoading(true);
    try {
      const [revRes, vdata] = await Promise.all([
        fetch(`${API_BASE_URL}/api/reviews`),
        fetchVillasCached().catch(() => null),
      ]);
      if (!revRes.ok) throw new Error('Request failed');
      const data = await revRes.json();
      setNewReviews(data.reviews || []);
      setFetchError('');
      setPage(1);
      if (vdata) {
        const list = Array.isArray(vdata) ? vdata : (vdata.villas || vdata.data || []);
        setVillaOptions(list.map((v) => ({ id: v.id || v._id, name: v.name })).filter((v) => v.id && v.name));
        const loc = {};
        list.forEach((v) => { if (v.name) loc[v.name] = v.location || ''; });
        setVillaLocations(loc);
      }
    } catch (error) {
      setFetchError(error instanceof TypeError
        ? "We couldn't reach the server to load reviews. Please try again in a moment."
        : 'Reviews could not be loaded right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Fetch reviews once on mount; successful submissions refetch explicitly.
  useEffect(() => {
    fetchReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useServerRecovery(() => {
    if (fetchError) fetchReviews();
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!authToken) {
      navigate('/sign-in', { state: { from: '/reviews' } });
      return;
    }

    if (!formData.villaId) {
      setSubmissionError('Please select the villa you stayed at');
      return;
    }
    if (formData.reviewText.trim().length < 20) {
      setSubmissionError('Please write at least 20 characters about your stay');
      return;
    }

    submittingRef.current = true;
    setIsSubmittingReview(true);
    setSubmissionError('');

    try {
      const response = await fetch(`${API_BASE_URL}/api/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          // Field names must match the Go ReviewInput. Villa is sent by id
          // (exact DB row) plus its display name; the backend re-resolves
          // the canonical name and author from the session server-side.
          villaId: formData.villaId,
          villaName: villaOptions.find((v) => v.id === formData.villaId)?.name || '',
          rating: parseInt(formData.rating),
          comment: formData.reviewText.trim(),
          location: villaLocations[villaOptions.find((v) => v.id === formData.villaId)?.name] || '',
          author: userData?.name || '',
        })
      });

      if (response.ok) {
        setReviewSubmitted(true);
        setFormData({
          villaId: '',
          rating: 5,
          reviewText: ''
        });
        fetchReviews();
        
        // Show success for 3 seconds
        setTimeout(() => {
          setReviewSubmitted(false);
        }, 3000);
      } else {
        const errorData = await response.json().catch(() => ({}));
        setSubmissionError(errorData.error || errorData.message || 'Failed to submit review. Please try again.');
      }
    } catch (error) {
      setSubmissionError('Network error. Please check your connection and try again.');
    } finally {
      submittingRef.current = false;
      setIsSubmittingReview(false);
    }
  };

  const reviews = newReviews;
  const totalReviews = reviews.length;
  const avgRating = totalReviews
    ? reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / totalReviews
    : 0;
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;
  const pagedReviews = reviews.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  useEffect(() => {
    const tp = Math.max(1, Math.ceil(reviews.length / PAGE_SIZE));
    if (page > tp) setPage(tp);
  }, [reviews.length, page]);

  const renderStars = (rating) => {
    return Array(5).fill(0).map((_, index) => (
      <span key={index} className={index < rating ? 'text-[#D4AF37]' : 'text-gray-300'}>★</span>
    ));
  };

  return (
    <>
      <SEOHead
        title="Guest Reviews | Luxor Holiday Home Stays"
        description="Read authentic guest reviews of Luxor Holiday Home Stays villas in Chennai and Pondicherry, and share your own stay experience."
      />
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="text-center mb-16">
        <motion.h1 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="text-4xl font-playfair font-bold text-gray-800 mb-4"
        >
          Guest Reviews
        </motion.h1>
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="text-lg text-gray-600 max-w-3xl mx-auto"
        >
          Discover what our guests have to say about their experiences staying at our luxury properties.
          Authentic feedback from travelers who have enjoyed our premium accommodations and services.
        </motion.p>
      </div>

      {loading && reviews.length === 0 ? (
        <div className="bg-[#F6F9FC] rounded-xl p-8 mb-16 text-center text-gray-600" role="status" aria-live="polite">
          Loading guest reviews…
        </div>
      ) : (
        <>
          {reviews.length > 0 && (
            <>
              {/* Review Stats */}
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.2 }}
                className="bg-[#F6F9FC] rounded-xl p-8 mb-16 flex flex-col md:flex-row items-center justify-between"
              >
                <div className="text-center md:text-left mb-6 md:mb-0">
                  <h2 className="text-3xl font-playfair font-bold text-gray-800">{avgRating ? avgRating.toFixed(1) : "—"}<span className="text-lg text-gray-500 font-normal">/5</span></h2>
                  <div className="text-xl text-[#D4AF37] my-2" role="img" aria-label={avgRating ? `Average rating ${avgRating.toFixed(1)} out of 5` : "No ratings yet"}>{renderStars(Math.round(avgRating))}</div>
                  <p className="text-gray-600">Based on {totalReviews} published guest review{totalReviews === 1 ? "" : "s"}</p>
                </div>

                <div className="w-full max-w-sm space-y-1.5">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = reviews.filter((r) => Number(r.rating) === star).length;
                    const pct = totalReviews ? (count / totalReviews) * 100 : 0;
                    return (
                      <div key={star} className="flex items-center gap-2 text-xs text-gray-600">
                        <span className="w-6 text-right font-medium">{star} ★</span>
                        <div className="flex-1 h-2 rounded-full bg-gray-200 overflow-hidden">
                          <div className="h-full bg-[#D4AF37] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-8">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>

              {/* Reviews */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-16">
                {pagedReviews.map((review, index) => (
                  <motion.div
                    key={review.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.24) }}
                    className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden"
                  >
                    <div className="h-56 overflow-hidden bg-gray-100">
                      <img
                        src={coverSrc(review.villaName)}
                        alt={review.villaName || 'Villa'}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                        onError={(e) => { e.currentTarget.src = "/placeholder.svg"; }}
                      />
                    </div>
                    <div className="p-6">
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <h3 className="font-medium text-lg text-gray-800">{displayAuthor(review.author)}</h3>
                          <p className="text-sm text-gray-500">{review.location || villaLocations[review.villaName] || ""}</p>
                        </div>
                        <div className="text-sm text-gray-500">{review.createdAt ? new Date(review.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""}</div>
                      </div>

                      <div className="flex items-center mb-2">
                        <span className="text-lg mr-2" role="img" aria-label={`Rated ${review.rating} out of 5`}>{renderStars(review.rating)}</span>
                        <span className="text-gray-600 text-sm">for {review.villaName}</span>
                      </div>

                      <p className="text-gray-700 mt-4">{review.comment}</p>
                    </div>
                  </motion.div>
                ))}
              </div>

              <PaginationControls page={page} pageSize={PAGE_SIZE} total={reviews.length} hasMore={page * PAGE_SIZE < reviews.length} onPageChange={setPage} />
            </>
          )}

          {!loading && reviews.length === 0 && !fetchError && (
            <div className="text-center text-gray-500 mb-12">No reviews yet — be the first to share yours below.</div>
          )}
        </>
      )}

      {fetchError && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-6 text-center text-sm" role="alert">
          <p>{fetchError}</p>
          <button type="button" onClick={() => fetchReviews()} className="mt-2 font-semibold underline underline-offset-2 hover:text-red-900">Retry</button>
        </div>
      )}

      {/* Submit Review Form */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7 }}
        viewport={{ once: true }}
        className="bg-[#D4AF37] rounded-xl p-8 text-white mb-16"
      >
        <h2 className="text-2xl font-playfair font-bold mb-4 text-center">Share Your Experience</h2>
        <p className="mb-6 max-w-2xl mx-auto text-center">
          Have you stayed with us recently? We'd love to hear about your experience.
          Your feedback helps us improve and assists other travelers in making their decision.
        </p>

        {/* Review Form Card */}
        <motion.div 
          className="bg-white rounded-xl shadow-lg overflow-hidden border border-gray-100 max-w-3xl mx-auto"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          viewport={{ once: true }}
        >
          {!authToken && (
            <div className="bg-amber-50 border-b border-amber-100 p-4 flex items-center justify-between">
              <div className="flex items-center">
                <svg className="w-5 h-5 text-amber-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
                <p className="text-amber-700 text-sm">Please sign in to submit a review</p>
              </div>
              <Link to="/sign-in" state={{ from: '/reviews' }} className="text-sm font-medium text-[#D4AF37] hover:text-[#BFA181] transition-colors">
                Sign In
              </Link>
            </div>
          )}

          {reviewSubmitted && (
            <div className="bg-green-50 border-b border-green-100 p-4">
              <div className="flex items-center">
                <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
                </svg>
                <p className="text-green-700">Thank you! Your review has been submitted successfully.</p>
              </div>
            </div>
          )}

          {submissionError && (
            <div className="bg-red-50 border-b border-red-100 p-4">
              <div className="flex items-center">
                <svg className="w-5 h-5 text-red-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
                <p className="text-red-700">{submissionError}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmitReview} className="p-6">
            <div className="mb-4">
              <div>
                <label htmlFor="villaName" className="block text-sm font-medium text-gray-700 mb-1">Villa Name*</label>
                <select
                  id="villaName"
                  name="villaId"
                  value={formData.villaId}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:border-transparent"
                >
                  <option value="">Select villa</option>
                  {villaOptions.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mb-4">
              <label htmlFor="rating" className="block text-sm font-medium text-gray-700 mb-1">Rating*</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${star} star${star > 1 ? "s" : ""}`}
                    aria-pressed={formData.rating === star}
                    onClick={() => setFormData({ ...formData, rating: star })}
                    className="rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2"
                  >
                    <svg
                      className={`w-8 h-8 ${formData.rating >= star ? 'text-[#D4AF37]' : 'text-gray-300'} transition-colors`}
                      fill="currentColor"
                      viewBox="0 0 20 20"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"></path>
                    </svg>
                  </button>
                ))}
                <span className="ml-2 text-sm text-gray-600">
                  {formData.rating === 1 && "Poor"}
                  {formData.rating === 2 && "Fair"}
                  {formData.rating === 3 && "Average"}
                  {formData.rating === 4 && "Good"}
                  {formData.rating === 5 && "Excellent"}
                </span>
              </div>
            </div>

            <div className="mb-6">
              <label htmlFor="reviewText" className="block text-sm font-medium text-gray-700 mb-1">Your Review*</label>
              <textarea
                id="reviewText"
                name="reviewText"
                rows="5"
                value={formData.reviewText}
                onChange={handleInputChange}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:border-transparent resize-none"
                placeholder="Share your experience at our luxury villa..."
                maxLength={500}
              ></textarea>
              <p className="text-xs text-gray-500 mt-1">
                {formData.reviewText.length}/500 characters
              </p>
            </div>

            <div className="flex justify-end">
              <motion.button
                type="submit"
                disabled={isSubmittingReview || !authToken}
                whileHover={{ scale: authToken ? 1.02 : 1 }}
                whileTap={{ scale: authToken ? 0.98 : 1 }}
                className={`px-6 py-2 rounded-lg font-medium flex items-center ${
                  !authToken 
                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed' 
                    : 'bg-[#D4AF37] text-white hover:bg-[#BFA181] transition-colors'
                }`}
              >
                {isSubmittingReview ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Submitting...
                  </>
                ) : (
                  'Submit Review'
                )}
              </motion.button>
            </div>
          </form>
        </motion.div>
      </motion.div>

      {/* Review Policy */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7 }}
        viewport={{ once: true }}
        className="bg-white rounded-xl border border-gray-100 overflow-hidden max-w-3xl mx-auto"
      >
        <div className="p-8">
          <h2 className="text-xl font-playfair font-bold text-gray-800 mb-4">Our Review Policy</h2>
          <ul className="space-y-3">
            <li className="flex items-start gap-2">
              <span className="text-[#D4AF37] mt-1">✓</span>
              <span className="text-gray-700">All reviews are from verified guests who have stayed at our properties</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#D4AF37] mt-1">✓</span>
              <span className="text-gray-700">Reviews are published without any editing, though we reserve the right to remove inappropriate content</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#D4AF37] mt-1">✓</span>
              <span className="text-gray-700">We respond to all reviews, especially those highlighting areas for improvement</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#D4AF37] mt-1">✓</span>
              <span className="text-gray-700">Reviews are published within 14 days of submission after verification</span>
            </li>
          </ul>
        </div>
      </motion.div>
    </div>
    </>
  );
};

export default GuestReviews;
