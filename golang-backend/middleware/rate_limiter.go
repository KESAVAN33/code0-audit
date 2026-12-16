package middleware

import (
	"encoding/json"
	"math"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
)

// Simple in-memory rate limiter
type RateLimiter struct {
	visitors map[string]*Visitor
	mu       sync.RWMutex
	rate     int
	window   time.Duration
}

type Visitor struct {
	requests []time.Time
}

func NewRateLimiter(rate int, window time.Duration) *RateLimiter {
	rl := &RateLimiter{
		visitors: make(map[string]*Visitor),
		rate:     rate,
		window:   window,
	}

	// Clean up old entries periodically
	go rl.cleanup()

	return rl
}

func (rl *RateLimiter) Allow(ip string) bool {
	allowed, _, _ := rl.AllowWithDetails(ip)
	return allowed
}

// AllowWithDetails atomically records a request and returns the remaining
// allowance plus the duration until the current window resets. The limiter is
// intentionally kept small and dependency-free; production deployments with
// more than one instance should use a shared store (see README).
func (rl *RateLimiter) AllowWithDetails(key string) (bool, int, time.Duration) {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	now := time.Now()
	visitor, exists := rl.visitors[key]

	if !exists {
		visitor = &Visitor{requests: []time.Time{now}}
		rl.visitors[key] = visitor
		return true, rl.rate - 1, rl.window
	}

	// Remove old requests outside the window
	validRequests := []time.Time{}
	for _, reqTime := range visitor.requests {
		if now.Sub(reqTime) < rl.window {
			validRequests = append(validRequests, reqTime)
		}
	}
	visitor.requests = validRequests

	// Check if rate limit exceeded
	if len(visitor.requests) >= rl.rate {
		resetAfter := rl.window
		if len(visitor.requests) > 0 {
			resetAfter = rl.window - now.Sub(visitor.requests[0])
		}
		if resetAfter < time.Second {
			resetAfter = time.Second
		}
		return false, 0, resetAfter
	}

	// Add current request
	visitor.requests = append(visitor.requests, now)
	resetAfter := rl.window
	if len(visitor.requests) > 0 {
		resetAfter = rl.window - now.Sub(visitor.requests[0])
	}
	return true, maxInt(rl.rate-len(visitor.requests), 0), resetAfter
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func (rl *RateLimiter) cleanup() {
	ticker := time.NewTicker(1 * time.Minute)
	defer ticker.Stop()

	for range ticker.C {
		rl.mu.Lock()
		now := time.Now()
		for ip, visitor := range rl.visitors {
			// Remove visitors with no recent requests
			if len(visitor.requests) == 0 || now.Sub(visitor.requests[len(visitor.requests)-1]) > rl.window*2 {
				delete(rl.visitors, ip)
			}
		}
		rl.mu.Unlock()
	}
}

// RateLimitMiddleware creates a rate limiting middleware
func RateLimitMiddleware(rate int, window time.Duration) fiber.Handler {
	limiter := NewRateLimiter(rate, window)

	return func(c *fiber.Ctx) error {
		return rateLimitRequest(c, limiter, clientIP(c))
	}
}

// RateLimitBodyFieldMiddleware adds a second independent limiter keyed by a
// normalized JSON field (normally email). It must be chained with the IP
// limiter so an attacker cannot bypass protection by changing either key.
func RateLimitBodyFieldMiddleware(rate int, window time.Duration, field string) fiber.Handler {
	limiter := NewRateLimiter(rate, window)
	return func(c *fiber.Ctx) error {
		key := field + ":" + bodyField(c, field)
		return rateLimitRequest(c, limiter, key)
	}
}

// RateLimitUserMiddleware keys authenticated requests by the verified user ID
// set by AuthRequired. It falls back to the client IP for safety if mounted
// before authentication by mistake.
func RateLimitUserMiddleware(rate int, window time.Duration) fiber.Handler {
	limiter := NewRateLimiter(rate, window)
	return func(c *fiber.Ctx) error {
		key := clientIP(c)
		if userID, ok := c.Locals("userId").(string); ok && strings.TrimSpace(userID) != "" {
			key = "user:" + strings.TrimSpace(userID)
		}
		return rateLimitRequest(c, limiter, key)
	}
}

func clientIP(c *fiber.Ctx) string {
	ip := strings.TrimSpace(c.IP())
	if ip == "" {
		return c.Context().RemoteAddr().String()
	}
	return ip
}

func bodyField(c *fiber.Ctx, field string) string {
	var payload map[string]interface{}
	if err := json.Unmarshal(c.Body(), &payload); err != nil {
		return "missing"
	}
	value, _ := payload[field].(string)
	value = strings.ToLower(strings.TrimSpace(value))
	if value == "" {
		return "missing"
	}
	return value
}

func rateLimitRequest(c *fiber.Ctx, limiter *RateLimiter, key string) error {
	allowed, remaining, retryAfter := limiter.AllowWithDetails(key)
	c.Set("RateLimit-Limit", formatInt(limiter.rate))
	c.Set("RateLimit-Remaining", formatInt(remaining))
	c.Set("RateLimit-Reset", formatInt(int(math.Ceil(retryAfter.Seconds()))))
	if !allowed {
		seconds := int(math.Ceil(retryAfter.Seconds()))
		if seconds < 1 {
			seconds = 1
		}
		c.Set("Retry-After", formatInt(seconds))
		return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
			"success":           false,
			"error":             "rate_limit_exceeded",
			"message":           "Too many requests. Please try again later.",
			"retryAfterSeconds": seconds,
		})
	}
	return c.Next()
}

func formatInt(value int) string {
	return strconv.Itoa(value)
}
