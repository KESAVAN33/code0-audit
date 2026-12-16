package models

import (
	"time"

	"github.com/google/uuid"
)

type Offer struct {
	ID            uuid.UUID `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	VillaName     string    `gorm:"type:varchar(255);not null;index" json:"villaName"`
	OfferAmount   float64   `gorm:"type:decimal(10,2);default:0.0" json:"offerAmount"`
	OfferDateFrom time.Time `gorm:"type:date;not null;index" json:"offerDateFrom"`
	OfferDateTo   time.Time `gorm:"type:date;not null;index" json:"offerDateTo"`
	IsActive      bool      `gorm:"default:true;index" json:"isActive"`
	Title         string    `gorm:"type:varchar(255);default:'Special Offer'" json:"title"`
	Description   string    `gorm:"type:text;default:'Limited time offer'" json:"description"`
	CreatedAt     time.Time `json:"createdAt"`
	UpdatedAt     time.Time `json:"updatedAt"`
}
