package controllers

import (
	"bytes"
	"encoding/csv"
	"fmt"
	"log"
	"strconv"
	"strings"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

type SubscribeRequest struct {
	Email string `json:"email" validate:"required,email,max=254"`
	OTP   string `json:"otp"`
}

func Subscribe(c *fiber.Ctx) error {
	var req SubscribeRequest
	if err := c.BodyParser(&req); err != nil || req.Email == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Email is required"})
	}

	if err := validate.Struct(req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Email is not valid"})
	}

	// Canonicalise before storing so "Bob@X.com" and "bob@x.com" cannot both
	// subscribe and bypass the unique index.
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))

	var existing models.Newsletter
	err := database.DB.Where("email = ?", req.Email).First(&existing).Error
	if err == nil {
		// Already exists
		if existing.Subscribed {
			return c.JSON(fiber.Map{
				"success":           true,
				"message":           "You are already subscribed to our newsletter",
				"alreadySubscribed": true,
			})
		}
		// Reactivate
		existing.Subscribed = true
		existing.SubscribedAt = time.Now()
		if err := database.DB.Save(&existing).Error; err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to resubscribe"})
		}
		return c.JSON(fiber.Map{
			"success": true,
			"message": "You have been resubscribed to our newsletter",
		})
	}

	newSub := models.Newsletter{
		Email:        req.Email,
		Subscribed:   true,
		SubscribedAt: time.Now(),
	}

	if err := database.DB.Create(&newSub).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to subscribe"})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"message": "Thank you for subscribing to our newsletter!",
	})
}

// Unsubscribe proves mailbox control before removing a subscriber. Previously a
// bare email was enough, so anyone could unsubscribe anyone.
func Unsubscribe(c *fiber.Ctx) error {
	var req SubscribeRequest
	if err := c.BodyParser(&req); err != nil || req.Email == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Email is required"})
	}

	if err := validate.Struct(req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Email is not valid"})
	}

	req.Email = strings.ToLower(strings.TrimSpace(req.Email))

	var existing models.Newsletter
	err := database.DB.Where("email = ?", req.Email).First(&existing).Error
	if err != nil {
		// Anti-enumeration: do not reveal whether this address is subscribed. We
		// still "send" nothing but report a generic confirmation request, matching
		// the pattern used by ForgotPassword.
		return c.JSON(fiber.Map{
			"success":  true,
			"codeSent": true,
			"message":  "If that email is subscribed, a confirmation code is on its way.",
		})
	}

	// Second step: a code previously sent to that address confirms the request.
	if req.OTP != "" {
		consumed, err := consumeOTP(req.Email, otpPurposeNewsletterUnsubscribe, req.OTP)
		if err != nil {
			log.Printf("[NEWSLETTER] unsubscribe code lookup failed for %s: %v", req.Email, err)
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to verify code"})
		}
		if !consumed {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid or expired confirmation code"})
		}

		existing.Subscribed = false
		existing.UpdatedAt = time.Now()
		if err := database.DB.Save(&existing).Error; err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to unsubscribe"})
		}

		return c.JSON(fiber.Map{
			"success": true,
			"message": "You have been unsubscribed from our newsletter",
		})
	}

	// First step: issue the confirmation code.
	code, err := issueOTP(req.Email, otpPurposeNewsletterUnsubscribe, 15*time.Minute)
	if err != nil {
		log.Printf("[NEWSLETTER] failed to issue unsubscribe code for %s: %v", req.Email, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to send confirmation code"})
	}

	if err := utils.SendOTPEmail(req.Email, code, false); err != nil {
		log.Printf("[NEWSLETTER] confirmation code email failed for %s: %v", req.Email, err)
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{"error": "Could not send the confirmation code. Please try again."})
	}

	return c.JSON(fiber.Map{
		"success":  true,
		"codeSent": true,
		"message":  "We sent a confirmation code to your email. Enter it to complete the unsubscribe.",
	})
}

// --- ADMIN NEWSLETTER CONTROLLERS ---

func AdminGetAllSubscribers(c *fiber.Ctx) error {
	limit, offset, page := pagination(c)
	query := database.DB.Model(&models.Newsletter{})
	if q := strings.TrimSpace(c.Query("search")); q != "" {
		like := "%" + escapeLikePattern(q) + "%"
		query = query.Where("email ILIKE ?", like)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to count subscribers"})
	}
	var subscribers []models.Newsletter
	if err := query.Order("subscribed_at desc").Limit(limit).Offset(offset).Find(&subscribers).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch subscribers"})
	}
	return c.JSON(fiber.Map{"success": true, "subscribers": subscribers, "pagination": pageMeta(total, page, limit)})
}

func AdminCreateSubscriber(c *fiber.Ctx) error {
	var req SubscribeRequest
	if err := c.BodyParser(&req); err != nil || req.Email == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Email is required"})
	}
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))
	if !validEmailAddress(req.Email) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid email address"})
	}

	var existing models.Newsletter
	err := database.DB.Where("email = ?", req.Email).First(&existing).Error
	if err == nil {
		existing.Subscribed = true
		existing.SubscribedAt = time.Now()
		database.DB.Save(&existing)
		return c.JSON(fiber.Map{
			"success":    true,
			"message":    "Subscriber added successfully",
			"subscriber": existing,
		})
	}

	newSub := models.Newsletter{
		Email:        req.Email,
		Subscribed:   true,
		SubscribedAt: time.Now(),
	}

	if err := database.DB.Create(&newSub).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to add subscriber"})
	}

	utils.RecordAudit(c, "newsletter.create", "newsletter", newSub.ID.String(), fiber.Map{"subscribed": newSub.Subscribed})
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success":    true,
		"message":    "Subscriber added successfully",
		"subscriber": newSub,
	})
}

