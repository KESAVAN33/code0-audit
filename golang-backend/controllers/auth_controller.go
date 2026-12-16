package controllers

import (
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"github.com/go-playground/validator/v10"
	"github.com/gofiber/fiber/v2"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"
)

var validate = validator.New()

type SendOTPRequest struct {
	Email string `json:"email" validate:"required,email,max=254"`
}

type VerifyOTPRequest struct {
	Email string `json:"email" validate:"required,email,max=254"`
	OTP   string `json:"otp" validate:"required,len=6"`
}

type LoginRequest struct {
	Email    string `json:"email" validate:"required,email,max=254"`
	Password string `json:"password" validate:"required"`
}

type ForgotPasswordRequest struct {
	Email string `json:"email" validate:"required,email,max=254"`
}

type UpdateProfileRequest struct {
	Name           string `json:"name"`
	Email          string `json:"email"`
	PhoneNumber    string `json:"phoneNumber"`
	Address        string `json:"address"`
	City           string `json:"city"`
	State          string `json:"state"`
	Country        string `json:"country"`
	ZipCode        string `json:"zipCode"`
	ProfilePicture string `json:"profilePicture"`
}

// SendOTP generates and sends a login OTP to the user's email
func SendOTP(c *fiber.Ctx) error {
	var req SendOTPRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if err := validate.Struct(req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid email address"})
	}
	req.Email = normalizeEmail(req.Email)

	otpCode, err := issueOTP(req.Email, otpPurposeLogin, 10*time.Minute)
	if err != nil {
		log.Printf("[AUTH] failed to issue login code for %s: %v", req.Email, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to generate verification code"})
	}

	// Sent inline: on serverless the invocation is frozen the moment the response
	// is written, so a detached goroutine means the code is never delivered while
	// this endpoint still reports success.
	if err := utils.SendOTPEmail(req.Email, otpCode, false); err != nil {
		log.Printf("[AUTH] login code email failed for %s: %v", req.Email, err)
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{"success": false, "error": "Could not send the verification code. Please try again."})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Verification code sent to your email",
		"email":   req.Email,
	})
}

// VerifyOTP checks the OTP and logs the user in (creating their account if it doesn't exist)
func VerifyOTP(c *fiber.Ctx) error {
	var req VerifyOTPRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if err := validate.Struct(req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid input data"})
	}

	// Verify and spend the code in one statement so a concurrent replay cannot
	// reuse it.
	req.Email = normalizeEmail(req.Email)
	consumed, err := consumeOTP(req.Email, otpPurposeLogin, req.OTP)
	if err != nil {
		log.Printf("[AUTH] code lookup failed for %s: %v", req.Email, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to verify code"})
	}
	if !consumed {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "Invalid or expired verification code"})
	}

	// Check if user exists
	var user models.User
	err = database.DB.Where("email = ?", req.Email).First(&user).Error
	if err != nil {
		// Create new user automatically (Sign Up on first login)
		name := req.Email
		role := "user"

		user = models.User{
			Name:       name,
			Email:      &req.Email,
			Role:       role,
			IsVerified: true,
			IsActive:   true,
		}

		if err := database.DB.Create(&user).Error; err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to create user account"})
		}
	}

	if !user.IsActive {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "This account is deactivated. Please contact support."})
	}

	// Update last login
	now := time.Now()
	user.LastLogin = &now
	database.DB.Save(&user)

	// Generate JWT token
	token, err := utils.GenerateToken(user.ID, user.Role)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to generate auth token"})
	}

	// Set HTTP-only Cookie with enhanced security
	c.Cookie(&fiber.Cookie{
		Name:     "luxor_auth_token",
		Value:    token,
		Expires:  time.Now().Add(7 * 24 * time.Hour),
		HTTPOnly: true,
		Secure:   os.Getenv("ENVIRONMENT") == "production",
		SameSite: "Lax",
	})

	return c.JSON(fiber.Map{
		"success": true,
		"token":   token,
		"user": fiber.Map{
			"id":      user.ID,
			"name":    user.Name,
			"email":   user.Email,
			"role":    user.Role,
			"isAdmin": user.Role == "admin",
		},
	})
}

