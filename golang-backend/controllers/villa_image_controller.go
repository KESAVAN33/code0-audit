package controllers

import (
	"encoding/json"
	"log"
	"math"
	"net/mail"
	"strings"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/datatypes"
)

// --- VILLA IMAGE STORAGE (Supabase Storage) ---
// Admins upload directly to Supabase via a short-lived signed URL minted
// here (admin JWT required by the route). The service_role key never leaves
// the server. Stored DB values are public bucket URLs (or legacy local
// "/path" values during migration), cover first.

const maxVillaImages = 40

// validateStoredImageURL allows legacy local paths ("/opal/opal1.jpg") and
// our own Supabase public URLs only. Foreign hosts, javascript:/data: URLs
// and anything with whitespace/control characters are rejected so an admin
// payload can never store a tracking/unsafe URL.
func validateStoredImageURL(raw string) bool {
	s := strings.TrimSpace(raw)
	if s == "" || len(s) > 2048 {
		return false
	}
	for _, r := range s {
		if r <= ' ' || r == '\\' || r == '"' || r == '\'' || r == '<' || r == '>' {
			return false
		}
	}
	if strings.HasPrefix(s, "/") {
		return !strings.HasPrefix(s, "//")
	}
	if utils.SupabaseConfigured() {
		return utils.IsOurStorageURL(s)
	}
	return strings.HasPrefix(s, "https://")
}

func parseImageList(raw interface{}) ([]string, bool) {
	if raw == nil {
		return nil, false
	}
	switch v := raw.(type) {
	case []string:
		return v, true
	case []interface{}:
		out := make([]string, 0, len(v))
		for _, item := range v {
			str, ok := item.(string)
			if !ok {
				return nil, false
			}
			out = append(out, str)
		}
		return out, true
	}
	b, err := json.Marshal(raw)
	if err != nil {
		return nil, false
	}
	var out []string
	if err := json.Unmarshal(b, &out); err != nil {
		return nil, false
	}
	return out, true
}

func existingImageList(villa models.Villa) []string {
	if len(villa.Images) == 0 {
		return nil
	}
	var out []string
	if err := json.Unmarshal(villa.Images, &out); err != nil {
		return nil
	}
	return out
}

// normalizeVillaImageUpdate validates an admin image payload and returns
// the sanitized list + cover. Cover is always images[0] (order 1).
// setImages=false means "payload did not touch images".
func normalizeVillaImageUpdate(rawImages interface{}, mainImage string, villa models.Villa) (images []string, cover string, setImages bool, errMsg string) {
	mainImage = strings.TrimSpace(mainImage)
	if mainImage != "" && !validateStoredImageURL(mainImage) {
		return nil, "", false, "Main image URL is not allowed."
	}

	if rawImages == nil {
		if mainImage == "" {
			return nil, "", false, ""
		}
		// Cover-only change: reorder existing list, or prepend new cover.
		list := existingImageList(villa)
		out := make([]string, 0, len(list)+1)
		out = append(out, mainImage)
		for _, img := range list {
			if strings.TrimSpace(img) != mainImage {
				out = append(out, strings.TrimSpace(img))
			}
		}
		return out, mainImage, true, ""
	}

	raw, ok := parseImageList(rawImages)
	if !ok {
		return nil, "", false, "Images must be a list of URL strings."
	}
	seen := make(map[string]bool, len(raw))
	out := make([]string, 0, len(raw)+1)
	for _, img := range raw {
		img = strings.TrimSpace(img)
		if img == "" {
			continue
		}
		if !validateStoredImageURL(img) {
			return nil, "", false, "One of the image URLs is not allowed. Use Supabase Storage URLs."
		}
		if seen[img] {
			continue
		}
		seen[img] = true
		out = append(out, img)
	}
	if len(out) > maxVillaImages {
		return nil, "", false, "A villa can have at most 40 images."
	}

	cover = mainImage
	if cover == "" && len(out) > 0 {
		cover = out[0]
	}
	if cover != "" {
		rest := make([]string, 0, len(out))
		found := false
		for _, img := range out {
			if img == cover {
				found = true
				continue
			}
			rest = append(rest, img)
		}
		out = append([]string{cover}, rest...)
		_ = found
	}
	return out, cover, true, ""
}