func AdminUpdateSubscriber(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid subscriber ID"})
	}

	type UpdateRequest struct {
		Subscribed bool `json:"subscribed"`
	}

	var req UpdateRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	var subscriber models.Newsletter
	if err := database.DB.First(&subscriber, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Subscriber not found"})
	}

	subscriber.Subscribed = req.Subscribed
	subscriber.UpdatedAt = time.Now()
	if err := database.DB.Save(&subscriber).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to update subscriber"})
	}
	utils.RecordAudit(c, "newsletter.update", "newsletter", subscriber.ID.String(), fiber.Map{"email": subscriber.Email, "subscribed": subscriber.Subscribed})

	return c.JSON(fiber.Map{
		"success":    true,
		"message":    "Subscriber status updated successfully",
		"subscriber": subscriber,
	})
}

func AdminDeleteSubscriber(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid subscriber ID"})
	}

	res := database.DB.Delete(&models.Newsletter{}, "id = ?", id)
	if res.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to delete subscriber"})
	}
	if res.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Subscriber not found"})
	}
	utils.RecordAudit(c, "newsletter.delete", "newsletter", idStr, nil)

	return c.JSON(fiber.Map{"success": true, "message": "Subscriber deleted successfully"})
}

func AdminExportSubscribersCSV(c *fiber.Ctx) error {
	var subscribers []models.Newsletter
	err := database.DB.Where("subscribed = ?", true).Order("subscribed_at desc").Find(&subscribers).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch subscribers for export"})
	}

	utils.RecordAudit(c, "newsletter.export", "newsletter", "-", fiber.Map{"exportedSubscribers": len(subscribers)})
	b := &bytes.Buffer{}
	w := csv.NewWriter(b)

	// Write CSV Header
	if err := w.Write([]string{"EMAIL", "SUBSCRIBED DATE"}); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to generate CSV header"})
	}

	// Write CSV Rows
	for _, subscriber := range subscribers {
		row := []string{
			subscriber.Email,
			subscriber.SubscribedAt.Format("2006-01-02 15:04:05"),
		}
		if err := w.Write(row); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to write CSV row"})
		}
	}
	w.Flush()

	c.Set("Content-Type", "text/csv")
	c.Set("Content-Disposition", "attachment; filename=newsletter_subscribers.csv")

	return c.Send(b.Bytes())
}

func AdminSendNewsletter(c *fiber.Ctx) error {
	type NewsletterInput struct {
		Subject string `json:"subject"`
		HTML    string `json:"html"`
	}

	var req NewsletterInput
	if err := c.BodyParser(&req); err != nil || req.Subject == "" || req.HTML == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Subject and html are required"})
	}

	// Delivered in a bounded batch rather than a background loop over every
	// subscriber: on serverless a detached goroutine is frozen once the response is
	// written, so the old "broadcast initiated" reply usually meant nothing was
	// ever sent. One SMTP conversation per batch also keeps the run inside the
	// function timeout.
	const maxBatch = 50

	offset := 0
	if o := c.Query("offset"); o != "" {
		parsed, err := strconv.Atoi(o)
		if err != nil || parsed < 0 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid offset"})
		}
		offset = parsed
	}
	batch := maxBatch
	if b := c.Query("batch"); b != "" {
		parsed, err := strconv.Atoi(b)
		if err != nil || parsed < 1 || parsed > maxBatch {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "batch must be between 1 and 50"})
		}
		batch = parsed
	}

	var subscribers []models.Newsletter
	if err := database.DB.Where("subscribed = ?", true).
		Order("email asc").Limit(batch).Offset(offset).
		Find(&subscribers).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch subscribers"})
	}

	if len(subscribers) == 0 && offset == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "No active subscribers found"})
	}

	emails := make([]string, 0, len(subscribers))
	for _, sub := range subscribers {
		if sub.Email != "" {
			emails = append(emails, sub.Email)
		}
	}

	if err := utils.SendNewsletterBatch(emails, req.Subject, req.HTML); err != nil {
		log.Printf("[NEWSLETTER] batch send failed at offset %d for %d recipients: %v", offset, len(emails), err)
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{
			"success": false,
			"error":   "The newsletter could not be sent. Retry the same offset.",
			"offset":  offset,
		})
	}

	utils.RecordAudit(c, "newsletter.send", "newsletter", "-", fiber.Map{"recipients": len(emails), "offset": offset, "batch": batch})
	next := offset + len(subscribers)
	return c.JSON(fiber.Map{
		"success":    true,
		"message":    fmt.Sprintf("Sent to %d subscribers", len(emails)),
		"recipients": len(emails),
		"offset":     offset,
		"nextOffset": next,
		"remaining":  len(subscribers) == batch,
	})
}
