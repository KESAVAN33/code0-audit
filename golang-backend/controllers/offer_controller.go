package controllers

import (
	"fmt"
	"net/url"
	"math"
	"strconv"
	"strings"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

// --- PUBLIC OFFER CONTROLLERS ---

// decodedParam returns a route param with percent-encoding undone. Fiber
// leaves path params encoded ("Empire%20Anand…"), which silently matched
// zero rows when villa names contain spaces.
func decodedParam(c *fiber.Ctx, name string) string {
	v := c.Params(name)
	if u, err := url.PathUnescape(v); err == nil {
		v = u
	}
	return strings.TrimSpace(v)
}

func GetVillaOffers(c *fiber.Ctx) error {
	villaName := decodedParam(c, "villaName")
	var offers []models.Offer
	err := database.DB.Where("villa_name = ? AND is_active = ?", villaName, true).Find(&offers).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch offers"})
	}
	return c.JSON(fiber.Map{"success": true, "offers": offers})
}

func GetVillaOfferForDate(c *fiber.Ctx) error {
	villaName := decodedParam(c, "villaName")
	dateStr := c.Query("date")
	if dateStr == "" {
		dateStr = time.Now().Format("2006-01-02")
	}

	date, err := time.Parse("2006-01-02", dateStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid date format"})
	}

	var offer models.Offer
	// Lowest final price wins — matches PriceBooking, so displays agree
	// with what the guest is actually charged when offers overlap.
	err = database.DB.Where("villa_name = ? AND is_active = ? AND offer_date_from <= ? AND offer_date_to >= ? AND offer_amount > 0",
		villaName, true, date, date).Order("offer_amount asc").First(&offer).Error
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "No active offer found for this date", "success": false})
	}

	return c.JSON(fiber.Map{"success": true, "offer": offer})
}

func GetVillaOffersForDateRange(c *fiber.Ctx) error {
	villaName := decodedParam(c, "villaName")
	startStr := c.Query("startDate")
	endStr := c.Query("endDate")

	if startStr == "" || endStr == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "startDate and endDate queries are required"})
	}

	start, err1 := time.Parse("2006-01-02", startStr)
	end, err2 := time.Parse("2006-01-02", endStr)
	if err1 != nil || err2 != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid date formats"})
	}

	var offers []models.Offer
	err := database.DB.Where("villa_name = ? AND is_active = ? AND offer_amount > 0 AND ((offer_date_from >= ? AND offer_date_from <= ?) OR (offer_date_to >= ? AND offer_date_to <= ?) OR (offer_date_from <= ? AND offer_date_to >= ?))",
		villaName, true, start, end, start, end, start, end).Order("offer_date_from asc").Find(&offers).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch offers"})
	}

	return c.JSON(fiber.Map{"success": true, "offers": offers})
}

func GetAllActiveOffers(c *fiber.Ctx) error {
	var offers []models.Offer
	err := database.DB.Where("is_active = ?", true).Order("created_at desc").Find(&offers).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch offers"})
	}
	return c.JSON(fiber.Map{"success": true, "offers": offers})
}

// --- ADMIN OFFER MANAGEMENT ---

type AdminOfferRequest struct {
	VillaName     string      `json:"villaName"`
	OfferAmount   interface{} `json:"offerAmount"`
	OfferDateFrom string      `json:"offerDateFrom"`
	OfferDateTo   string      `json:"offerDateTo"`
	Title         string      `json:"title"`
	Description   string      `json:"description"`
	IsActive      *bool       `json:"isActive"`
}

func parseOfferDates(fromStr, toStr string) (time.Time, time.Time, error) {
	parseDate := func(s string) (time.Time, error) {
		if t, err := time.Parse("2006-01-02", s); err == nil {
			return t, nil
		}
		return time.Parse(time.RFC3339, s)
	}

	from, err := parseDate(fromStr)
	if err != nil {
		return time.Time{}, time.Time{}, fmt.Errorf("invalid offerDateFrom format: %v", err)
	}

	to, err := parseDate(toStr)
	if err != nil {
		return time.Time{}, time.Time{}, fmt.Errorf("invalid offerDateTo format: %v", err)
	}

	return from, to, nil
}

// parseOfferAmount strictly parses an offer amount. ok=false for
// non-numeric input (previously "abc" silently became a ₹0 offer).
func parseOfferAmount(val interface{}) (float64, bool) {
	switch v := val.(type) {
	case float64:
		return v, !math.IsNaN(v) && !math.IsInf(v, 0)
	case int:
		return float64(v), true
	case string:
		f, err := strconv.ParseFloat(strings.TrimSpace(v), 64)
		if err != nil || math.IsNaN(f) || math.IsInf(f, 0) {
			return 0, false
		}
		return f, true
	default:
		return 0, false
	}
}

