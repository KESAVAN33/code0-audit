package controllers

import (
	"strings"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

// Review authors are shown publicly. Accounts that never set a display name
// default to their email address, so never publish anything that looks like
// an email; fall back to a neutral label instead.
func publicReviewAuthor(author string) string {
	a := strings.TrimSpace(author)
	if a == "" || strings.Contains(a, "@") {
		return "Guest"
	}
	return a
}

func maskReviewAuthors(reviews []models.Review) {
	for i := range reviews {
		reviews[i].Author = publicReviewAuthor(reviews[i].Author)
	}
}

func GetAllReviews(c *fiber.Ctx) error {
	// Optional villa filter (?villaId= or ?villaName=) for the detail page.
	villaFilter := database.DB.Model(&models.Review{})
	if vidStr := c.Query("villaId"); vidStr != "" {
		if vid, err := ResolveVillaID(vidStr); err == nil {
			villaFilter = villaFilter.Where("villa_id = ?", vid)
		}
	} else if vn := c.Query("villaName"); vn != "" {
		if vid, err := ResolveVillaID(vn); err == nil {
			villaFilter = villaFilter.Where("villa_id = ?", vid)
		}
	}
	// Opt-in pagination: with page/pageSize params, return one page + meta;
	// without params, return everything (back-compat for the reviews page).
	if c.Query("page") != "" || c.Query("pageSize") != "" {
		limit, offset, page := pagination(c)
		var total int64
		if err := villaFilter.Count(&total).Error; err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to count reviews"})
		}
		var reviews []models.Review
		if err := villaFilter.Order("created_at desc").Limit(limit).Offset(offset).Find(&reviews).Error; err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch reviews"})
		}
		maskReviewAuthors(reviews)
		return c.JSON(fiber.Map{"success": true, "reviews": reviews, "data": reviews, "pagination": pageMeta(total, page, limit)})
	}

	var reviews []models.Review
	if err := villaFilter.Order("created_at desc").Find(&reviews).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch reviews"})
	}
	maskReviewAuthors(reviews)

	return c.JSON(fiber.Map{"success": true, "reviews": reviews, "data": reviews})
}

func CreateReview(c *fiber.Ctx) error {
	type ReviewInput struct {
		VillaID   string `json:"villaId"`
		VillaName string `json:"villaName"`
		Author    string `json:"author"`
		Rating    int    `json:"rating"`
		Comment   string `json:"comment"`
		Location  string `json:"location"`
	}

	var req ReviewInput
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	if req.Comment == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Comment is required"})
	}

	if req.Rating < 1 || req.Rating > 5 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Rating must be between 1 and 5"})
	}

	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": "Unauthorized"})
	}
	userId, err := uuid.Parse(userIdStr)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": "Invalid session"})
	}

	// Accept either an id or a villa name: the guest-facing form only knows the
	// name, and ResolveVillaID handles slugs and names.
	villaRef := req.VillaID
	if villaRef == "" {
		villaRef = req.VillaName
	}
	if villaRef == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Villa is required"})
	}
	villaId, err := ResolveVillaID(villaRef)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}

	// Only someone with a real, non-cancelled booking may review a villa. Note the
	// "completed" status is never written anywhere in the backend, so gating on it
	// would reject every review.
	var stayed int64
	if err := database.DB.Model(&models.Booking{}).
		Where("user_id = ? AND villa_id = ? AND status <> ?", userId, villaId, "cancelled").
		Count(&stayed).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to verify stay"})
	}
	if stayed == 0 {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "You can only review a villa you have booked"})
	}

	// One review per guest per villa.
	var existing int64
	if err := database.DB.Model(&models.Review{}).
		Where("user_id = ? AND villa_id = ?", userId, villaId).
		Count(&existing).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to check existing review"})
	}
	if existing > 0 {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"success": false, "error": "You have already reviewed this villa"})
	}

	// The author name comes from the session, not from the request body.
	// Default accounts are named after their email address, so mask that case.
	author := "Guest"
	var user models.User
	if database.DB.Select("name, email").First(&user, "id = ?", userId).Error == nil && user.Name != "" {
		name := strings.TrimSpace(user.Name)
		email := ""
		if user.Email != nil {
			email = strings.TrimSpace(*user.Email)
		}
		if name != "" && !strings.Contains(name, "@") && !strings.EqualFold(name, email) {
			author = name
		}
	}

	var resolvedVilla models.Villa
	resolvedVillaName := req.VillaName
	if err := database.DB.Select("name").First(&resolvedVilla, "id = ?", villaId).Error; err == nil && resolvedVilla.Name != "" {
		resolvedVillaName = resolvedVilla.Name
	}
	review := models.Review{
		UserID:    &userId,
		VillaID:   &villaId,
		VillaName: resolvedVillaName,
		Author:    author,
		Rating:    req.Rating,
		Comment:   req.Comment,
		Location:  req.Location,
		CreatedAt: time.Now(),
	}

	tx := database.DB.Begin()
	if err := tx.Create(&review).Error; err != nil {
		tx.Rollback()
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to create review"})
	}
	var average float64
	if err := tx.Model(&models.Review{}).Where("villa_id = ?", villaId).Select("COALESCE(AVG(rating), 0)").Scan(&average).Error; err != nil {
		tx.Rollback()
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to update villa rating"})
	}
	if err := tx.Model(&models.Villa{}).Where("id = ?", villaId).Update("rating", average).Error; err != nil {
		tx.Rollback()
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to update villa rating"})
	}
	if err := tx.Commit().Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to save review"})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"success": true, "review": review})
}
