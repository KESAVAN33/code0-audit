package app

import (
	"errors"
	"os"
	"strings"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/routes"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
)

// CreateApp initializes and configures the Fiber application
func CreateApp() *fiber.App {
	// Connect to database if not already connected
	database.ConnectDB()

	app := fiber.New(fiber.Config{
		AppName: "Luxor Holiday Home Stays API",
		// Vercel caps a request around 4.5 MB, so a 50 MB limit only invited
		// expensive bodies on the public POST endpoints.
		BodyLimit: 4 * 1024 * 1024,
		// Keep framework-level errors (413 body too large, 404 route, etc.) in
		// the same JSON shape as every other API error so clients never receive
		// raw developer/plain-text bodies.
		ErrorHandler: func(c *fiber.Ctx, err error) error {
			code := fiber.StatusInternalServerError
			msg := "Something went wrong. Please try again."
			var fe *fiber.Error
			if errors.As(err, &fe) {
				code = fe.Code
				if fe.Code < 500 && fe.Message != "" {
					msg = fe.Message
				}
			}
			return c.Status(code).JSON(fiber.Map{"success": false, "error": msg})
		},
	})

	// Panic Recovery Middleware
	app.Use(recover.New())

	// Logger Middleware in development or if enabled
	if os.Getenv("ENVIRONMENT") != "production" || os.Getenv("ENABLE_LOGS") == "true" {
		app.Use(logger.New())
	}

	// CORS Middleware - Restricted strictly to https://www.luxorholidayhomestays.com
	allowedOrigins := os.Getenv("ALLOWED_ORIGINS")
	if allowedOrigins == "" {
		if os.Getenv("ENVIRONMENT") == "production" {
			allowedOrigins = "https://www.luxorholidayhomestays.com,https://luxorholidayhomestays.com"
		} else {
			allowedOrigins = "https://www.luxorholidayhomestays.com,https://luxorholidayhomestays.com,http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:4174,http://127.0.0.1:4174,http://localhost:3000,http://127.0.0.1:3000,http://localhost:9000,http://127.0.0.1:9000"
		}
	}

	app.Use(cors.New(cors.Config{
		AllowOrigins:     allowedOrigins,
		AllowHeaders:     "Origin, Content-Type, Accept, Authorization, X-Requested-With, Idempotency-Key",
		AllowMethods:     "GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD",
		AllowCredentials: true,
	}))

	// Strict Origin verification middleware in production uses the same configured
	// allowlist as CORS, avoiding a second hardcoded policy.
	allowedOriginSet := make(map[string]struct{})
	for _, origin := range strings.Split(allowedOrigins, ",") {
		if trimmed := strings.TrimSpace(origin); trimmed != "" {
			allowedOriginSet[trimmed] = struct{}{}
		}
	}
	app.Use(func(c *fiber.Ctx) error {
		origin := c.Get("Origin")
		if origin != "" && os.Getenv("ENVIRONMENT") == "production" {
			if _, allowed := allowedOriginSet[origin]; !allowed {
				return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "Forbidden: Request origin not allowed"})
			}
		}
		return c.Next()
	})

	// Security Headers
	app.Use(func(c *fiber.Ctx) error {
		c.Set("X-Content-Type-Options", "nosniff")
		c.Set("X-Frame-Options", "DENY")
		c.Set("X-XSS-Protection", "1; mode=block")
		// Razorpay's checkout loads its script and opens its own frame, so those
		// origins are explicitly allowed alongside the backend's own resources.
		c.Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' https://checkout.razorpay.com; frame-src https://api.razorpay.com; connect-src 'self' https://api.razorpay.com")
		// HSTS only makes sense once the site is served over HTTPS; emitting it in
		// development would pin browsers to a scheme the dev server cannot satisfy.
		if os.Getenv("ENVIRONMENT") == "production" {
			c.Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		}
		return c.Next()
	})

	// Cache only public, non-sensitive responses. Authentication, bookings,
	// payments, and admin routes remain explicitly non-cacheable below.
	app.Use(func(c *fiber.Ctx) error {
		path := c.Path()
		if strings.HasPrefix(path, "/api/auth") || strings.HasPrefix(path, "/api/bookings") || strings.HasPrefix(path, "/api/booking-locks") || strings.HasPrefix(path, "/api/payments") || path == "/api/quote" || path == "/api/villas" || strings.HasPrefix(path, "/api/admin") || strings.HasPrefix(path, "/api/users") {
			c.Set("Cache-Control", "no-store")
		} else if path == "/api/villa-info" || path == "/api/reviews" || path == "/api/amenities/all" {
			c.Set("Cache-Control", "public, max-age=60, stale-while-revalidate=300")
		}
		return c.Next()
	})

	// Public Health and Root Check Routes (Defined first to guarantee public access)
	app.Get("/", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"status":  "ok",
			"message": "Luxor Holiday Home Stays Go Backend API is running",
			"version": "1.0.0",
		})
	})

	app.Get("/api", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"status":  "ok",
			"message": "Luxor Holiday Home Stays API",
		})
	})

	app.Get("/api/health", func(c *fiber.Ctx) error {
		dbStatus := "connected"
		if !database.IsConnected() {
			database.ConnectDB()
			if !database.IsConnected() {
				dbStatus = "disconnected"
			}
		}
		return c.JSON(fiber.Map{
			"status":   "ok",
			"database": dbStatus,
		})
	})

	// Auto-reconnect DB middleware for API routes if not connected
	app.Use(func(c *fiber.Ctx) error {
		if !database.IsConnected() {
			database.ConnectDB()
			if !database.IsConnected() {
				path := c.Path()
				if path == "/" || path == "/api" || path == "/api/health" {
					return c.Next()
				}
				return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
					"success": false,
					"error":   "Our booking service is temporarily unavailable. Please try again in a moment.",
					"code":    "service_unavailable",
				})
			}
		}
		return c.Next()
	})

	// Register Application Routes
	routes.SetupAuthRoutes(app)
	routes.SetupAPIRoutes(app)

	return app
}
