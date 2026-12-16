package controllers

import (
	"crypto/subtle"
	"log"
	"os"
	"strings"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/google/uuid"
)

// OTP purposes. These strings are stored in the otps.purpose column.
const (
	otpPurposeLogin                 = "login"
	otpPurposeResetPassword         = "reset_password"
	otpPurposeEmailVerification     = "email_verification"
	otpPurposeNewsletterUnsubscribe = "newsletter_unsubscribe"
)

// issueOTP discards any outstanding code for this address and purpose, stores
// only the hash of the new code, and returns the plaintext for delivery.
// normalizeEmail canonicalizes addresses for OTP issue/consume and user
// lookups, so casing/whitespace variants cannot split one mailbox into two
// accounts or strand an issued code.
func normalizeEmail(s string) string {
	return strings.ToLower(strings.TrimSpace(s))
}

func issueOTP(email, purpose string, ttl time.Duration) (string, error) {
	email = normalizeEmail(email)
	if err := database.DB.Where("email = ? AND purpose = ?", email, purpose).Delete(&models.OTP{}).Error; err != nil {
		return "", err
	}

	code := utils.GenerateOTP()
	entry := models.OTP{
		ID:        uuid.New(),
		Email:     email,
		CodeHash:  utils.HashOTP(code),
		Purpose:   purpose,
		ExpiresAt: time.Now().Add(ttl),
	}
	if err := database.DB.Create(&entry).Error; err != nil {
		return "", err
	}
	return code, nil
}

// testOTPCode returns the temporary testing OTP from TEST_OTP_CODE when set.
// It exists only so the owner can test admin/user flows locally without a
// mailbox; removal = delete the env var (no code change needed). Every use
// is logged loudly. Never set this in production.
func testOTPCode() string {
	// Never honour the fixed test code in production, even if the env var is
	// accidentally left set on a deployment.
	if strings.EqualFold(strings.TrimSpace(os.Getenv("ENVIRONMENT")), "production") {
		return ""
	}
	return strings.TrimSpace(os.Getenv("TEST_OTP_CODE"))
}

// consumeOTP verifies and spends a code in a single statement, so two concurrent
// requests can both match but only one can delete the row.
func consumeOTP(email, purpose, code string) (bool, error) {
	email = normalizeEmail(email)
	if testCode := testOTPCode(); testCode != "" {
		submitted := utils.HashOTP(strings.TrimSpace(code))
		expected := utils.HashOTP(testCode)
		if subtle.ConstantTimeCompare([]byte(submitted), []byte(expected)) == 1 {
			log.Printf("[AUTH][TEST ONLY] TEST_OTP_CODE accepted for %s purpose=%s — unset TEST_OTP_CODE to disable", email, purpose)
			// Spend any outstanding real code so state stays clean.
			_ = database.DB.Where("email = ? AND purpose = ?", email, purpose).Delete(&models.OTP{}).Error
			return true, nil
		}
	}
	result := database.DB.Where(
		"email = ? AND purpose = ? AND code_hash = ? AND expires_at > ?",
		email, purpose, utils.HashOTP(code), time.Now(),
	).Delete(&models.OTP{})

	if result.Error != nil {
		return false, result.Error
	}
	return result.RowsAffected == 1, nil
}
