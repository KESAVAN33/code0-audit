package controllers

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

// --- PUBLIC VILLA CONTROLLERS ---

func GetAllVillas(c *fiber.Ctx) error {
	var villas []models.Villa
	// Deterministic oldest-first order (clients re-sort as needed). The list
	// is returned once under "villas": duplicating it under "data" doubled
	// the payload for every consumer on every page load.
	if err := database.DB.Order("created_at ASC").Find(&villas).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch villas"})
	}
	return c.JSON(fiber.Map{"success": true, "villas": villas})
}

func GetVillaByID(c *fiber.Ctx) error {
	id := c.Params("id")
	villaId, err := ResolveVillaID(id)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}

	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}
	return c.JSON(fiber.Map{"success": true, "villa": villa, "data": villa})
}

func GetRoomByID(c *fiber.Ctx) error {
	id := c.Params("id")
	villaId, err := ResolveVillaID(id)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Room not found"})
	}

	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Room not found"})
	}
	return c.JSON(fiber.Map{"success": true, "room": villa, "villa": villa, "data": villa})
}

// --- ADMIN VILLA MANAGEMENT ---

func AdminCreateVilla(c *fiber.Ctx) error {
	var villa models.Villa
	if err := c.BodyParser(&villa); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if errMsg := validateVillaPayload(villa); errMsg != "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": errMsg})
	}

	// Never let the client preset the primary key of a new row.
	villa.ID = uuid.Nil
	villa.CreatedAt = time.Time{}
	villa.UpdatedAt = time.Time{}

	if err := database.DB.Create(&villa).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to create villa"})
	}

	utils.RecordAudit(c, "villa.create", "villa", villa.ID.String(), fiber.Map{"name": villa.Name, "price": villa.Price})
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"success": true, "villa": villa})
}

func AdminUpdateVilla(c *fiber.Ctx) error {
	id := c.Params("id")
	villaId, err := ResolveVillaID(id)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid villa ID"})
	}

	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Villa not found"})
	}

	var payload models.Villa
	if err := c.BodyParser(&payload); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	// The path key owns the row's identity; a body id must not retarget the write
	// and a body createdAt must not zero the column.
	payload.ID = villa.ID
	payload.CreatedAt = villa.CreatedAt
	payload.UpdatedAt = time.Now()
	// Wholesale payloads must not blank identity fields the form did not send.
	if strings.TrimSpace(payload.Name) == "" {
		payload.Name = villa.Name
	}
	if payload.Rating == 0 {
		payload.Rating = villa.Rating
	}
	if errMsg := validateVillaPayload(payload); errMsg != "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": errMsg})
	}
	villa = payload

	if err := database.DB.Save(&villa).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to update villa"})
	}
	utils.RecordAudit(c, "villa.update", "villa", villa.ID.String(), fiber.Map{"name": villa.Name, "price": villa.Price})
	return c.JSON(fiber.Map{"success": true, "villa": villa})
}

