package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/datatypes"
)

type Villa struct {
	ID              uuid.UUID      `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	Name            string         `gorm:"type:varchar(255);not null" json:"name"`
	Location        string         `gorm:"type:varchar(255);not null" json:"location"`
	Price           float64        `gorm:"type:decimal(10,2);not null" json:"price"`
	WeekdayPrice    float64        `gorm:"type:decimal(10,2)" json:"weekdayPrice"`
	WeekendPrice    float64        `gorm:"type:decimal(10,2)" json:"weekendPrice"`
	Description     string         `gorm:"type:text" json:"description"`
	LongDescription string         `gorm:"type:text" json:"longDescription"`
	Amenities       datatypes.JSON `gorm:"type:jsonb;default:'[]'" json:"amenities"`
	Guests          int            `gorm:"default:1" json:"guests"`
	Bedrooms        int            `gorm:"default:1" json:"bedrooms"`
	Bathrooms       int            `gorm:"default:1" json:"bathrooms"`
	Rating          float64        `gorm:"type:decimal(3,2);default:0.0" json:"rating"`
	MainImage       string         `gorm:"type:text" json:"mainImage"`
	Images          datatypes.JSON `gorm:"type:jsonb;default:'[]'" json:"images"`
	CreatedAt       time.Time      `json:"createdAt"`
	UpdatedAt       time.Time      `json:"updatedAt"`
}
