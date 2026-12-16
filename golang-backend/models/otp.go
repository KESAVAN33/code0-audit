package models

import (
	"time"

	"github.com/google/uuid"
)

// OTP represents a short-lived verification code. Only its hash is stored.
type OTP struct {
	ID    uuid.UUID `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	Email string    `gorm:"type:varchar(255);not null;index" json:"email"`
	// Nullable so AutoMigrate can add it to a populated table. Rows written before
	// this column existed hold plaintext codes that have long since expired, and
	// consumeOTP matches on code_hash, so they can never authenticate.
	CodeHash  string    `gorm:"type:varchar(64)" json:"-"`
	Purpose   string    `gorm:"type:varchar(50);not null;index" json:"purpose"` // registration, login, reset_password, email_verification, newsletter_unsubscribe
	CreatedAt time.Time `gorm:"not null;default:now()" json:"createdAt"`
	ExpiresAt time.Time `gorm:"not null;index" json:"expiresAt"`
}