// Login handles email/password login for users and admins
func Login(c *fiber.Ctx) error {
	var req LoginRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if req.Email == "" || req.Password == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Email and password are required"})
	}

	req.Email = normalizeEmail(req.Email)
	var user models.User
	err := database.DB.Where("email = ?", req.Email).First(&user).Error
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "Invalid email or password"})
	}

	// User found - verify password
	if user.PasswordHash == nil || *user.PasswordHash == "" || !utils.CheckPasswordHash(req.Password, *user.PasswordHash) {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "Invalid email or password"})
	}
	if adminOnly, _ := c.Locals("adminLogin").(bool); adminOnly && user.Role != "admin" {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "Admin access required"})
	}
	if !user.IsActive {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "This account is deactivated. Please contact support."})
	}

	// Update last login
	now := time.Now()
	user.LastLogin = &now
	database.DB.Save(&user)

	// Generate JWT token
	token, err := utils.GenerateToken(user.ID, user.Role)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to generate auth token"})
	}

	c.Cookie(&fiber.Cookie{
		Name:     "luxor_auth_token",
		Value:    token,
		Expires:  time.Now().Add(7 * 24 * time.Hour),
		HTTPOnly: true,
		Secure:   os.Getenv("ENVIRONMENT") == "production",
		SameSite: "Lax",
	})

	return c.JSON(fiber.Map{
		"success": true,
		"token":   token,
		"user": fiber.Map{
			"id":      user.ID,
			"name":    user.Name,
			"email":   user.Email,
			"role":    user.Role,
			"isAdmin": user.Role == "admin",
		},
	})
}

// AdminLogin authenticates only accounts explicitly assigned the admin role.
func AdminLogin(c *fiber.Ctx) error {
	c.Locals("adminLogin", true)
	return Login(c)
}

// ForgotPassword handles sending password reset instructions/OTP
func ForgotPassword(c *fiber.Ctx) error {
	var req ForgotPasswordRequest
	if err := c.BodyParser(&req); err != nil || req.Email == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Valid email is required"})
	}

	req.Email = normalizeEmail(req.Email)
	var user models.User
	if err := database.DB.Where("email = ?", req.Email).First(&user).Error; err != nil {
		// Return success to avoid email enumeration
		return c.JSON(fiber.Map{
			"success": true,
			"message": "If an account with that email exists, reset instructions have been sent.",
		})
	}

	otpCode, err := issueOTP(req.Email, otpPurposeResetPassword, 15*time.Minute)
	if err != nil {
		log.Printf("[AUTH] failed to issue reset code for %s: %v", req.Email, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to generate reset code"})
	}

	if err := utils.SendOTPEmail(req.Email, otpCode, true); err != nil {
		log.Printf("[AUTH] reset code email failed for %s: %v", req.Email, err)
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{"success": false, "error": "Could not send the reset code. Please try again."})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Password reset instructions sent to your email.",
	})
}

// ResetPasswordRequest represents the payload to reset password via OTP
type ResetPasswordRequest struct {
	Email       string `json:"email"`
	OTP         string `json:"otp"`
	NewPassword string `json:"newPassword"`
}

// ResetPassword verifies the reset_password OTP and updates the user's password
func ResetPassword(c *fiber.Ctx) error {
	var req ResetPasswordRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	if req.Email == "" || req.OTP == "" || req.NewPassword == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Email, OTP, and new password are required"})
	}

	req.Email = normalizeEmail(req.Email)
	if len(req.NewPassword) < 8 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Password must be at least 8 characters"})
	}

	// Spend the code before touching the password so two concurrent resets cannot
	// both proceed with the same code.
	consumed, err := consumeOTP(req.Email, otpPurposeResetPassword, req.OTP)
	if err != nil {
		log.Printf("[AUTH] reset code lookup failed for %s: %v", req.Email, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to verify reset code"})
	}
	if !consumed {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid or expired reset code"})
	}

	// Hash the new password
	hashedPassword, err := utils.HashPassword(req.NewPassword)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to hash password"})
	}

	// Update user's password
	result := database.DB.Model(&models.User{}).Where("email = ?", req.Email).Update("password_hash", hashedPassword)
	if result.Error != nil {
		log.Printf("[AUTH] password update failed for %s: %v", req.Email, result.Error)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to update password"})
	}
	if result.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "No account found for that email"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Password has been reset successfully. Please login with your new password.",
	})
}

// VerifyCompleteProfileEmail sends or validates email verification OTP for completing profile
func VerifyCompleteProfileEmail(c *fiber.Ctx) error {
	type VerifyEmailReq struct {
		Email string `json:"email"`
		OTP   string `json:"otp"`
	}
	var req VerifyEmailReq
	if err := c.BodyParser(&req); err != nil || req.Email == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Email is required"})
	}
	req.Email = normalizeEmail(req.Email)
	if !validEmailAddress(req.Email) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid email address"})
	}

	// Issue-only: the code is spent by UpdateCompleteProfileEmail, which applies it
	// in the same transaction as the profile change. Consuming it here would leave
	// nothing to verify when the profile is actually written.
	otpCode, err := issueOTP(req.Email, otpPurposeEmailVerification, 15*time.Minute)
	if err != nil {
		log.Printf("[AUTH] failed to issue email-verification code for %s: %v", req.Email, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to generate verification code"})
	}

	if err := utils.SendOTPEmail(req.Email, otpCode, false); err != nil {
		log.Printf("[AUTH] email-verification email failed for %s: %v", req.Email, err)
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{"success": false, "error": "Could not send the verification code. Please try again."})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Verification code sent to your email",
	})
}