func AdminDeleteVilla(c *fiber.Ctx) error {
	id := c.Params("id")
	villaId, err := ResolveVillaID(id)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid villa ID"})
	}

	var bookingCount int64
	if err := database.DB.Model(&models.Booking{}).Where("villa_id = ?", villaId).Count(&bookingCount).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to check villa booking history"})
	}
	if bookingCount > 0 {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "Villa cannot be deleted while booking history exists", "bookingCount": bookingCount})
	}

	err = database.DB.Transaction(func(tx *gorm.DB) error {
		// Booking history is intentionally never deleted by this operation.
		var bookingIDs []uuid.UUID
		tx.Model(&models.Booking{}).Where("villa_id = ?", villaId).Pluck("id", &bookingIDs)

		if len(bookingIDs) > 0 {
			if err := tx.Where("booking_id IN ?", bookingIDs).Delete(&models.CancelRequest{}).Error; err != nil {
				return err
			}
		}

		// Delete related child records
		if err := tx.Where("villa_id = ?", villaId).Delete(&models.BlockedDate{}).Error; err != nil {
			return err
		}
		if err := tx.Where("villa_id = ?", villaId).Delete(&models.VillaInfo{}).Error; err != nil {
			return err
		}
		if err := tx.Where("villa_id = ?", villaId).Delete(&models.Review{}).Error; err != nil {
			return err
		}
		if err := tx.Where("villa_id = ?", villaId).Delete(&models.Favorite{}).Error; err != nil {
			return err
		}
		if err := tx.Where("villa_id = ?", villaId).Delete(&models.BookingLock{}).Error; err != nil {
			return err
		}
		if err := tx.Where("id = ?", villaId).Delete(&models.Villa{}).Error; err != nil {
			return err
		}
		return nil
	})

	if err != nil {
		log.Printf("[ADMIN] failed to delete villa %s: %v", id, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to delete villa"})
	}
	utils.RecordAudit(c, "villa.delete", "villa", villaId.String(), nil)
	return c.JSON(fiber.Map{"success": true, "message": "Villa deleted successfully"})
}

func AdminGetVillaImages(c *fiber.Ctx) error {
	villaName := decodedParam(c, "villaName")
	villaId, err := ResolveVillaID(villaName)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}

	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}

	return c.JSON(fiber.Map{"success": true, "images": villa.Images, "mainImage": villa.MainImage})
}

func AdminUpdateVillaImages(c *fiber.Ctx) error {
	type UpdateImagesRequest struct {
		VillaID   string      `json:"villaId"`
		VillaName string      `json:"villaName"`
		Images    interface{} `json:"images"`
		MainImage string      `json:"mainImage"`
	}

	var req UpdateImagesRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	target := req.VillaID
	if target == "" {
		target = req.VillaName
	}
	villaId, err := ResolveVillaID(target)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid villa ID or name"})
	}

	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}

	images, cover, setImages, errMsg := normalizeVillaImageUpdate(req.Images, req.MainImage, villa)
	if errMsg != "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": errMsg, "code": "INVALID_IMAGES"})
	}
	if setImages {
		imgBytes, _ := json.Marshal(images)
		villa.Images = datatypes.JSON(imgBytes)
	}
	if cover != "" {
		villa.MainImage = cover
	}

	if err := database.DB.Save(&villa).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to update villa images"})
	}
	utils.RecordAudit(c, "villa.images_update", "villa", villa.ID.String(), fiber.Map{"imageCount": len(images), "coverSet": cover != ""})

	return c.JSON(fiber.Map{"success": true, "villa": villa})
}

// --- ADMIN BOOKING MANAGEMENT ---

// escapeLikePattern neuters LIKE wildcards in user search text so %, _ and
// backslash in a query match literally instead of widening the search.
func escapeLikePattern(s string) string {
	r := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return r.Replace(s)
}

// adminSortOrder maps a client sort field through an allowlist to a fixed
// column (never interpolates raw user input into ORDER BY).
func adminSortOrder(c *fiber.Ctx, allowed map[string]string, fallback string) string {
	col, ok := allowed[c.Query("sort")]
	if !ok {
		col = fallback
	}
	dir := "desc"
	if c.Query("dir") == "asc" {
		dir = "asc"
	}
	return col + " " + dir
}

