package models

import (
	"time"

	"github.com/google/uuid"
)

type Favorite struct {
	ID        uuid.UUID `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	UserID    uuid.UUID `gorm:"type:uuid;not null;index" json:"userId"`
	VillaID   uuid.UUID `gorm:"type:uuid;not null" json:"villaId"`
	CreatedAt time.Time `json:"createdAt"`
}