// sanitizeUploadObjectName builds a collision-safe object file name from an
// admin-supplied name: slugified base + real UUID prefix + allowlisted ext.
func sanitizeUploadObjectName(fileName, contentType string) (string, string) {
	fileName = strings.TrimSpace(fileName)
	ext := ""
	if idx := strings.LastIndex(fileName, "."); idx >= 0 {
		ext = strings.ToLower(fileName[idx:])
	}
	allowedMIME := map[string]string{
		".jpg": "image/jpeg", ".jpeg": "image/jpeg",
		".png": "image/png", ".webp": "image/webp",
	}
	wantMIME, ok := allowedMIME[ext]
	if !ok {
		return "", "Only JPG, PNG or WebP images are allowed."
	}
	contentType = strings.ToLower(strings.TrimSpace(strings.Split(contentType, ";")[0]))
	if contentType != "" && contentType != wantMIME {
		return "", "Image type does not match the file extension."
	}

	base := strings.TrimSuffix(strings.ToLower(fileName[:len(fileName)-len(ext)]), "")
	var sb strings.Builder
	lastDash := false
	for _, r := range base {
		switch {
		case r >= 'a' && r <= 'z' || r >= '0' && r <= '9':
			sb.WriteRune(r)
			lastDash = false
		default:
			if !lastDash && sb.Len() > 0 {
				sb.WriteByte('-')
				lastDash = true
			}
		}
	}
	slug := strings.Trim(sb.String(), "-")
	if len(slug) > 40 {
		slug = strings.Trim(slug[:40], "-")
	}
	if slug == "" {
		slug = "image"
	}
	return uuid.NewString() + "-" + slug + ext, ""
}

// AdminSignVillaImageUpload mints a signed Supabase upload URL for one
// image of a villa. Admin JWT is enforced by the route group.
func AdminSignVillaImageUpload(c *fiber.Ctx) error {
	var req struct {
		VillaID     string `json:"villaId"`
		VillaName   string `json:"villaName"`
		FileName    string `json:"fileName"`
		ContentType string `json:"contentType"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}
	target := req.VillaID
	if target == "" {
		target = req.VillaName
	}
	villaId, err := ResolveVillaID(target)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}
	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}

	objectName, errMsg := sanitizeUploadObjectName(req.FileName, req.ContentType)
	if errMsg != "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": errMsg})
	}
	if !utils.SupabaseConfigured() {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"success": false, "error": "Image storage is not configured on the server yet.", "code": "STORAGE_NOT_CONFIGURED"})
	}

	objectPath := "villas/" + villa.ID.String() + "/" + objectName
	uploadURL, err := utils.CreateSignedUploadURL(objectPath)
	if err != nil {
		log.Printf("[ADMIN] signed upload failed for villa %s: %v", villa.ID, err)
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{"success": false, "error": "Could not prepare the upload. Please try again.", "code": "STORAGE_SIGN_FAILED"})
	}
	thumbPath := "villas/" + villa.ID.String() + "/thumb/" + objectName

	return c.JSON(fiber.Map{
		"success":        true,
		"path":           objectPath,
		"uploadUrl":      uploadURL,
		"publicUrl":      utils.PublicObjectURL(objectPath),
		"thumbPublicUrl": utils.PublicObjectURL(thumbPath),
	})
}

// AdminDeleteVillaImage removes one image from the villa's list (promoting
// the next image if the cover is deleted) and deletes the stored object.
func AdminDeleteVillaImage(c *fiber.Ctx) error {
	var req struct {
		VillaID   string `json:"villaId"`
		VillaName string `json:"villaName"`
		ImageURL  string `json:"imageUrl"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}
	target := req.VillaID
	if target == "" {
		target = req.VillaName
	}
	villaId, err := ResolveVillaID(target)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}
	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}

	imageURL := strings.TrimSpace(req.ImageURL)
	objectPath, ok := utils.StoragePathFromPublicURL(imageURL)
	if !ok {
		// Accept a stored full URL even if the caller sent its thumbnail.
		if p, ok2 := utils.StoragePathFromPublicURL(utils.ThumbURL(imageURL)); ok2 {
			objectPath, ok = p, true
		}
	}
	if !ok {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Only images hosted in Supabase Storage can be deleted from here.", "code": "NOT_STORAGE_IMAGE"})
	}
	if !strings.HasPrefix(objectPath, "villas/"+villa.ID.String()+"/") {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "That image does not belong to this villa.", "code": "IMAGE_NOT_OWNED"})
	}

	thumbURL := utils.ThumbURL(utils.PublicObjectURL(objectPath))
	kept := make([]string, 0)
	removed := false
	for _, img := range existingImageList(villa) {
		if img == imageURL || img == utils.PublicObjectURL(objectPath) || utils.ThumbURL(img) == thumbURL {
			removed = true
			continue
		}
		kept = append(kept, img)
	}
	_ = removed

	cover := villa.MainImage
	if cover == imageURL || cover == utils.PublicObjectURL(objectPath) || utils.ThumbURL(cover) == thumbURL {
		if len(kept) > 0 {
			cover = kept[0]
		} else {
			cover = ""
		}
	}
	imgBytes, _ := json.Marshal(kept)
	villa.Images = datatypes.JSON(imgBytes)
	villa.MainImage = cover
	if err := database.DB.Save(&villa).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to remove the image from the villa"})
	}

	// DB is consistent now; storage cleanup is best-effort (orphans are
	// harmless and can be swept later, a DB row pointing at a deleted
	// object would be user-visible).
	prefixes := []string{objectPath}
	if thumbPath, ok := utils.StoragePathFromPublicURL(thumbURL); ok && thumbPath != objectPath {
		prefixes = append(prefixes, thumbPath)
	}
	warning := ""
	if err := utils.DeleteStorageObjects(prefixes); err != nil {
		log.Printf("[ADMIN] storage delete failed for %s (villa %s): %v", objectPath, villa.ID, err)
		warning = "Removed from the villa, but the stored file could not be deleted right now."
	}

	utils.RecordAudit(c, "villa.image_delete", "villa", villa.ID.String(), fiber.Map{"imageUrl": imageURL})
	resp := fiber.Map{"success": true, "villa": villa}
	if warning != "" {
		resp["warning"] = warning
	}
	return c.JSON(resp)
}

