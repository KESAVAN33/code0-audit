package models

import (
	"time"

	"github.com/google/uuid"
)

type CancelRequest struct {
	ID               uuid.UUID  `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	BookingID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"bookingId"`
	UserID           uuid.UUID  `gorm:"type:uuid" json:"userId"`
	UserEmail        string     `gorm:"type:varchar(255);not null" json:"userEmail"`
	Reason           string     `gorm:"type:text;default:'User initiated cancellation'" json:"reason"`
	VillaName        string     `gorm:"type:varchar(255)" json:"villaName"`
	CheckIn          time.Time  `json:"checkIn"`
	CheckOut         time.Time  `json:"checkOut"`
	Status           string     `gorm:"type:varchar(50);default:'pending';index" json:"status"` // pending, approved, rejected
	AdminResponse    string     `gorm:"type:text" json:"adminResponse"`
	AdminActionDate  *time.Time `json:"adminActionDate"`
	RefundAmount     float64    `gorm:"type:decimal(10,2);default:0.0" json:"refundAmount"`
	RefundPercentage float64    `gorm:"type:decimal(5,2);default:0.0" json:"refundPercentage"`
	CreatedAt        time.Time  `json:"createdAt"`
	UpdatedAt        time.Time  `json:"updatedAt"`
}