func AdminGetAllBookings(c *fiber.Ctx) error {
	limit, offset, page := pagination(c)
	query := database.DB.Model(&models.Booking{})
	if st := c.Query("status"); st != "" {
		query = query.Where("status = ?", st)
	}
	if q := strings.TrimSpace(c.Query("search")); q != "" {
		like := "%" + escapeLikePattern(q) + "%"
		query = query.Where("villa_name ILIKE ? OR guest_name ILIKE ? OR email ILIKE ?", like, like, like)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to count bookings"})
	}
	var bookings []models.Booking
	order := adminSortOrder(c, map[string]string{
		"checkIn": "check_in", "createdAt": "created_at", "totalAmount": "total_amount",
		"villaName": "villa_name", "guestName": "guest_name",
	}, "created_at")
	if err := query.Order(order).Limit(limit).Offset(offset).Find(&bookings).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch bookings"})
	}
	// Attach each villa's location (one batched lookup) so the admin details
	// panel never renders a blank/guessed location.
	locByVilla := map[string]string{}
	if len(bookings) > 0 {
		seenVilla := map[uuid.UUID]bool{}
		villaIDs := make([]uuid.UUID, 0, len(bookings))
		for _, b := range bookings {
			if !seenVilla[b.VillaID] {
				seenVilla[b.VillaID] = true
				villaIDs = append(villaIDs, b.VillaID)
			}
		}
		var villas []models.Villa
		database.DB.Select("id", "location").Where("id IN ?", villaIDs).Find(&villas)
		for _, v := range villas {
			locByVilla[v.ID.String()] = v.Location
		}
	}
	enriched := make([]map[string]interface{}, 0, len(bookings))
	for _, b := range bookings {
		enriched = append(enriched, stripPaymentSecrets(enrichBookingJSON(b, locByVilla[b.VillaID.String()], nil)))
	}
	return c.JSON(fiber.Map{"success": true, "bookings": enriched, "pagination": pageMeta(total, page, limit)})
}

func AdminUpdateBookingStatus(c *fiber.Ctx) error {
	id := c.Params("id")
	bookingId, err := uuid.Parse(id)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid booking ID"})
	}

	type StatusRequest struct {
		Status        string `json:"status"`
		PaymentStatus string `json:"paymentStatus"`
	}

	var req StatusRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	// Availability is decided by status, so an unrecognised value written here
	// (a typo, "Confirmed", a status the app never uses) would make an occupied
	// villa look free and get sold twice. Only known values are accepted.
	knownBookingStatuses := map[string]bool{
		statusPending: true, statusConfirmed: true, statusCancelled: true, statusCompleted: true,
	}
	knownPaymentStatuses := map[string]bool{
		"pending": true, "paid": true, "failed": true, "refunded": true,
		"refund_due": true, "refund_processing": true,
	}

	if req.Status != "" && !knownBookingStatuses[req.Status] {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Unknown booking status. Use pending, confirmed, cancelled or completed.",
		})
	}
	if req.PaymentStatus != "" && !knownPaymentStatuses[req.PaymentStatus] {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Unknown payment status. Use pending, paid, failed, refunded, refund_due or refund_processing.",
		})
	}

	var booking models.Booking
	if err := database.DB.Where("id = ?", bookingId).First(&booking).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Booking not found"})
	}

	if req.Status == "" && req.PaymentStatus == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Nothing to update: status or paymentStatus is required"})
	}
	if req.Status != "" {
		booking.Status = req.Status
		if req.Status == statusCancelled {
			now := time.Now()
			booking.CancelledAt = &now
			if booking.CancelReason == "" {
				booking.CancelReason = "Cancelled by Administrator"
			}
		}
	}
	if req.PaymentStatus != "" {
		booking.PaymentStatus = req.PaymentStatus
		booking.IsPaid = req.PaymentStatus == "paid"
	}

	if err := database.DB.Save(&booking).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to update booking"})
	}

	utils.RecordAudit(c, "booking.status_update", "booking", booking.ID.String(), fiber.Map{"status": req.Status, "paymentStatus": req.PaymentStatus})
	return c.JSON(fiber.Map{"success": true, "booking": booking})
}

// --- ADMIN USER MANAGEMENT ---

