package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/datatypes"
)

// AuditLog records who did what, for admin-side accountability. Written
// best-effort by utils.RecordAudit from admin mutation handlers; a failed
// audit write must never fail the admin operation itself.
type AuditLog struct {
	ID          uuid.UUID      `gorm:"type:uuid;default:gen_random_uuid()" json:"id"`
	ActorUserID *uuid.UUID     `gorm:"type:uuid;index" json:"actorUserId"`
	ActorEmail  string         `gorm:"type:varchar(255);index" json:"actorEmail"`
	ActorRole   string         `gorm:"type:varchar(50)" json:"actorRole"`
	Action      string         `gorm:"type:varchar(100);not null;index" json:"action"`
	Entity      string         `gorm:"type:varchar(100);not null;index" json:"entity"`
	EntityID    string         `gorm:"type:varchar(255);index" json:"entityId"`
	Details     datatypes.JSON `gorm:"type:jsonb" json:"details"`
	CreatedAt   time.Time      `gorm:"not null;default:now();index" json:"createdAt"`
}
