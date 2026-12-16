package controllers

import (
	"log"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
)

type ContactFormRequest struct {
	Name    string `json:"name" validate:"required,max=100"`
	Email   string `json:"email" validate:"required,email,max=100"`
	Phone   string `json:"phone" validate:"max=20"`
	Subject string `json:"subject" validate:"max=200"`
	Message string `json:"message" validate:"required,max=10000"`
}

func SubmitContactForm(c *fiber.Ctx) error {
	var req ContactFormRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body", "success": false})
	}

	if req.Name == "" || req.Email == "" || req.Message == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Please provide name, email, and message",
		})
	}

	if err := validate.Struct(req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Please check the name, email and message fields",
		})
	}

	// Inquiries are saved before anything is emailed: the ContactMessage table was
	// migrated but never written, so an inquiry vanished whenever SMTP failed and
	// admins had no record of it at all.
	inquiry := models.ContactMessage{
		Name:    req.Name,
		Email:   req.Email,
		Phone:   req.Phone,
		Subject: req.Subject,
		Message: req.Message,
	}
	if err := database.DB.Create(&inquiry).Error; err != nil {
		log.Printf("[CONTACT] failed to store inquiry from %s: %v", req.Email, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "We could not record your message. Please try again.",
		})
	}

	// Sent synchronously so the caller learns whether it actually went out.
	if err := utils.SendContactFormEmails(req.Name, req.Email, req.Phone, req.Subject, req.Message); err != nil {
		log.Printf("[CONTACT] failed to send contact form email from %s: %v", req.Email, err)
		// The inquiry is stored, so the guest is not turned away over an SMTP failure.
		return c.JSON(fiber.Map{
			"success":   true,
			"message":   "Your message has been received. Email notification could not be sent.",
			"emailSent": false,
		})
	}

	return c.JSON(fiber.Map{
		"success":   true,
		"message":   "Your message has been sent successfully!",
		"emailSent": true,
	})
}
