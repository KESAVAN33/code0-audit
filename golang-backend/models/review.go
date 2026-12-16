package models

import (
	"time"

	"github.com/google/uuid"
)

type Review struct {
	ID        uuid.UUID  `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	UserID    *uuid.UUID `gorm:"type:uuid;index" json:"-"`
	VillaID   *uuid.UUID `gorm:"type:uuid" json:"villaId"`
	VillaName string     `gorm:"type:varchar(255)" json:"villaName"`
	Author    string     `gorm:"type:varchar(255);not null" json:"author"`
	Rating    int        `gorm:"default:5" json:"rating"`
	Comment   string     `gorm:"type:text;not null" json:"comment"`
	Location  string     `gorm:"type:varchar(255)" json:"location"`
	CreatedAt time.Time  `json:"createdAt"`
}
