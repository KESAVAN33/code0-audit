package controllers

import (
	"errors"
	"fmt"
	"log"
	"math"
	"strings"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type CancelRequestInput struct {
	BookingID string `json:"bookingId"`
	Reason    string `json:"reason"`
}

func SubmitCancelRequest(c *fiber.Ctx) error {
	var req CancelRequestInput
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	if req.BookingID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Booking ID is required"})
	}

	bookingID, err := uuid.Parse(req.BookingID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid booking ID format"})
	}

	// Find the booking
	var booking models.Booking
	if err := database.DB.First(&booking, "id = ?", bookingID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Booking not found"})
	}

	// Auth check first, before exposing whether the booking is already
	// cancelled or has a pending request (avoids an ownership oracle).
	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": "Unauthorized"})
	}
	claimsUserID, _ := uuid.Parse(userIdStr)

	roleStr, _ := c.Locals("role").(string)
	isAdmin := roleStr == "admin"
	isOwner := booking.UserID == claimsUserID

	if !isOwner && !isAdmin {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "You are not authorized to cancel this booking"})
	}

	if booking.Status == "cancelled" {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"success": false, "error": "Booking is already cancelled"})
	}

	// Check if already has pending cancel request
	var existingRequest models.CancelRequest
	err = database.DB.Where("booking_id = ? AND status = ?", bookingID, "pending").First(&existingRequest).Error
	if err == nil {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"success": false, "error": "A cancellation request for this booking is already pending"})
	}

	// Guest-request refund policy: 75% more than 30 days out, 50% at 15-30 days,
	// nothing inside 15 days. Measured against the 14:00 check-in moment, because
	// CheckIn is a date-only column.
	var refundPercentage float64 = 0
	daysUntilCheckIn := int(math.Ceil(time.Until(checkInMoment(booking.CheckIn, booking.CheckInTime)).Hours() / 24))

	if daysUntilCheckIn > 30 {
		refundPercentage = 75
	} else if daysUntilCheckIn > 15 {
		refundPercentage = 50
	}

	refundAmount := roundMoney((booking.TotalAmount * refundPercentage) / 100)

	cancelRequest := models.CancelRequest{
		BookingID:        bookingID,
		UserID:           booking.UserID,
		UserEmail:        booking.Email,
		Reason:           req.Reason,
		VillaName:        booking.VillaName,
		CheckIn:          booking.CheckIn,
		CheckOut:         booking.CheckOut,
		Status:           "pending",
		RefundAmount:     refundAmount,
		RefundPercentage: refundPercentage,
	}

	if err := database.DB.Create(&cancelRequest).Error; err != nil {
		// Race backstop: ux_cancel_pending_per_booking (migration 017) rejects a
		// second pending request for the same booking even when both passed the
		// check above concurrently.
		if strings.Contains(err.Error(), "duplicate key") || strings.Contains(err.Error(), "23505") {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"success": false, "error": "A cancellation request for this booking is already pending"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to submit cancellation request"})
	}

	// Notify the team inline: a detached goroutine is frozen before it can send on
	// serverless. A failed notification must not lose the submitted request.
	if err := utils.SendCancelRequestAdminNotification(booking, cancelRequest); err != nil {
		log.Printf("[CANCEL_REQUEST] admin notification failed for request %s: %v", cancelRequest.ID, err)
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"message": "Cancellation request submitted successfully. Please wait for admin approval.",
		"cancelRequest": fiber.Map{
			"id":               cancelRequest.ID.String(),
			"status":           cancelRequest.Status,
			"refundAmount":     cancelRequest.RefundAmount,
			"refundPercentage": cancelRequest.RefundPercentage,
		},
	})
}

func GetUserCancelRequests(c *fiber.Ctx) error {
	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": "Unauthorized"})
	}
	claimsUserID, _ := uuid.Parse(userIdStr)

	var list []models.CancelRequest
	err := database.DB.Where("user_id = ?", claimsUserID).Order("created_at desc").Find(&list).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch cancellation requests"})
	}

	return c.JSON(fiber.Map{
		"success":  true,
		"count":    len(list),
		"requests": list,
	})
}

// --- ADMIN CANCEL REQUESTS CONTROLLERS ---

func AdminGetAllCancelRequests(c *fiber.Ctx) error {
	status := c.Query("status")
	db := database.DB

	if status != "" {
		db = db.Where("status = ?", status)
	}

	limit, offset, page := pagination(c)
	var total int64
	if err := db.Model(&models.CancelRequest{}).Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to count cancellation requests"})
	}
	var list []models.CancelRequest
	err := db.Order("created_at desc").Limit(limit).Offset(offset).Find(&list).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch cancellation requests"})
	}

	return c.JSON(fiber.Map{
		"success":    true,
		"count":      len(list),
		"requests":   list,
		"pagination": pageMeta(total, page, limit),
	})
}

func AdminGetCancelRequestByID(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid cancellation request ID"})
	}

	var request models.CancelRequest
	if err := database.DB.First(&request, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Cancellation request not found"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"request": request,
	})
}

