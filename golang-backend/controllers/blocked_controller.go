package controllers

import (
	"errors"
	"gorm.io/gorm"
	"log"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

type BlockDateRequest struct {
	VillaID   string `json:"villaId" validate:"required"`
	VillaName string `json:"villaName"`
	StartDate string `json:"startDate" validate:"required"`
	EndDate   string `json:"endDate" validate:"required"`
	Reason    string `json:"reason"`
}

func CreateBlockedDate(c *fiber.Ctx) error {
	var req BlockDateRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	if req.VillaID == "" || req.StartDate == "" || req.EndDate == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "villaId, startDate, and endDate are required"})
	}

	if len(req.Reason) > 255 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Reason must be at most 255 characters"})
	}

	villaId, err := ResolveVillaID(req.VillaID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid villa ID or villa not found"})
	}

	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": "Unauthorized"})
	}
	userId, err := uuid.Parse(userIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid user ID"})
	}

	start, err := time.Parse("2006-01-02", req.StartDate)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid startDate format (expected YYYY-MM-DD)"})
	}

	end, err := time.Parse("2006-01-02", req.EndDate)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid endDate format (expected YYYY-MM-DD)"})
	}

	// Availability compares half-open (start_date < check_out AND end_date >
	// check_in), so a block whose end equals its start matches no stay at all and
	// silently blocks nothing. Admins wanting one night must enter the next day.
	if !end.After(start) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "End date must be after the start date. To block a single night, use the next day as the end date.",
		})
	}

	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}
	// Always server-fill: a client-sent name can disagree with villa_id.
	req.VillaName = villa.Name

	var blockedDate models.BlockedDate
	if err := database.DB.Transaction(func(tx *gorm.DB) error {
		// Serialize with booking creation for this villa (same advisory lock),
		// so a booking cannot slip in between the overlap check and the block.
		if err := lockVilla(tx, villaId); err != nil {
			return err
		}
		var overlapping int64
		if err := tx.Model(&models.Booking{}).
			Where(availableStatusesSQL, villaId, statusCancelled, end, start, statusPending).
			Count(&overlapping).Error; err != nil {
			return err
		}
		if overlapping > 0 {
			return fiber.NewError(fiber.StatusConflict, "Cannot block dates that contain an existing booking")
		}
		blockedDate = models.BlockedDate{
			VillaID:   villaId,
			VillaName: req.VillaName,
			StartDate: start,
			EndDate:   end,
			Reason:    req.Reason,
			CreatedBy: userId,
		}
		return tx.Create(&blockedDate).Error
	}); err != nil {
		var fiberErr *fiber.Error
		if errors.As(err, &fiberErr) {
			return c.Status(fiberErr.Code).JSON(fiber.Map{"success": false, "error": fiberErr.Message})
		}
		log.Printf("[BLOCKED] create failed: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to block dates in database"})
	}

	utils.RecordAudit(c, "blocked_date.create", "blocked_date", blockedDate.ID.String(), fiber.Map{"villaId": blockedDate.VillaID.String(), "villaName": blockedDate.VillaName, "startDate": blockedDate.StartDate.Format("2006-01-02"), "endDate": blockedDate.EndDate.Format("2006-01-02")})
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"success": true, "blockedDate": blockedDate})
}

func publicBlockedDateMaps(blocked []models.BlockedDate) []fiber.Map {
	out := make([]fiber.Map, 0, len(blocked))
	for _, b := range blocked {
		out = append(out, fiber.Map{
			"villaId":   b.VillaID,
			"villaName": b.VillaName,
			"startDate": b.StartDate,
			"endDate":   b.EndDate,
		})
	}
	return out
}

func GetVillaBlockedDates(c *fiber.Ctx) error {
	villaIdStr := c.Params("villaId")
	if villaIdStr == "" {
		villaIdStr = c.Query("villaId")
	}
	villaId, err := ResolveVillaID(villaIdStr)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "blockedDates": []models.BlockedDate{}, "message": "Villa not found"})
	}

	var blocked []models.BlockedDate
	if err := database.DB.Where("villa_id = ? AND end_date >= ?", villaId, time.Now().Truncate(24*time.Hour)).Find(&blocked).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch blocked dates"})
	}

	return c.JSON(fiber.Map{"success": true, "blockedDates": blocked})
}

// Public variant: unauthenticated callers only need villa/date ranges, never
// admin user IDs or internal blocking reasons.
func GetPublicVillaBlockedDates(c *fiber.Ctx) error {
	villaIdStr := c.Params("villaId")
	if villaIdStr == "" {
		villaIdStr = c.Query("villaId")
	}
	villaId, err := ResolveVillaID(villaIdStr)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "blockedDates": []fiber.Map{}, "message": "Villa not found"})
	}
	var blocked []models.BlockedDate
	if err := database.DB.Where("villa_id = ? AND end_date >= ?", villaId, time.Now().Truncate(24*time.Hour)).Find(&blocked).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch blocked dates"})
	}
	return c.JSON(fiber.Map{"success": true, "blockedDates": publicBlockedDateMaps(blocked)})
}

func GetPublicBlockedDates(c *fiber.Ctx) error {
	limit, offset, page := pagination(c)
	var total int64
	if err := database.DB.Model(&models.BlockedDate{}).Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to count blocked dates"})
	}
	var blocked []models.BlockedDate
	if err := database.DB.Order("start_date asc").Limit(limit).Offset(offset).Find(&blocked).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch blocked dates"})
	}
	return c.JSON(fiber.Map{"success": true, "blockedDates": publicBlockedDateMaps(blocked), "pagination": pageMeta(total, page, limit)})
}

func GetAllBlockedDates(c *fiber.Ctx) error {
	limit, offset, page := pagination(c)
	var total int64
	if err := database.DB.Model(&models.BlockedDate{}).Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to count blocked dates"})
	}
	var blocked []models.BlockedDate
	// No Preload("Villa"): it embedded each villa's full row (incl. 30-image
	// JSONB arrays) into every blocked-date row; the admin UI only needs the
	// denormalized villa_name column already on BlockedDate.
	if err := database.DB.Order("start_date asc").Limit(limit).Offset(offset).Find(&blocked).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch blocked dates"})
	}
	return c.JSON(fiber.Map{"success": true, "blockedDates": blocked, "pagination": pageMeta(total, page, limit)})
}

func DeleteBlockedDate(c *fiber.Ctx) error {
	idStr := c.Params("id")
	parsedID, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid blocked date ID format"})
	}

	res := database.DB.Delete(&models.BlockedDate{}, "id = ?", parsedID)
	if res.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to delete blocked date"})
	}
	if res.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Blocked date not found"})
	}

	utils.RecordAudit(c, "blocked_date.delete", "blocked_date", parsedID.String(), nil)
	return c.JSON(fiber.Map{"success": true, "message": "Blocked date removed successfully"})
}
