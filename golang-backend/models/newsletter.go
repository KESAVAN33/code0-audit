package models

import (
	"time"

	"github.com/google/uuid"
)

type Newsletter struct {
	ID           uuid.UUID `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	Email        string    `gorm:"type:varchar(255);not null;uniqueIndex" json:"email"`
	Subscribed   bool      `gorm:"default:true;index" json:"subscribed"`
	SubscribedAt time.Time `gorm:"default:now()" json:"subscribedAt"`
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}
