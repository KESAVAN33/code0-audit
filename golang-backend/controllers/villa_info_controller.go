package controllers

import (
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

func GetAllVillaInfo(c *fiber.Ctx) error {
	var infos []models.VillaInfo
	if err := database.DB.Find(&infos).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch villa info"})
	}
	return c.JSON(fiber.Map{"success": true, "villaInfo": infos, "data": infos})
}

func GetVillaInfoByID(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid ID format"})
	}

	var info models.VillaInfo
	if err := database.DB.First(&info, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa info not found"})
	}

	return c.JSON(fiber.Map{"success": true, "villaInfo": info, "data": info})
}

func GetVillaInfoByVillaID(c *fiber.Ctx) error {
	villaIdStr := c.Params("villaId")
	villaId, err := ResolveVillaID(villaIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid villa ID or villa not found"})
	}

	var info models.VillaInfo
	if err := database.DB.First(&info, "villa_id = ?", villaId).Error; err != nil {
		// Return empty object with success true if not customized yet
		return c.JSON(fiber.Map{
			"success": true,
			"villaInfo": models.VillaInfo{
				VillaID:  villaId,
				CheckIn:  "14:00",
				CheckOut: "12:00",
			},
		})
	}

	return c.JSON(fiber.Map{"success": true, "villaInfo": info, "data": info})
}

func CreateVillaInfo(c *fiber.Ctx) error {
	var info models.VillaInfo
	if err := c.BodyParser(&info); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	if info.VillaID == uuid.Nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Villa ID is required"})
	}
	if len(info.ContactPhone) > 50 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Contact phone must be at most 50 characters"})
	}
	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", info.VillaID).Error; err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}
	info.VillaName = villa.Name
	var existing models.VillaInfo
	if err := database.DB.Where("villa_id = ?", info.VillaID).First(&existing).Error; err == nil {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"success": false, "error": "Villa info already exists for this villa"})
	}

	info.ID = uuid.Nil
	info.CreatedAt = time.Time{}
	info.UpdatedAt = time.Time{}

	if err := database.DB.Create(&info).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to create villa info"})
	}

	utils.RecordAudit(c, "villa_info.create", "villa_info", info.ID.String(), fiber.Map{"villaName": info.VillaName})
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"success": true, "villaInfo": info})
}

func UpdateVillaInfo(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid ID format"})
	}

	var info models.VillaInfo
	if err := database.DB.First(&info, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa info not found"})
	}

	existingID, existingCreated := info.ID, info.CreatedAt
	if err := c.BodyParser(&info); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}
	if len(info.ContactPhone) > 50 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Contact phone must be at most 50 characters"})
	}

	// The path key owns identity: a body id must not retarget the write and a body
	// createdAt must not zero the column.
	info.ID = existingID
	info.CreatedAt = existingCreated
	info.UpdatedAt = time.Now()
	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", info.VillaID).Error; err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}
	info.VillaName = villa.Name
	if err := database.DB.Save(&info).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to update villa info"})
	}

	utils.RecordAudit(c, "villa_info.update", "villa_info", info.ID.String(), fiber.Map{"villaName": info.VillaName})
	return c.JSON(fiber.Map{"success": true, "villaInfo": info})
}

func DeleteVillaInfo(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid ID format"})
	}

	res := database.DB.Delete(&models.VillaInfo{}, "id = ?", id)
	if res.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to delete villa info"})
	}
	if res.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa info not found"})
	}

	utils.RecordAudit(c, "villa_info.delete", "villa_info", idStr, nil)
	return c.JSON(fiber.Map{"success": true, "message": "Villa info deleted successfully"})
}
