package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// User represents the unified user model in the database
type User struct {
	ID             uuid.UUID      `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	Name           string         `gorm:"type:varchar(255);not null" json:"name"`
	Email          *string        `gorm:"type:varchar(255);unique" json:"email"` // Nullable
	PasswordHash   *string        `gorm:"type:varchar(255)" json:"-"`            // Nullable, hidden in JSON
	PhoneNumber    *string        `gorm:"type:varchar(50);unique" json:"phoneNumber"`
	Address        *string        `gorm:"type:text" json:"address"` // Single address field
	Role           string         `gorm:"type:varchar(50);not null;default:'user'" json:"role"`
	IsVerified     bool           `gorm:"not null;default:false" json:"isVerified"`
	IsActive       bool           `gorm:"not null;default:true" json:"isActive"` // For email verification
	ProfilePicture *string        `gorm:"type:text" json:"profilePicture"`       // Store URL or path to image
	CreatedAt      time.Time      `gorm:"not null;default:now()" json:"createdAt"`
	UpdatedAt      time.Time      `gorm:"not null;default:now()" json:"updatedAt"`
	LastLogin      *time.Time     `json:"lastLogin"`
	DeletedAt      gorm.DeletedAt `gorm:"index" json:"-"` // For soft deletes
}
