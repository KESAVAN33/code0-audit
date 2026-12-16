package controllers

import (
	"errors"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

func GetUserFavorites(c *fiber.Ctx) error {
	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": "Unauthorized"})
	}
	userId, err := uuid.Parse(userIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid user ID"})
	}

	var favorites []models.Favorite
	if err := database.DB.Where("user_id = ?", userId).Find(&favorites).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch favorites"})
	}

	return c.JSON(fiber.Map{"success": true, "favorites": favorites, "data": favorites})
}

func AddFavorite(c *fiber.Ctx) error {
	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": "Unauthorized"})
	}
	userId, err := uuid.Parse(userIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid user ID"})
	}

	// Snapshot fields (villaName/location/price/image) were removed: they were
	// client-supplied, never read back, and went stale on any villa edit.
	// Favorites now store only the villa reference.
	type FavoriteInput struct {
		VillaID string `json:"villaId"`
	}

	var req FavoriteInput
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	villaId, err := ResolveVillaID(req.VillaID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid villa ID"})
	}

	var existing models.Favorite
	if err := database.DB.Where("user_id = ? AND villa_id = ?", userId, villaId).First(&existing).Error; err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to check favorite"})
		}
	} else {
		return c.JSON(fiber.Map{"success": true, "message": "Villa already in favorites", "favorite": existing})
	}

	favorite := models.Favorite{
		UserID:    userId,
		VillaID:   villaId,
		CreatedAt: time.Now(),
	}

	if err := database.DB.Create(&favorite).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to add favorite"})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"success": true, "favorite": favorite})
}

func RemoveFavorite(c *fiber.Ctx) error {
	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": "Unauthorized"})
	}
	userId, err := uuid.Parse(userIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid user ID"})
	}

	idStr := c.Params("id")
	parsedID, err := uuid.Parse(idStr)
	if err != nil {
		// Could be villaID or slug
		villaId, vErr := ResolveVillaID(idStr)
		if vErr != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid favorite or villa ID"})
		}
		parsedID = villaId
	}

	res := database.DB.Where("user_id = ? AND (id = ? OR villa_id = ?)", userId, parsedID, parsedID).Delete(&models.Favorite{})
	if res.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to remove favorite"})
	}
	if res.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Favorite not found"})
	}

	return c.JSON(fiber.Map{"success": true, "message": "Villa removed from favorites"})
}
