package routes

import (
	"luxorholidayhomes/backend/controllers"
	"luxorholidayhomes/backend/middleware"
	"time"

	"github.com/gofiber/fiber/v2"
)

// SetupAuthRoutes registers authentication related routes
func SetupAuthRoutes(app *fiber.App) {
	auth := app.Group("/api/auth")

	// Authentication limits are intentionally applied by both client IP and
	// normalized email. This prevents bypass by rotating either identifier.
	auth.Post("/send-otp",
		middleware.RateLimitMiddleware(10, time.Minute),
		middleware.RateLimitBodyFieldMiddleware(5, time.Minute, "email"),
		controllers.SendOTP)
	auth.Post("/verify-otp",
		middleware.RateLimitMiddleware(20, time.Minute),
		middleware.RateLimitBodyFieldMiddleware(10, time.Minute, "email"),
		controllers.VerifyOTP)
	auth.Post("/reset-password",
		middleware.RateLimitMiddleware(10, time.Hour),
		middleware.RateLimitBodyFieldMiddleware(3, time.Hour, "email"),
		controllers.ResetPassword)
	auth.Post("/login",
		middleware.RateLimitMiddleware(20, 15*time.Minute),
		middleware.RateLimitBodyFieldMiddleware(5, 15*time.Minute, "email"),
		controllers.Login)
	auth.Post("/admin/login",
		middleware.RateLimitMiddleware(3, 15*time.Minute),
		middleware.RateLimitBodyFieldMiddleware(3, 15*time.Minute, "email"),
		controllers.AdminLogin)
	auth.Post("/forgot-password",
		middleware.RateLimitMiddleware(10, time.Hour),
		middleware.RateLimitBodyFieldMiddleware(3, time.Hour, "email"),
		controllers.ForgotPassword)
	auth.Post("/logout", controllers.Logout)

	// Complete profile endpoints. Issuing/consuming the email-verification OTP is
	// public because proving mailbox control is the point; applying it to a profile
	// requires a session. The issuing endpoint is rate-limited like every other
	// OTP endpoint so it cannot be used to spray verification emails.
	complete := app.Group("/api/complete/profile")
	complete.Post("/email/verify",
		middleware.RateLimitMiddleware(10, time.Minute),
		middleware.RateLimitBodyFieldMiddleware(5, time.Minute, "email"),
		controllers.VerifyCompleteProfileEmail)
	complete.Post("/email/update", middleware.AuthRequired, controllers.UpdateCompleteProfileEmail)
}