func AdminGetAllUsers(c *fiber.Ctx) error {
	limit, offset, page := pagination(c)
	query := database.DB.Model(&models.User{})
	if c.Query("phoneOnly") == "true" {
		query = query.Where("phone_number IS NOT NULL AND phone_number <> ''")
	}
	if q := strings.TrimSpace(c.Query("search")); q != "" {
		like := "%" + escapeLikePattern(q) + "%"
		query = query.Where("name ILIKE ? OR email ILIKE ?", like, like)
	}
	if r := c.Query("role"); r == "user" || r == "admin" {
		query = query.Where("role = ?", r)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to count users"})
	}
	var users []models.User
	if err := query.Order(adminSortOrder(c, map[string]string{"createdAt": "created_at", "name": "name"}, "created_at")).Limit(limit).Offset(offset).Find(&users).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch users"})
	}
	return c.JSON(fiber.Map{"success": true, "users": users, "pagination": pageMeta(total, page, limit)})
}

func AdminCreateUser(c *fiber.Ctx) error {
	type CreateUserRequest struct {
		Name        string `json:"name"`
		Email       string `json:"email"`
		Password    string `json:"password"`
		Role        string `json:"role"`
		PhoneNumber string `json:"phoneNumber"`
		Address     string `json:"address"`
		IsVerified  bool   `json:"isVerified"`
		IsActive    *bool  `json:"isActive"`
	}

	var req CreateUserRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if req.Email == "" || req.Name == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Name and Email are required"})
	}
	if !validEmailAddress(req.Email) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid email address"})
	}
	if req.Role != "" && req.Role != "user" && req.Role != "admin" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Role must be user or admin"})
	}
	req.Email = normalizeEmail(req.Email)
	var existingUser models.User
	if err := database.DB.Where("email = ?", req.Email).First(&existingUser).Error; err == nil {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "An account with this email already exists"})
	}

	if req.Role == "" {
		req.Role = "user"
	}

	var passwordHash *string
	if req.Password != "" {
		if len(req.Password) < 8 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Password must be at least 8 characters"})
		}
		hashed, err := utils.HashPassword(req.Password)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to secure password"})
		}
		passwordHash = &hashed
	}

	var phone *string
	if req.PhoneNumber != "" {
		phone = &req.PhoneNumber
	}

	var addr *string
	if req.Address != "" {
		addr = &req.Address
	}

	user := models.User{
		Name:         req.Name,
		Email:        &req.Email,
		PasswordHash: passwordHash,
		Role:         req.Role,
		PhoneNumber:  phone,
		Address:      addr,
		IsVerified:   req.IsVerified,
		IsActive:     boolOrTrue(req.IsActive),
	}

	if err := database.DB.Create(&user).Error; err != nil {
		log.Printf("[ADMIN] failed to create user %s: %v", req.Email, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to create user"})
	}

	// GORM omits zero-value bool fields on INSERT (DB default true would win),
	// so an explicitly inactive account needs a follow-up column update.
	if req.IsActive != nil && !*req.IsActive {
		database.DB.Model(&user).Update("is_active", false)
		user.IsActive = false
	}
	utils.RecordAudit(c, "user.create", "user", user.ID.String(), fiber.Map{"role": user.Role, "isActive": user.IsActive})
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"user":    user,
		"_id":     user.ID.String(),
		"id":      user.ID.String(),
	})
}

