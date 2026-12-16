package controllers

import (
	"log"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

const lockTTL = 5 * time.Minute

// sessionUserEmail resolves the authenticated user's email. Lock ownership is
// always derived from the session, never from a body field, because a body value
// let any caller claim another guest's held slot.
func sessionUserEmail(c *fiber.Ctx) (string, error) {
	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return "", fiber.NewError(fiber.StatusUnauthorized, "Unauthorized")
	}

	var user models.User
	if err := database.DB.Select("email").First(&user, "id = ?", userIdStr).Error; err != nil {
		return "", fiber.NewError(fiber.StatusInternalServerError, "Could not verify your account")
	}
	if user.Email == nil || *user.Email == "" {
		return "", fiber.NewError(fiber.StatusBadRequest, "Your account has no email address to hold a slot")
	}
	return *user.Email, nil
}

// CreateBookingLock reserves a slot for a few minutes while the guest checks out.
func CreateBookingLock(c *fiber.Ctx) error {
	type LockRequest struct {
		VillaID   string `json:"villaId"`
		VillaName string `json:"villaName"`
		CheckIn   string `json:"checkIn"`
		CheckOut  string `json:"checkOut"`
	}

	var req LockRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if req.VillaID == "" || req.CheckIn == "" || req.CheckOut == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "villaId, checkIn and checkOut are required"})
	}

	checkIn, err := parseDate(req.CheckIn, "check-in")
	if err != nil {
		return err
	}
	checkOut, err := parseDate(req.CheckOut, "check-out")
	if err != nil {
		return err
	}
	if !checkOut.After(checkIn) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Check-out date must be after check-in date"})
	}
	if isPastCheckIn(checkIn) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Check-in date cannot be in the past"})
	}

	villaID, err := ResolveVillaID(req.VillaID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid villa ID or villa not found"})
	}

	email, err := sessionUserEmail(c)
	if err != nil {
		if fiberErr, ok := err.(*fiber.Error); ok {
			return c.Status(fiberErr.Code).JSON(fiber.Map{"error": fiberErr.Message})
		}
		return err
	}

	var outcome models.BookingLock

	err = database.DB.Transaction(func(tx *gorm.DB) error {
		// Without this lock, two guests pressing "book" together both saw no
		// conflict and both created a lock for the same dates.
		if err := lockVilla(tx, villaID); err != nil {
			return err
		}

		// Opportunistic cleanup: there is no cron process on serverless, and
		// expired rows otherwise accumulate forever.
		if err := tx.Where("expires_at < ?", time.Now()).Delete(&models.BookingLock{}).Error; err != nil {
			return err
		}

		var overlapping []models.BookingLock
		if err := tx.Where("villa_id = ? AND expires_at > ? AND check_in < ? AND check_out > ?",
			villaID, time.Now(), checkOut, checkIn).
			Order("created_at asc").Find(&overlapping).Error; err != nil {
			return err
		}

		for _, existing := range overlapping {
			if existing.UserEmail == email {
				outcome = existing
				return nil
			}

			if existing.UserEmail == "" {
				// Claim the unowned lock only if it is still unowned when we write.
				claim := tx.Model(&models.BookingLock{}).
					Where("id = ? AND user_email = ''", existing.ID).
					Update("user_email", email)
				if claim.Error != nil {
					return claim.Error
				}
				if claim.RowsAffected == 1 {
					existing.UserEmail = email
					outcome = existing
					return nil
				}
			}

			return fiber.NewError(fiber.StatusConflict, "Slot already locked")
		}

		var booked int64
		if err := tx.Model(&models.Booking{}).Where(availableStatusesSQL,
			villaID, statusCancelled, checkOut, checkIn, statusPending).Count(&booked).Error; err != nil {
			return err
		}
		if booked > 0 {
			return fiber.NewError(fiber.StatusConflict, "Slot already booked")
		}

		lock := models.BookingLock{
			VillaID:   villaID,
			VillaName: req.VillaName,
			CheckIn:   checkIn,
			CheckOut:  checkOut,
			UserEmail: email,
			ExpiresAt: time.Now().Add(lockTTL),
		}
		if err := tx.Create(&lock).Error; err != nil {
			return err
		}
		outcome = lock
		return nil
	})
	if err != nil {
		if fiberErr, ok := err.(*fiber.Error); ok {
			return c.Status(fiberErr.Code).JSON(fiber.Map{"error": fiberErr.Message})
		}
		log.Printf("[LOCK] failed to create lock for villa %s: %v", villaID, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to create lock"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"lock":    publicLock(outcome),
	})
}

