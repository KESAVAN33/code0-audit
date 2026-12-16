package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// BookingLock represents a temporary lock on a booking slot
type BookingLock struct {
	// gen_random_uuid() is built in; uuid_generate_v4() requires the pgcrypto
	// extension, which is not enabled and made this the odd table out.
	ID        uuid.UUID `gorm:"type:uuid;primary_key;default:gen_random_uuid()" json:"id"`
	VillaID   uuid.UUID `gorm:"type:uuid;not null;index" json:"villaId"`
	VillaName string    `gorm:"not null" json:"villaName"`
	CheckIn   time.Time `gorm:"not null;index" json:"checkIn"`
	CheckOut  time.Time `gorm:"not null;index" json:"checkOut"`
	UserEmail string    `gorm:"index" json:"userEmail"`
	ExpiresAt time.Time `gorm:"not null;index" json:"expiresAt"`
	CreatedAt time.Time `json:"createdAt"`
}

// BeforeCreate hook
func (bl *BookingLock) BeforeCreate(tx *gorm.DB) error {
	if bl.ID == uuid.Nil {
		bl.ID = uuid.New()
	}
	return nil
}
