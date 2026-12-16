package controllers

import (
	"fmt"
	"time"

	"luxorholidayhomes/backend/models"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Availability helpers shared by booking creation, payment confirmation and lock
// creation. Every caller must run them inside a transaction that has already
// taken the villa advisory lock, otherwise two concurrent requests can both pass
// the check and double-book.

// Booking status values. CancelBooking, the admin panel and the availability
// filter all use these; adding a status without updating one of them is how a
// villa silently becomes bookable while it is occupied.
const (
	statusPending   = "pending"
	statusConfirmed = "confirmed"
	statusCancelled = "cancelled"
	statusCompleted = "completed"
)

// availableStatusesSQL holds a booking's dates unless it is cancelled.
//
// This is deliberately an exclusion list, not `status IN ('confirmed','pending')`.
// The old inclusion filter ignored any other value, so an admin marking a live
// future booking "completed" made the villa look free and it was sold twice.
const availableStatusesSQL = "villa_id = ? AND status <> ? AND check_in < ? AND check_out > ? AND (status <> ? OR payment_status <> 'pending' OR expires_at IS NULL OR expires_at > NOW())"

// lockVilla serialises availability work for a single villa for the duration of
// the transaction. An advisory lock is used rather than SELECT ... FOR UPDATE on
// the villa row so that admin villa edits are never blocked by a booking in
// flight, and it releases by itself at commit or rollback.
func lockVilla(tx *gorm.DB, villaID uuid.UUID) error {
	return tx.Exec("SELECT pg_advisory_xact_lock(hashtext(?))", villaID.String()).Error
}

// assertVillaAvailable returns a 409 fiber error when the dates are already held
// by another booking or blocked by an admin. excludeBookingID omits a booking's
// own row, so re-verifying an existing booking does not conflict with itself.
func assertVillaAvailable(tx *gorm.DB, villaID uuid.UUID, checkIn, checkOut time.Time, excludeBookingID *uuid.UUID) error {
	var overlapping []models.Booking
	query := tx.Where(availableStatusesSQL, villaID, statusCancelled, checkOut, checkIn, statusPending)
	if excludeBookingID != nil {
		query = query.Where("id <> ?", *excludeBookingID)
	}
	if err := query.Find(&overlapping).Error; err != nil {
		return err
	}
	if len(overlapping) > 0 {
		return fiber.NewError(fiber.StatusConflict, "Selected dates are already booked.")
	}

	var blocked []models.BlockedDate
	if err := tx.Where("villa_id = ? AND start_date < ? AND end_date > ?", villaID, checkOut, checkIn).
		Find(&blocked).Error; err != nil {
		return err
	}
	if len(blocked) > 0 {
		return fiber.NewError(fiber.StatusConflict, "Selected dates are blocked by administrator.")
	}

	return nil
}

// heldLockByOtherUser reports whether an unexpired lock covers these dates for a
// different email. Locks belonging to the caller are returned for removal.
func heldLocks(tx *gorm.DB, villaID uuid.UUID, checkIn, checkOut time.Time, email string) (foreign []models.BookingLock, mine []models.BookingLock, err error) {
	var locks []models.BookingLock
	if err := tx.Where("villa_id = ? AND expires_at > ? AND check_in < ? AND check_out > ?",
		villaID, time.Now(), checkOut, checkIn).Find(&locks).Error; err != nil {
		return nil, nil, err
	}

	for _, l := range locks {
		if l.UserEmail != "" && l.UserEmail != email {
			foreign = append(foreign, l)
		} else {
			mine = append(mine, l)
		}
	}
	return foreign, mine, nil
}

// parseDate reads a YYYY-MM-DD date-only string. It is parsed as UTC midnight so
// the value stored matches what the availability comparison expects.
func parseDate(value, field string) (time.Time, error) {
	t, err := time.Parse("2006-01-02", value)
	if err != nil {
		return time.Time{}, fiber.NewError(fiber.StatusBadRequest, "Invalid "+field+" date, expected YYYY-MM-DD")
	}
	return t, nil
}

// isPastCheckIn reports whether a date-only check-in is before today (IST).
// Public booking paths reject past check-ins instead of silently accepting
// them (admin manual bookings may legitimately record a past stay).
func isPastCheckIn(checkIn time.Time) bool {
	now := time.Now().In(istLocation)
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	return checkIn.Before(today)
}

// amountInPaise converts rupees to the integer paise Razorpay requires. Truncating
// with int() loses a paisa on binary float error (2.67*100 == 266.99999...).
func amountInPaise(rupees float64) int {
	return int(roundMoney(rupees * 100))
}

func orDefault(value, fallback string) string {
	if value == "" {
		return fallback
	}
	return value
}

var istLocation = func() *time.Location {
	if loc, err := time.LoadLocation("Asia/Kolkata"); err == nil {
		return loc
	}
	return time.UTC
}()

// checkInMoment anchors a stay to its actual check-in instant. CheckIn is a
// date-only column, so comparing it directly to time.Now() measures to midnight,
// which shifts every refund band by the hours between midnight and the 14:00
// check-in guests are told to arrive at.
func checkInMoment(checkIn time.Time, checkInTime string) time.Time {
	hour, minute := 14, 0
	if _, err := fmt.Sscanf(checkInTime, "%d:%d", &hour, &minute); err != nil {
		hour, minute = 14, 0
	}
	if hour < 0 || hour > 23 || minute < 0 || minute > 59 {
		hour, minute = 14, 0
	}

	local := checkIn.In(istLocation)
	return time.Date(local.Year(), local.Month(), local.Day(), hour, minute, 0, 0, istLocation)
}
