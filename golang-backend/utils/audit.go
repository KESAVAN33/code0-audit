package utils

import (
	"encoding/json"
	"log"
	"reflect"
	"strings"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/datatypes"
)

// isSensitiveAuditKey reports whether an audit-detail key names a secret.
// Handles exact names plus common prefix/suffix variants (razorpaySignature,
// accessToken, privateKey, cardNumber, passwordHash, ...) so nested metadata
// such as payment details never persists credentials or signatures.
func isSensitiveAuditKey(key string) bool {
	k := strings.ToLower(strings.TrimSpace(key))
	k = strings.NewReplacer("-", "_", " ", "_").Replace(k)
	switch k {
	case "otp", "cvv", "pwd", "authorization":
		return true
	}
	for _, needle := range []string{
		"password", "passwd", "secret", "signature", "privatekey", "private_key",
		"credential", "api_key", "apikey", "cardnumber", "card_number", "cvv",
	} {
		if strings.Contains(k, needle) {
			return true
		}
	}
	return strings.HasSuffix(k, "token")
}

// sanitizeAuditDetails returns a copy of details with secret-valued entries
// removed. Defense in depth: audit rows are long-lived and widely readable,
// so a caller accidentally including a password/token in details must not
// persist it there. Everything else (including actor emails) is preserved;
// nil stays nil. Nested maps/slices are walked to any depth.
func sanitizeAuditDetails(details interface{}) interface{} {
	if details == nil {
		return nil
	}
	switch v := details.(type) {
	case map[string]interface{}:
		if v == nil {
			return v
		}
		out := make(map[string]interface{}, len(v))
		for k, val := range v {
			if isSensitiveAuditKey(k) {
				continue
			}
			out[k] = sanitizeAuditDetails(val)
		}
		return out
	case fiber.Map:
		if v == nil {
			return v
		}
		out := make(fiber.Map, len(v))
		for k, val := range v {
			if isSensitiveAuditKey(k) {
				continue
			}
			out[k] = sanitizeAuditDetails(val)
		}
		return out
	case []interface{}:
		if v == nil {
			return v
		}
		out := make([]interface{}, len(v))
		for i, el := range v {
			out[i] = sanitizeAuditDetails(el)
		}
		return out
	}
	// Other map/slice shapes (e.g. []map[string]interface{} nested inside a
	// fiber.Map) are normalized to map[string]interface{}/[]interface{} so
	// they are walked too. Scalars and structs pass through unchanged.
	rv := reflect.ValueOf(details)
	switch rv.Kind() {
	case reflect.Map:
		if rv.IsNil() || rv.Type().Key().Kind() != reflect.String {
			return details
		}
		out := make(map[string]interface{}, rv.Len())
		iter := rv.MapRange()
		for iter.Next() {
			k := iter.Key().String()
			if isSensitiveAuditKey(k) {
				continue
			}
			out[k] = sanitizeAuditDetails(iter.Value().Interface())
		}
		return out
	case reflect.Slice, reflect.Array:
		// []byte marshals as a base64 string; leave it (and typed nils) alone.
		if rv.Kind() == reflect.Slice && (rv.IsNil() || rv.Type().Elem().Kind() == reflect.Uint8) {
			return details
		}
		out := make([]interface{}, rv.Len())
		for i := 0; i < rv.Len(); i++ {
			out[i] = sanitizeAuditDetails(rv.Index(i).Interface())
		}
		return out
	}
	return details
}

// RecordAudit writes an audit-log row for an admin mutation. Best-effort by
// design: audit failure is logged and swallowed so it can never break the
// admin operation it is recording. Never pass secrets (passwords) in details;
// known secret keys are stripped by sanitizeAuditDetails as a safeguard.
func RecordAudit(c *fiber.Ctx, action, entity, entityID string, details interface{}) {
	if database.DB == nil {
		return
	}
	actorEmail := "unknown"
	actorRole := ""
	var actorID *uuid.UUID
	if c != nil {
		if s, ok := c.Locals("userId").(string); ok && s != "" {
			if id, err := uuid.Parse(s); err == nil {
				actorID = &id
				var u models.User
				if err := database.DB.Select("email", "role").First(&u, "id = ?", id).Error; err == nil {
					if u.Email != nil && *u.Email != "" {
						actorEmail = *u.Email
					}
					actorRole = u.Role
				}
			}
		}
		if actorRole == "" {
			if r, ok := c.Locals("role").(string); ok {
				actorRole = r
			}
		}
	}
	var det datatypes.JSON
	if details != nil {
		if b, err := json.Marshal(sanitizeAuditDetails(details)); err == nil {
			det = b
		}
	}
	entry := models.AuditLog{
		ID:          uuid.New(),
		ActorUserID: actorID,
		ActorEmail:  actorEmail,
		ActorRole:   actorRole,
		Action:      action,
		Entity:      entity,
		EntityID:    entityID,
		Details:     det,
	}
	if err := database.DB.Create(&entry).Error; err != nil {
		log.Printf("[AUDIT] record failed action=%s entity=%s id=%s: %v", action, entity, entityID, err)
	}
}
