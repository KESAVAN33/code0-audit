package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/datatypes"
)

type VillaInfo struct {
	ID           uuid.UUID      `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	VillaID      uuid.UUID      `gorm:"type:uuid;not null;index" json:"villaId"`
	VillaName    string         `gorm:"type:varchar(255);not null" json:"villaName"`
	Rules        datatypes.JSON `gorm:"type:jsonb;default:'[]'" json:"rules"`
	CheckIn      string         `gorm:"type:varchar(50);default:'14:00'" json:"checkIn"`
	CheckOut     string         `gorm:"type:varchar(50);default:'12:00'" json:"checkOut"`
	Description  string         `gorm:"type:text" json:"description"`
	Address      string         `gorm:"type:text" json:"address"`
	ContactPhone string         `gorm:"type:varchar(50)" json:"contactPhone"`
	MapLocation  string         `gorm:"type:text" json:"mapLocation"`
	CreatedAt    time.Time      `json:"createdAt"`
	UpdatedAt    time.Time      `json:"updatedAt"`
}