func AdminUpdateUser(c *fiber.Ctx) error {
	id := c.Params("id")
	userId, err := uuid.Parse(id)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	type UpdateUserRequest struct {
		Name        string `json:"name"`
		Email       string `json:"email"`
		Password    string `json:"password"`
		Role        string `json:"role"`
		PhoneNumber string `json:"phoneNumber"`
		Address     string `json:"address"`
		IsVerified  *bool  `json:"isVerified"`
		IsActive    *bool  `json:"isActive"`
	}

	var req UpdateUserRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	// Self-protection: an admin must not deactivate their own account.
	// Only an explicit isActive=false is blocked; fail open if the caller
	// identity is unavailable/unparseable (existing behavior).
	if req.IsActive != nil && !*req.IsActive {
		if callerIDStr, ok := c.Locals("userId").(string); ok {
			if callerID, err := uuid.Parse(callerIDStr); err == nil && callerID == userId {
				return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "You cannot deactivate your own account"})
			}
		}
	}

	var user models.User
	if err := database.DB.First(&user, "id = ?", userId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "User not found"})
	}

	// Protected admin accounts cannot be demoted, deactivated, renamed to a
	// different email, or have their password reset through the admin panel.
	// Matches the delete protection; UI also hides these row actions.
	if user.Email != nil && protectedAdminEmails()[strings.ToLower(strings.TrimSpace(*user.Email))] {
		if req.IsActive != nil && !*req.IsActive {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "Cannot deactivate a protected admin account"})
		}
		if req.Role != "" && req.Role != "admin" {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "Cannot change the role of a protected admin account"})
		}
		if req.Email != "" && !strings.EqualFold(strings.TrimSpace(req.Email), strings.TrimSpace(*user.Email)) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "Cannot change the email of a protected admin account"})
		}
		if req.Password != "" {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "Cannot reset the password of a protected admin account"})
		}
	}

	if req.Name != "" {
		user.Name = req.Name
	}
	if req.Email != "" {
		req.Email = normalizeEmail(req.Email)
		if !validEmailAddress(req.Email) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid email address"})
		}
		var dupUser models.User
		if err := database.DB.Where("email = ? AND id <> ?", req.Email, userId).First(&dupUser).Error; err == nil {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "An account with this email already exists"})
		}
		user.Email = &req.Email
	}
	if req.Role != "" {
		if req.Role != "user" && req.Role != "admin" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Role must be user or admin"})
		}
		user.Role = req.Role
	}
	if req.PhoneNumber != "" {
		user.PhoneNumber = &req.PhoneNumber
	}
	if req.Address != "" {
		user.Address = &req.Address
	}
	if req.IsVerified != nil {
		user.IsVerified = *req.IsVerified
	}
	if req.IsActive != nil {
		user.IsActive = *req.IsActive
	}
	if req.Password != "" {
		if len(req.Password) < 8 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Password must be at least 8 characters"})
		}
		hashed, err := utils.HashPassword(req.Password)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to secure password"})
		}
		user.PasswordHash = &hashed
	}

	if err := database.DB.Save(&user).Error; err != nil {
		log.Printf("[ADMIN] failed to update user %s: %v", id, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to update user"})
	}

	utils.RecordAudit(c, "user.update", "user", user.ID.String(), fiber.Map{"email": user.Email, "role": user.Role})
	return c.JSON(fiber.Map{
		"success": true,
		"message": "User updated successfully",
		"user":    user,
	})
}

func AdminDeleteUser(c *fiber.Ctx) error {
	id := c.Params("id")
	userId, err := uuid.Parse(id)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	// Self-protection: an admin must not delete their own account.
	// Fail open if the caller identity is unavailable/unparseable.
	if callerIDStr, ok := c.Locals("userId").(string); ok {
		if callerID, err := uuid.Parse(callerIDStr); err == nil && callerID == userId {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "You cannot delete your own account"})
		}
	}

	// Prevent deleting protected admin accounts. The list comes from an env var
	// (comma-separated) so it is not hardcoded in source; it falls back to the
	// original protected accounts for safety if the variable is unset.
	// Prevent deleting main admin accounts
	var user models.User
	if err := database.DB.First(&user, "id = ?", userId).Error; err == nil {
		protected := protectedAdminEmails()
		if user.Email != nil && protected[*user.Email] {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "Cannot delete protected admin account"})
		}
	} else {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "User not found"})
	}

	var bookingCount int64
	if err := database.DB.Model(&models.Booking{}).Where("user_id = ?", userId).Count(&bookingCount).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to check user booking history"})
	}
	if bookingCount > 0 {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "User cannot be deleted while booking history exists", "bookingCount": bookingCount})
	}

	err = database.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", userId).Delete(&models.Favorite{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", userId).Delete(&models.CancelRequest{}).Error; err != nil {
			return err
		}
		if user.Email != nil && *user.Email != "" {
			_ = tx.Where("email = ?", *user.Email).Delete(&models.OTP{}).Error
		}
		if err := tx.Where("id = ?", userId).Delete(&models.User{}).Error; err != nil {
			return err
		}
		return nil
	})

	if err != nil {
		log.Printf("[ADMIN] failed to delete user %s: %v", id, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to delete user"})
	}

	utils.RecordAudit(c, "user.delete", "user", user.ID.String(), fiber.Map{"email": user.Email, "role": user.Role})
	return c.JSON(fiber.Map{"success": true, "message": "User deleted successfully"})
}