// UpdateCompleteProfileEmail verifies the email-verification OTP and applies the
// profile fields in one step. The OTP must have been issued for the same address,
// so a user cannot claim an email they do not control.
func UpdateCompleteProfileEmail(c *fiber.Ctx) error {
	type UpdateProfileReq struct {
		Email       string `json:"email" validate:"required,email,max=254"`
		OTP         string `json:"otp"`
		Name        string `json:"name"`
		PhoneNumber string `json:"phoneNumber"`
	}
	var req UpdateProfileReq
	if err := c.BodyParser(&req); err != nil || req.Email == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Email is required"})
	}

	if err := validate.Struct(req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Email is not valid"})
	}

	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": "Unauthorized"})
	}

	req.Email = normalizeEmail(req.Email)
	var dupCount int64
	if err := database.DB.Model(&models.User{}).Where("email = ? AND id <> ?", req.Email, userIdStr).Count(&dupCount).Error; err == nil && dupCount > 0 {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"success": false, "error": "That email is already in use"})
	}

	if req.OTP == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Verification code is required"})
	}

	// Spend the code first: the address is only trusted once the mailbox proved it.
	consumed, err := consumeOTP(req.Email, otpPurposeEmailVerification, req.OTP)
	if err != nil {
		log.Printf("[AUTH] email-verification code lookup failed for %s: %v", req.Email, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to verify code"})
	}
	if !consumed {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid or expired verification code"})
	}

	updates := map[string]interface{}{"email": req.Email, "is_verified": true}
	if req.Name != "" {
		updates["name"] = req.Name
	}
	if req.PhoneNumber != "" {
		updates["phone_number"] = req.PhoneNumber
	}

	if err := database.DB.Model(&models.User{}).Where("id = ?", userIdStr).Updates(updates).Error; err != nil {
		log.Printf("[AUTH] failed to complete profile for user %s: %v", userIdStr, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to update profile. That email may already be in use."})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Profile updated successfully",
	})
}

// Logout clears the auth cookie
func Logout(c *fiber.Ctx) error {
	c.Cookie(&fiber.Cookie{
		Name:     "luxor_auth_token",
		Value:    "",
		Expires:  time.Now().Add(-time.Hour),
		HTTPOnly: true,
		Secure:   os.Getenv("ENVIRONMENT") == "production",
		SameSite: "Lax",
	})
	return c.JSON(fiber.Map{
		"success": true,
		"message": "Logged out successfully",
	})
}

// GetProfile returns the current user's profile
func GetProfile(c *fiber.Ctx) error {
	userID := c.Locals("userId")
	if userID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "Unauthorized"})
	}

	var user models.User
	if err := database.DB.Where("id = ?", userID).First(&user).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "User not found"})
	}

	hasData := user.Name != "" || (user.Address != nil && *user.Address != "")

	return c.JSON(fiber.Map{
		"success": true,
		"hasData": hasData,
		"user": fiber.Map{
			"id":             user.ID,
			"_id":            user.ID,
			"name":           user.Name,
			"email":          user.Email,
			"phone":          user.PhoneNumber,
			"phoneNumber":    user.PhoneNumber,
			"address":        user.Address,
			"profileImage":   user.ProfilePicture,
			"profilePicture": user.ProfilePicture,
			"role":           user.Role,
			"isAdmin":        user.Role == "admin",
			"isVerified":     user.IsVerified,
		},
	})
}

// UpdateProfile updates the current user's profile
func UpdateProfile(c *fiber.Ctx) error {
	userID := c.Locals("userId")
	if userID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "Unauthorized"})
	}

	var req UpdateProfileRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	var user models.User
	if err := database.DB.Where("id = ?", userID).First(&user).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "User not found"})
	}

	if req.Name != "" {
		user.Name = req.Name
	}
	if req.Email != "" && (user.Email == nil || !strings.EqualFold(*user.Email, req.Email)) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Email changes require OTP verification"})
	}
	if req.PhoneNumber != "" {
		user.PhoneNumber = &req.PhoneNumber
	}
	addrVal := req.Address
	if addrVal == "" && (req.City != "" || req.State != "" || req.Country != "") {
		addrVal = fmt.Sprintf("%s, %s, %s %s", req.City, req.State, req.Country, req.ZipCode)
	}
	if addrVal != "" {
		user.Address = &addrVal
	}
	if req.ProfilePicture != "" {
		user.ProfilePicture = &req.ProfilePicture
	}

	if err := database.DB.Save(&user).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to update profile"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"hasData": true,
		"message": "Profile updated successfully",
		"user": fiber.Map{
			"id":             user.ID,
			"_id":            user.ID,
			"name":           user.Name,
			"email":          user.Email,
			"phone":          user.PhoneNumber,
			"phoneNumber":    user.PhoneNumber,
			"address":        user.Address,
			"profileImage":   user.ProfilePicture,
			"profilePicture": user.ProfilePicture,
			"role":           user.Role,
			"isAdmin":        user.Role == "admin",
			"isVerified":     user.IsVerified,
		},
	})
}
