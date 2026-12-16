package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/datatypes"
)

type VillaAmenity struct {
	ID        uuid.UUID      `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	Name      string         `gorm:"type:varchar(255);not null;uniqueIndex:idx_name_location" json:"name"`
	Location  string         `gorm:"type:varchar(255);not null;uniqueIndex:idx_name_location" json:"location"`
	Amenities datatypes.JSON `gorm:"type:jsonb;not null" json:"amenities"`
	CreatedAt time.Time      `json:"createdAt"`
	UpdatedAt time.Time      `json:"updatedAt"`
}