// validateVillaPayload guards create/update-villa payloads: the wholesale
// save in AdminCreateVilla/AdminUpdateVilla would otherwise persist
// negative prices, garbage ratings, or image URLs that bypass the storage
// validation in AdminUpdateVillaImages.
func validateVillaPayload(villa models.Villa) string {
	if strings.TrimSpace(villa.Name) == "" {
		return "Villa name is required"
	}
	for _, n := range []float64{villa.Price, villa.WeekdayPrice, villa.WeekendPrice, villa.Rating} {
		if math.IsNaN(n) || math.IsInf(n, 0) || n < 0 {
			return "Prices and rating must be finite non-negative numbers"
		}
	}
	if villa.Rating > 5 {
		return "Rating must be between 0 and 5"
	}
	if villa.Guests < 0 || villa.Bedrooms < 0 || villa.Bathrooms < 0 {
		return "Guests, bedrooms and bathrooms cannot be negative"
	}
	if villa.MainImage != "" && !validateStoredImageURL(villa.MainImage) {
		return "Main image URL is not allowed. Use Supabase Storage URLs"
	}
	if len(villa.Images) > 0 {
		var list []string
		if err := json.Unmarshal(villa.Images, &list); err != nil {
			return "Images must be a list of URLs"
		}
		if len(list) > maxVillaImages {
			return "A villa can have at most 40 images"
		}
		for _, u := range list {
			if !validateStoredImageURL(u) {
				return "One of the image URLs is not allowed. Use Supabase Storage URLs"
			}
		}
	}
	return ""
}

func validEmailAddress(s string) bool {
	s = strings.TrimSpace(s)
	if s == "" || len(s) > 254 {
		return false
	}
	addr, err := mail.ParseAddress(s)
	return err == nil && addr.Address == s && strings.Contains(s, "@")
}

func boolOrTrue(b *bool) bool {
	return b == nil || *b
}
