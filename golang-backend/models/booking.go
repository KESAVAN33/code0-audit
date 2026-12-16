package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/datatypes"
)

type Booking struct {
	ID                uuid.UUID      `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	UserID            uuid.UUID      `gorm:"type:uuid;index:idx_bookings_user_created,priority:1" json:"userId"`
	VillaID           uuid.UUID      `gorm:"type:uuid;index:idx_bookings_villa_dates,priority:1" json:"villaId"`
	VillaName         string         `gorm:"type:varchar(255);not null" json:"villaName"`
	Email             string         `gorm:"type:varchar(255);not null;index" json:"email"`
	GuestName         string         `gorm:"type:varchar(255);not null" json:"guestName"`
	Phone             string         `gorm:"type:varchar(20)" json:"phone"`
	CheckIn           time.Time      `gorm:"type:date;not null;index:idx_bookings_villa_dates,priority:2" json:"checkIn"`
	CheckOut          time.Time      `gorm:"type:date;not null;index:idx_bookings_villa_dates,priority:3" json:"checkOut"`
	CheckInTime       string         `gorm:"type:varchar(50);default:'14:00'" json:"checkInTime"`
	CheckOutTime      string         `gorm:"type:varchar(50);default:'12:00'" json:"checkOutTime"`
	Guests            int            `gorm:"default:1" json:"guests"`
	Infants           int            `gorm:"default:0" json:"infants"`
	TotalDays         int            `json:"totalDays"` // number of nights
	BaseAmount        *float64       `gorm:"type:decimal(10,2)" json:"baseAmount"`
	ServiceFee        *float64       `gorm:"type:decimal(10,2)" json:"serviceFee"`
	GstAmount         *float64       `gorm:"type:decimal(10,2)" json:"gstAmount"`
	TotalAmount       float64        `gorm:"type:decimal(10,2);not null" json:"totalAmount"`
	Status            string         `gorm:"type:varchar(50);default:'confirmed';index" json:"status"` // confirmed, cancelled, completed, pending, expired
	PaymentMethod     string         `gorm:"type:varchar(50);default:'Pay at Hotel'" json:"paymentMethod"`
	IsPaid            bool           `gorm:"default:false" json:"isPaid"`
	PaymentStatus     string         `gorm:"type:varchar(50);default:'pending';index" json:"paymentStatus"` // pending, paid, failed, refunded
	ExpiresAt         *time.Time     `gorm:"index" json:"expiresAt"`
	RazorpayOrderID   string         `gorm:"type:varchar(255);index" json:"razorpayOrderId"`
	IdempotencyKey    string         `gorm:"type:varchar(128);uniqueIndex:ux_bookings_user_idempotency_key,where:idempotency_key <> ''" json:"-"`
	RazorpayPaymentID string         `gorm:"type:varchar(255)" json:"razorpayPaymentId"`
	RazorpaySignature string         `gorm:"type:varchar(255)" json:"razorpaySignature"`
	UserDetails       datatypes.JSON `gorm:"type:jsonb" json:"userDetails"`
	CancelReason      string         `gorm:"type:text" json:"cancelReason"`
	CancelledAt       *time.Time     `json:"cancelledAt"`
	RefundAmount      float64        `gorm:"type:decimal(10,2);default:0.0" json:"refundAmount"`
	RefundPercentage  float64        `gorm:"type:decimal(5,2);default:0.0" json:"refundPercentage"`
	CreatedAt         time.Time      `gorm:"index:idx_bookings_user_created,priority:2,sort:desc" json:"createdAt"`
	UpdatedAt         time.Time      `json:"updatedAt"`
}
