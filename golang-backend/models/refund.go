package models

import (
	"time"

	"github.com/google/uuid"
)

// Refund records a Razorpay refund so the money movement is auditable. Before
// this, refund responses were discarded and a booking could be marked refunded
// with nothing to point at.
type Refund struct {
	ID                uuid.UUID `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	BookingID         uuid.UUID `gorm:"type:uuid;not null;index" json:"bookingId"`
	RazorpayPaymentID string    `gorm:"type:varchar(255)" json:"razorpayPaymentId"`
	RazorpayRefundID  string    `gorm:"type:varchar(255)" json:"razorpayRefundId"`
	Amount            float64   `gorm:"type:decimal(10,2);not null" json:"amount"`
	Status            string    `gorm:"type:varchar(50);not null;default:'pending'" json:"status"` // pending, processed, failed
	CreatedAt         time.Time `json:"createdAt"`
	UpdatedAt         time.Time `json:"updatedAt"`
}