func AdminCreateOffer(c *fiber.Ctx) error {
	var req AdminOfferRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if req.VillaName == "" || req.OfferDateFrom == "" || req.OfferDateTo == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Villa name, start date, and end date are required"})
	}

	from, to, err := parseOfferDates(req.OfferDateFrom, req.OfferDateTo)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}

	if to.Before(from) || to.Equal(from) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Offer end date must be after start date"})
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	title := req.Title
	if title == "" {
		title = "Special Offer"
	}

	amount, amountOK := parseOfferAmount(req.OfferAmount)
	if !amountOK || amount <= 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Offer amount must be a number greater than 0"})
	}
	var villaRow models.Villa
	if err := database.DB.Where("LOWER(name) = LOWER(?)", req.VillaName).First(&villaRow).Error; err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Villa not found"})
	}
	req.VillaName = villaRow.Name

	offer := models.Offer{
		VillaName:     req.VillaName,
		OfferAmount:   amount,
		OfferDateFrom: from,
		OfferDateTo:   to,
		IsActive:      isActive,
		Title:         title,
		Description:   req.Description,
	}
	if amount <= 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Offer amount must be greater than 0"})
	}

	if err := database.DB.Create(&offer).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to create offer"})
	}

	utils.RecordAudit(c, "offer.create", "offer", offer.ID.String(), fiber.Map{"villaName": offer.VillaName, "offerAmount": offer.OfferAmount})
	return c.JSON(fiber.Map{"success": true, "offer": offer})
}

func AdminGetAllOffers(c *fiber.Ctx) error {
	limit, offset, page := pagination(c)
	var total int64
	if err := database.DB.Model(&models.Offer{}).Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to count offers"})
	}
	var offers []models.Offer
	if err := database.DB.Order("created_at desc").Limit(limit).Offset(offset).Find(&offers).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch offers"})
	}
	return c.JSON(fiber.Map{"success": true, "offers": offers, "pagination": pageMeta(total, page, limit)})
}

func AdminGetOfferByID(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid offer ID"})
	}

	var offer models.Offer
	if err := database.DB.First(&offer, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Offer not found"})
	}

	return c.JSON(fiber.Map{"success": true, "offer": offer})
}

func AdminUpdateOffer(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid offer ID"})
	}

	var offer models.Offer
	if err := database.DB.First(&offer, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Offer not found"})
	}

	var req AdminOfferRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if req.VillaName != "" {
		var villaRow models.Villa
		if err := database.DB.Where("LOWER(name) = LOWER(?)", req.VillaName).First(&villaRow).Error; err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Villa not found"})
		}
		offer.VillaName = villaRow.Name
	}
	if req.OfferAmount != nil {
		amount, amountOK := parseOfferAmount(req.OfferAmount)
		if !amountOK || amount <= 0 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Offer amount must be a number greater than 0"})
		}
		offer.OfferAmount = amount
	}
	if req.OfferDateFrom != "" || req.OfferDateTo != "" {
		if req.OfferDateFrom == "" || req.OfferDateTo == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Both offer start and end dates are required"})
		}
		from, to, err := parseOfferDates(req.OfferDateFrom, req.OfferDateTo)
		if err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		}
		if !to.After(from) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Offer end date must be after start date"})
		}
		offer.OfferDateFrom = from
		offer.OfferDateTo = to
	}
	if req.Title != "" {
		offer.Title = req.Title
	}
	if req.Description != "" {
		offer.Description = req.Description
	}
	if req.IsActive != nil {
		offer.IsActive = *req.IsActive
	}

	offer.UpdatedAt = time.Now()
	if err := database.DB.Save(&offer).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to update offer"})
	}
	utils.RecordAudit(c, "offer.update", "offer", offer.ID.String(), fiber.Map{"villaName": offer.VillaName, "offerAmount": offer.OfferAmount, "isActive": offer.IsActive})

	return c.JSON(fiber.Map{"success": true, "offer": offer})
}

func AdminDeleteOffer(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid offer ID"})
	}

	result := database.DB.Delete(&models.Offer{}, "id = ?", id)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to delete offer"})
	}
	if result.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Offer not found"})
	}

	utils.RecordAudit(c, "offer.delete", "offer", idStr, nil)
	return c.JSON(fiber.Map{"success": true, "message": "Offer deleted successfully"})
}

func AdminToggleOfferStatus(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid offer ID"})
	}

	var offer models.Offer
	if err := database.DB.First(&offer, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Offer not found"})
	}

	offer.IsActive = !offer.IsActive
	offer.UpdatedAt = time.Now()

	if err := database.DB.Save(&offer).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to toggle offer status"})
	}

	utils.RecordAudit(c, "offer.toggle_status", "offer", offer.ID.String(), fiber.Map{"isActive": offer.IsActive})
	return c.JSON(fiber.Map{"success": true, "message": "Offer status toggled successfully", "offer": offer})
}
