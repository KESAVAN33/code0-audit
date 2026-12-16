package controllers

import (
	"encoding/json"
	"net/url"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

// --- PUBLIC AMENITIES CONTROLLERS ---

func GetVillaAmenities(c *fiber.Ctx) error {
	villaName := c.Params("villaName")
	if unescaped, err := url.QueryUnescape(villaName); err == nil {
		villaName = unescaped
	}

	var villaAmenity models.VillaAmenity
	err := database.DB.Where("LOWER(name) = LOWER(?) OR LOWER(name) LIKE LOWER(?)", villaName, "%"+escapeLikePattern(villaName)+"%").First(&villaAmenity).Error
	if err == nil {
		return c.JSON(fiber.Map{
			"success": true,
			"data": fiber.Map{
				"villaName": villaAmenity.Name,
				"location":  villaAmenity.Location,
				"amenities": villaAmenity.Amenities,
			},
		})
	}

	// Fallback to models.Villa table
	var villa models.Villa
	err = database.DB.Where("LOWER(name) = LOWER(?) OR LOWER(name) LIKE LOWER(?)", villaName, "%"+escapeLikePattern(villaName)+"%").First(&villa).Error
	if err == nil {
		return c.JSON(fiber.Map{
			"success": true,
			"data": fiber.Map{
				"villaName": villa.Name,
				"location":  villa.Location,
				"amenities": villa.Amenities,
			},
		})
	}

	return c.JSON(fiber.Map{
		"success":   true,
		"message":   "Amenities not found for this villa",
		"amenities": []string{},
		"data": fiber.Map{
			"villaName": villaName,
			"location":  "",
			"amenities": []string{},
		},
	})
}

func GetAllVillasAmenities(c *fiber.Ctx) error {
	var list []models.VillaAmenity
	err := database.DB.Order("name ASC").Find(&list).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"message": "Failed to fetch amenities",
		})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"count":   len(list),
		"data":    list,
	})
}

// --- ADMIN AMENITIES CONTROLLERS ---

func AdminGetAllAmenities(c *fiber.Ctx) error {
	limit, offset, page := pagination(c)
	var total int64
	if err := database.DB.Model(&models.VillaAmenity{}).Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to count amenities"})
	}
	var list []models.VillaAmenity
	err := database.DB.Order("name ASC").Limit(limit).Offset(offset).Find(&list).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to fetch amenities",
		})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"count":   len(list),
		"data":    list,
		// Compatibility alias for older admin clients.
		"amenities":  list,
		"pagination": pageMeta(total, page, limit),
	})
}

func AdminGetAmenityByID(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid amenity ID format"})
	}

	var amenity models.VillaAmenity
	if err := database.DB.First(&amenity, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Amenity not found"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"amenity": amenity,
	})
}

func AdminCreateAmenity(c *fiber.Ctx) error {
	var amenity models.VillaAmenity
	if err := c.BodyParser(&amenity); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	if amenity.Name == "" || amenity.Location == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Name and location are required"})
	}
	if len(amenity.Amenities) > 0 {
		var list []string
		if err := json.Unmarshal(amenity.Amenities, &list); err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Amenities must be a list of strings"})
		}
	}

	// Check if already exists
	var existing models.VillaAmenity
	err := database.DB.Where("name = ? AND location = ?", amenity.Name, amenity.Location).First(&existing).Error
	if err == nil {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"success": false, "error": "An amenity with this name and location already exists"})
	}

	amenity.ID = uuid.Nil
	amenity.CreatedAt = time.Time{}
	amenity.UpdatedAt = time.Time{}

	if err := database.DB.Create(&amenity).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to create amenity"})
	}

	utils.RecordAudit(c, "amenity.create", "villa_amenity", amenity.ID.String(), fiber.Map{"name": amenity.Name, "location": amenity.Location})
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"message": "Villa amenity created successfully",
		"amenity": amenity,
	})
}

func AdminUpdateAmenity(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid amenity ID format"})
	}

	var amenity models.VillaAmenity
	if err := database.DB.First(&amenity, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Amenity not found"})
	}

	var payload models.VillaAmenity
	if err := c.BodyParser(&payload); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	if payload.Name == "" || payload.Location == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Name and location are required"})
	}

	if len(payload.Amenities) > 0 {
		var list []string
		if err := json.Unmarshal(payload.Amenities, &list); err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Amenities must be a list of strings"})
		}
	}
	var dup models.VillaAmenity
	if err := database.DB.Where("name = ? AND location = ? AND id <> ?", payload.Name, payload.Location, id).First(&dup).Error; err == nil {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"success": false, "error": "An amenity with this name and location already exists"})
	}

	// Copy only editable columns so a body id cannot retarget the row and a body
	// createdAt cannot zero it.
	amenity.Name = payload.Name
	amenity.Location = payload.Location
	amenity.Amenities = payload.Amenities
	amenity.UpdatedAt = time.Now()
	if err := database.DB.Save(&amenity).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to update amenity"})
	}

	utils.RecordAudit(c, "amenity.update", "villa_amenity", amenity.ID.String(), fiber.Map{"name": amenity.Name, "location": amenity.Location})
	return c.JSON(fiber.Map{
		"success": true,
		"message": "Amenity updated successfully",
		"amenity": amenity,
	})
}

func AdminDeleteAmenity(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid amenity ID format"})
	}

	res := database.DB.Delete(&models.VillaAmenity{}, "id = ?", id)
	if res.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to delete amenity"})
	}
	if res.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Amenity not found"})
	}
	utils.RecordAudit(c, "amenity.delete", "villa_amenity", idStr, nil)

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Amenity deleted successfully",
		"id":      idStr,
	})
}

func AdminGetAmenitiesByLocation(c *fiber.Ctx) error {
	location := c.Params("location")
	var list []models.VillaAmenity
	err := database.DB.Where("LOWER(location) LIKE LOWER(?)", "%"+escapeLikePattern(location)+"%").Order("name ASC").Find(&list).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to fetch amenities by location",
		})
	}

	return c.JSON(fiber.Map{
		"success":   true,
		"count":     len(list),
		"amenities": list,
	})
}
