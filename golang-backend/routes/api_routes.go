package routes

import (
	"luxorholidayhomes/backend/controllers"
	"luxorholidayhomes/backend/middleware"
	"time"

	"github.com/gofiber/fiber/v2"
)

func SetupAPIRoutes(app *fiber.App) {
	api := app.Group("/api")

	// Public Villa Routes
	api.Get("/villas", controllers.GetAllVillas)
	api.Get("/villas/:id", controllers.GetVillaByID)
	api.Get("/rooms/:id", controllers.GetRoomByID)

	// Public Blocked Dates Routes (sanitized: no admin ids / internal notes)
	api.Get("/blocked-dates/villa/:villaId", controllers.GetPublicVillaBlockedDates)
	api.Get("/blocked-dates", controllers.GetPublicBlockedDates)
	api.Get("/bookings/blocked-dates/:villaId", controllers.GetVillaBookingBlockedDates)

	// Public Booking Search. Guest details and single-booking lookup are PII and
	// live in the protected group below.
	api.Get("/bookings/search", controllers.SearchBookings)
	api.Post("/quote", middleware.RateLimitMiddleware(30, time.Minute), controllers.QuoteBooking)

	// Public Villa Info Routes
	api.Get("/villa-info", controllers.GetAllVillaInfo)
	api.Get("/villa-info/villa/:villaId", controllers.GetVillaInfoByVillaID)
	api.Get("/villa-info/:id", controllers.GetVillaInfoByID)

	// Public Reviews Routes
	api.Get("/reviews", controllers.GetAllReviews)

	// Public Contact / Inquiry Routes
	api.Post("/contact",
		middleware.RateLimitMiddleware(10, time.Minute),
		middleware.RateLimitBodyFieldMiddleware(3, time.Hour, "email"),
		controllers.SubmitContactForm)

	// Public Newsletter Routes
	api.Post("/newsletter/subscribe",
		middleware.RateLimitMiddleware(20, time.Minute),
		middleware.RateLimitBodyFieldMiddleware(3, 24*time.Hour, "email"),
		controllers.Subscribe)
	api.Post("/newsletter/unsubscribe",
		middleware.RateLimitMiddleware(20, time.Minute),
		middleware.RateLimitBodyFieldMiddleware(5, time.Hour, "email"),
		controllers.Unsubscribe)

	// Public Offer/Discount Routes
	api.Get("/offers/active", controllers.GetAllActiveOffers)
	api.Get("/offers/villa/:villaName", controllers.GetVillaOffers)
	api.Get("/offers/villa/:villaName/date", controllers.GetVillaOfferForDate)
	api.Get("/offers/villa/:villaName/date-range", controllers.GetVillaOffersForDateRange)

	// Public Amenities Routes
	api.Get("/amenities/villa/:villaName", controllers.GetVillaAmenities)
	api.Get("/amenities/all", controllers.GetAllVillasAmenities)

	// Public / Optional Booking Lock Check
	api.Get("/booking-locks/check", controllers.CheckBookingLock)

	// User Profile Routes (Protected)
	user := api.Group("/users", middleware.AuthRequired)
	user.Get("/profile", controllers.GetProfile)
	user.Put("/profile", controllers.UpdateProfile)
	user.Get("/favorites", controllers.GetUserFavorites)
	user.Post("/favorites", controllers.AddFavorite)
	user.Delete("/favorites/:id", controllers.RemoveFavorite)

	// Writing a review requires a session so it can be attributed and gated on a
	// real booking; reading them stays public.
	reviews := api.Group("/reviews", middleware.AuthRequired)
	reviews.Post("/", controllers.CreateReview)

	// User Booking Routes (Protected)
	userBookings := api.Group("/bookings", middleware.AuthRequired)
	userBookings.Post("/", middleware.RateLimitUserMiddleware(5, time.Minute), controllers.CreateBooking)
	userBookings.Get("/my", controllers.GetUserBookings)
	userBookings.Get("/guest-details", controllers.GetGuestDetails)
	userBookings.Get("/:id", controllers.GetBookingByID)
	userBookings.Get("/:id/receipt", controllers.ServeBookingReceipt)
	userBookings.Get("/:id/invoice", controllers.ServeBookingInvoice)
	userBookings.Post("/:id/cancel", middleware.RateLimitUserMiddleware(3, time.Hour), controllers.CancelBooking)

	// Booking Lock Routes (Protected)
	userLocks := api.Group("/booking-locks", middleware.AuthRequired)
	userLocks.Post("/", middleware.RateLimitUserMiddleware(10, time.Minute), controllers.CreateBookingLock)
	userLocks.Delete("/:id", middleware.RateLimitUserMiddleware(20, time.Minute), controllers.ReleaseBookingLock)

	// User Cancellation Requests (Protected)
	userCancelRequests := api.Group("/cancel-requests", middleware.AuthRequired)
	userCancelRequests.Post("/", middleware.RateLimitUserMiddleware(3, 24*time.Hour), controllers.SubmitCancelRequest)
	userCancelRequests.Get("/my", controllers.GetUserCancelRequests)

	// User Payment Routes (Protected)
	// Mobile UPI redirect return (public: Razorpay posts here without our JWT;
	// payment is only trusted after /verify re-checks the signature).
	api.All("/payments/razorpay-callback", controllers.RazorpayCallback)
	payments := api.Group("/payments", middleware.AuthRequired)
	payments.Post("/create-order", middleware.RateLimitUserMiddleware(10, time.Minute), controllers.CreateRazorpayOrder)
	payments.Post("/verify", middleware.RateLimitUserMiddleware(20, time.Minute), controllers.VerifyPayment)

	// Admin-Only Routes
	admin := api.Group("/admin", middleware.AuthRequired, middleware.AdminOnly)

	// Admin Villa Management & Images
	admin.Post("/villas", controllers.AdminCreateVilla)
	admin.Put("/villas/:id", controllers.AdminUpdateVilla)
	admin.Delete("/villas/:id", controllers.AdminDeleteVilla)
	admin.Get("/villa-images/:villaName", controllers.AdminGetVillaImages)
	admin.Post("/villa-images", controllers.AdminUpdateVillaImages)
	admin.Post("/villa-images/sign-upload", middleware.RateLimitUserMiddleware(30, time.Minute), controllers.AdminSignVillaImageUpload)
	admin.Get("/audit-logs", controllers.AdminGetAuditLogs)
	admin.Post("/villa-images/delete", middleware.RateLimitUserMiddleware(30, time.Minute), controllers.AdminDeleteVillaImage)

	// Admin Villa Info Management
	admin.Post("/villa-info", controllers.CreateVillaInfo)
	admin.Put("/villa-info/:id", controllers.UpdateVillaInfo)
	admin.Delete("/villa-info/:id", controllers.DeleteVillaInfo)

	// Admin Booking Management
	admin.Get("/bookings", controllers.AdminGetAllBookings)
	admin.Put("/bookings/:id", controllers.AdminUpdateBookingStatus)
	admin.Get("/bookings/:id/receipt", controllers.ServeBookingReceipt)
	admin.Get("/bookings/:id/invoice", controllers.ServeBookingInvoice)

	// Admin User Management
	admin.Get("/users", controllers.AdminGetAllUsers)
	admin.Post("/users", controllers.AdminCreateUser)
	admin.Put("/users/:id", controllers.AdminUpdateUser)
	admin.Delete("/users/:id", controllers.AdminDeleteUser)

	// Admin Offer Management
	admin.Post("/offers", controllers.AdminCreateOffer)
	admin.Get("/offers", controllers.AdminGetAllOffers)
	admin.Put("/offers/:id", controllers.AdminUpdateOffer)
	admin.Delete("/offers/:id", controllers.AdminDeleteOffer)

	// Admin Newsletter Subscriber Management
	admin.Get("/newsletter", controllers.AdminGetAllSubscribers)
	admin.Post("/newsletter", controllers.AdminCreateSubscriber)
	admin.Get("/newsletter/export", controllers.AdminExportSubscribersCSV)
	admin.Post("/newsletter/send", controllers.AdminSendNewsletter)
	admin.Put("/newsletter/:id", controllers.AdminUpdateSubscriber)
	admin.Delete("/newsletter/:id", controllers.AdminDeleteSubscriber)

	// Admin Blocked Dates Management
	admin.Get("/blocked-dates", controllers.GetAllBlockedDates)
	admin.Post("/blocked-dates", controllers.CreateBlockedDate)
	admin.Delete("/blocked-dates/:id", controllers.DeleteBlockedDate)

	// Admin Amenities Management
	admin.Get("/amenities", controllers.AdminGetAllAmenities)
	admin.Post("/amenities", controllers.AdminCreateAmenity)
	admin.Put("/amenities/:id", controllers.AdminUpdateAmenity)
	admin.Delete("/amenities/:id", controllers.AdminDeleteAmenity)

	// Admin Cancellation Request Management
	admin.Get("/cancel-requests", controllers.AdminGetAllCancelRequests)
	admin.Put("/cancel-requests/:id", controllers.AdminProcessCancelRequest)

	// Admin Manual Booking & Verification
	admin.Post("/manual-booking", controllers.AdminCreateManualBooking)
	admin.Get("/manual-booking/blocked-dates", controllers.GetVillaBlockedDates)
	admin.Get("/manual-booking/check-availability", controllers.CheckVillaAvailability)
}
