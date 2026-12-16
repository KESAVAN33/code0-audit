package models

import (
	"time"

	"github.com/google/uuid"
)

type BlockedDate struct {
	ID        uuid.UUID `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	VillaID   uuid.UUID `gorm:"type:uuid;not null;index:idx_blocked_villa_dates,priority:1" json:"villaId"`
	VillaName string    `gorm:"type:varchar(255);not null" json:"villaName"`
	StartDate time.Time `gorm:"type:date;not null;index:idx_blocked_villa_dates,priority:2" json:"startDate"`
	EndDate   time.Time `gorm:"type:date;not null;index:idx_blocked_villa_dates,priority:3" json:"endDate"`
	Reason    string    `gorm:"type:varchar(255)" json:"reason"`
	CreatedBy uuid.UUID `gorm:"type:uuid;not null" json:"createdBy"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}