// protectedAdminEmails returns the set of admin emails that must never be
// deleted. Configured via PROTECTED_ADMIN_EMAILS (comma-separated); falls back
// to the original hardcoded accounts so protection is never silently dropped.
func protectedAdminEmails() map[string]bool {
	set := map[string]bool{
		"r@gmail.com":                     true,
		"luxorholidayhomestays@gmail.com": true,
	}
	raw := os.Getenv("PROTECTED_ADMIN_EMAILS")
	if raw == "" {
		return set
	}
	for _, part := range strings.Split(raw, ",") {
		if email := strings.ToLower(strings.TrimSpace(part)); email != "" {
			set[email] = true
		}
	}
	return set
}

// ResolveVillaID resolves a villa ID or slug to a valid UUID
func ResolveVillaID(idOrSlug string) (uuid.UUID, error) {
	parsedUUID, err := uuid.Parse(idOrSlug)
	if err == nil {
		return parsedUUID, nil
	}

	var villa models.Villa
	slugMap := map[string]string{
		"empire-anand-villa":       "Empire Anand Villa Samudra",
		"amrith-palace":            "Amrith Palace",
		"east-coast-villa":         "East Coast Villa",
		"ram-water-villa":          "Ram Water Villa",
		"lavish-villa-1":           "Lavish Villa I",
		"lavish-villa-2":           "Lavish Villa II",
		"lavish-villa-3":           "Lavish Villa III",
		"hermes-villa-4bhk":        "Hermes Villa 4Bhk",
		"ram-new-water-villa-5bhk": "Ram New Water Villa 5Bhk",
		"rooftop-villa-2bhk":       "Rooftop Villa 2Bhk",
		"opal-villa":               "Opal Villa",
	}

	targetName, exists := slugMap[idOrSlug]
	if exists {
		if err := database.DB.Where("name = ?", targetName).First(&villa).Error; err == nil {
			return villa.ID, nil
		}
	}

	// Escape LIKE metacharacters first: input containing % or _ must not be able to
	// match every villa, which would make First() return an arbitrary row.
	escaped := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(idOrSlug)
	searchQuery := "%" + strings.ReplaceAll(escaped, "-", "%") + "%"
	if err := database.DB.Where("name ILIKE ?", searchQuery).First(&villa).Error; err == nil {
		return villa.ID, nil
	}

	// Try checking if it's the exact name but with spaces instead of hyphens
	searchName := strings.ReplaceAll(escaped, "-", " ")
	if err := database.DB.Where("name ILIKE ?", searchName).First(&villa).Error; err == nil {
		return villa.ID, nil
	}

	return uuid.Nil, fmt.Errorf("villa not found by ID or slug: %s", idOrSlug)
}

// --- ADMIN AUDIT LOGS ---

func AdminGetAuditLogs(c *fiber.Ctx) error {
	limit, offset, page := pagination(c)
	query := database.DB.Model(&models.AuditLog{})
	if e := c.Query("entity"); e != "" {
		query = query.Where("entity = ?", e)
	}
	if a := c.Query("action"); a != "" {
		query = query.Where("action = ?", a)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to count audit logs"})
	}
	var logs []models.AuditLog
	if err := query.Order("created_at desc, id desc").Limit(limit).Offset(offset).Find(&logs).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch audit logs"})
	}
	return c.JSON(fiber.Map{"success": true, "auditLogs": logs, "pagination": pageMeta(total, page, limit)})
}