// publicLock strips the holder's email address. CheckBookingLock is a public
// endpoint, so returning the model would expose guest PII to anonymous callers.
func publicLock(lock models.BookingLock) fiber.Map {
	return fiber.Map{
		"id":        lock.ID,
		"villaId":   lock.VillaID,
		"villaName": lock.VillaName,
		"checkIn":   lock.CheckIn,
		"checkOut":  lock.CheckOut,
		"expiresAt": lock.ExpiresAt,
	}
}

// CheckBookingLock reports whether a slot is currently held. Public.
func CheckBookingLock(c *fiber.Ctx) error {
	villaID := c.Query("villaId")
	checkIn := c.Query("checkIn")
	checkOut := c.Query("checkOut")

	if villaID == "" || checkIn == "" || checkOut == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Missing required parameters"})
	}

	checkInDate, err := parseDate(checkIn, "check-in")
	if err != nil {
		return err
	}
	checkOutDate, err := parseDate(checkOut, "check-out")
	if err != nil {
		return err
	}
	if !checkOutDate.After(checkInDate) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Check-out date must be after check-in date"})
	}

	parsedVillaID, err := ResolveVillaID(villaID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid villa ID or villa not found"})
	}

	var lock models.BookingLock
	findErr := database.DB.Where("villa_id = ? AND expires_at > ? AND check_in < ? AND check_out > ?",
		parsedVillaID, time.Now(), checkOutDate, checkInDate).First(&lock).Error

	if findErr != nil {
		// gorm.ErrRecordNotFound genuinely means unlocked; any other failure must
		// not be reported as free, or a DB outage would advertise sold-out dates
		// as available.
		if findErr != gorm.ErrRecordNotFound {
			log.Printf("[LOCK] availability check failed for villa %s: %v", parsedVillaID, findErr)
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Could not check availability"})
		}
		return c.JSON(fiber.Map{"success": true, "locked": false})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"locked":  true,
		"lock":    publicLock(lock),
	})
}

// ReleaseBookingLock releases a booking lock, but only for its holder.
func ReleaseBookingLock(c *fiber.Ctx) error {
	parsedID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid lock ID"})
	}

	var lock models.BookingLock
	if err := database.DB.First(&lock, "id = ?", parsedID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Booking lock not found"})
	}

	roleStr, _ := c.Locals("role").(string)
	if roleStr != "admin" {
		email, err := sessionUserEmail(c)
		if err != nil {
			if fiberErr, ok := err.(*fiber.Error); ok {
				return c.Status(fiberErr.Code).JSON(fiber.Map{"error": fiberErr.Message})
			}
			return err
		}
		// A lock held by someone else is never released, and an unknown account is
		// a reason to deny rather than to skip the check.
		if lock.UserEmail != "" && lock.UserEmail != email {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "Forbidden: You do not own this booking lock"})
		}
	}

	result := database.DB.Where("id = ?", parsedID).Delete(&models.BookingLock{})
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to release lock"})
	}
	if result.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Booking lock not found"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Lock released successfully",
	})
}

// CleanupExpiredLocks removes expired locks. Called opportunistically from
// CreateBookingLock; nothing schedules it because the backend has no persistent
// process on serverless.
func CleanupExpiredLocks() {
	if err := database.DB.Where("expires_at < ?", time.Now()).Delete(&models.BookingLock{}).Error; err != nil {
		log.Printf("[LOCK] expired lock cleanup failed: %v", err)
	}
}