func AdminProcessCancelRequest(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid cancellation request ID"})
	}

	type ProcessInput struct {
		Status        string `json:"status"` // approved, rejected
		AdminResponse string `json:"adminResponse"`
	}

	var input ProcessInput
	if err := c.BodyParser(&input); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	if input.Status != "approved" && input.Status != "rejected" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Status must be approved or rejected"})
	}

	var cancelRequest models.CancelRequest
	var booking models.Booking
	refundNeeded := false

	err = database.DB.Transaction(func(tx *gorm.DB) error {
		// Lock the request row. Two admins clicking Approve together previously
		// both passed the pending check and both issued a refund for the same
		// booking.
		var lockedRequest models.CancelRequest
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&lockedRequest, "id = ?", id).Error; err != nil {
			return fiber.NewError(fiber.StatusNotFound, "Cancellation request not found")
		}
		if lockedRequest.Status != "pending" {
			return fiber.NewError(fiber.StatusConflict, fmt.Sprintf("This request has already been %s", lockedRequest.Status))
		}

		var lockedBooking models.Booking
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&lockedBooking, "id = ?", lockedRequest.BookingID).Error; err != nil {
			return fiber.NewError(fiber.StatusNotFound, "Associated booking not found")
		}

		now := time.Now()
		lockedRequest.Status = input.Status
		lockedRequest.AdminResponse = input.AdminResponse
		lockedRequest.AdminActionDate = &now
		if err := tx.Save(&lockedRequest).Error; err != nil {
			return err
		}

		if input.Status == "approved" {
			paymentStatus := lockedBooking.PaymentStatus
			switch {
			case lockedBooking.PaymentStatus == "paid" && lockedRequest.RefundAmount > 0:
				// The refund has not been issued yet; it runs after this commit.
				// Marking "refunded" here told guests their money was back when it
				// had not moved, and set it even for unpaid bookings.
				paymentStatus = "refund_processing"
			case lockedBooking.PaymentStatus == "pending":
				paymentStatus = "failed"
			}

			updates := map[string]interface{}{
				"status":            statusCancelled,
				"cancel_reason":     lockedRequest.Reason,
				"cancelled_at":      now,
				"refund_percentage": lockedRequest.RefundPercentage,
				"refund_amount":     lockedRequest.RefundAmount,
				"payment_status":    paymentStatus,
			}
			if err := tx.Model(&models.Booking{}).Where("id = ?", lockedBooking.ID).Updates(updates).Error; err != nil {
				return err
			}

			lockedBooking.Status = statusCancelled
			lockedBooking.PaymentStatus = paymentStatus
			refundNeeded = paymentStatus == "refund_processing"
		}

		cancelRequest = lockedRequest
		booking = lockedBooking
		return nil
	})
	if err != nil {
		var fiberErr *fiber.Error
		if errors.As(err, &fiberErr) {
			return c.Status(fiberErr.Code).JSON(fiber.Map{"success": false, "error": fiberErr.Message})
		}
		log.Printf("[CANCEL_REQUEST] failed to process request %s: %v", id, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to process cancellation request"})
	}

	// The refund is issued only after the cancellation is durably committed, and
	// synchronously: firing it inside a goroutine before the commit both raced the
	// transaction and never completed on serverless.
	refundStatus := ""
	if refundNeeded {
		status, err := issueRazorpayRefund(booking, cancelRequest.RefundAmount)
		if err != nil {
			log.Printf("[REFUND] refund failed for booking %s: %v", booking.ID, err)
		}
		refundStatus = status
	}

	// Tell the guest the outcome, inline so it actually leaves on serverless. A
	// failed notification must not undo the decision already recorded.
	if err := utils.SendCancellationDecisionEmail(cancelRequest, booking, input.Status == "approved"); err != nil {
		log.Printf("[CANCEL_REQUEST] decision email failed for request %s: %v", cancelRequest.ID, err)
	}

	utils.RecordAudit(c, "cancel_request.process", "cancel_request", cancelRequest.ID.String(), fiber.Map{"status": input.Status, "bookingId": booking.ID.String(), "refundAmount": cancelRequest.RefundAmount, "refundStatus": refundStatus})
	return c.JSON(fiber.Map{
		"success": true,
		"message": fmt.Sprintf("Cancellation request %s", input.Status),
		"cancelRequest": fiber.Map{
			"id":              cancelRequest.ID.String(),
			"status":          cancelRequest.Status,
			"adminResponse":   cancelRequest.AdminResponse,
			"adminActionDate": cancelRequest.AdminActionDate,
		},
		"bookingId":    booking.ID.String(),
		"refundStatus": refundStatus,
	})
}

// issueRazorpayRefund moves the money and records the attempt, then marks the
// booking refunded only once Razorpay has accepted it. Previously the API
// response was discarded, no refund id was stored anywhere, and the booking said
// "refunded" whether the call happened or not.
func issueRazorpayRefund(booking models.Booking, amount float64) (string, error) {
	client, err := razorpayClient()
	if err != nil {
		return "failed", err
	}
	if booking.RazorpayPaymentID == "" {
		return "failed", fmt.Errorf("booking %s has no Razorpay payment to refund", booking.ID)
	}

	refund := models.Refund{
		BookingID:         booking.ID,
		RazorpayPaymentID: booking.RazorpayPaymentID,
		Amount:            roundMoney(amount),
		Status:            "pending",
	}
	if err := database.DB.Create(&refund).Error; err != nil {
		return "failed", err
	}

	response, err := client.Payment.Refund(booking.RazorpayPaymentID, amountInPaise(amount), nil, nil)
	if err != nil {
		database.DB.Model(&refund).Update("status", "failed")
		return "failed", err
	}

	updates := map[string]interface{}{"status": "processed"}
	if refundID, ok := response["id"].(string); ok && refundID != "" {
		updates["razorpay_refund_id"] = refundID
	}
	if err := database.DB.Model(&refund).Updates(updates).Error; err != nil {
		return "processed", err
	}

	if err := database.DB.Model(&models.Booking{}).Where("id = ?", booking.ID).
		Update("payment_status", "refunded").Error; err != nil {
		return "processed", err
	}

	return "processed", nil
}
