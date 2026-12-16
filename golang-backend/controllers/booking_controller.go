package controllers

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"strings"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type CreateBookingRequest struct {
	VillaID             string      `json:"villaId"`
	RoomID              string      `json:"roomId"`
	HotelID             string      `json:"hotelId"`
	CheckIn             string      `json:"checkIn"`
	CheckInDate         string      `json:"checkInDate"`
	CheckOut            string      `json:"checkOut"`
	CheckOutDate        string      `json:"checkOutDate"`
	Guests              int         `json:"guests"`
	Infants             int         `json:"infants"`
	TotalDays           int         `json:"totalDays"`
	TotalAmount         float64     `json:"totalAmount"`
	TotalPrice          float64     `json:"totalPrice"`
	Email               string      `json:"email"`
	UserEmail           string      `json:"userEmail"`
	GuestName           string      `json:"guestName"`
	UserName            string      `json:"userName"`
	Phone               string      `json:"phone"`
	CheckInTime         string      `json:"checkInTime"`
	CheckOutTime        string      `json:"checkOutTime"`
	PaymentMethod       string      `json:"paymentMethod"`
	PaymentID           string      `json:"paymentId"`
	Notes               string      `json:"notes"`
	IsPaid              bool        `json:"isPaid"`
	Package             string      `json:"package"`
	IncludeHorizonSuite bool        `json:"includeHorizonSuite"`
	UserDetails         interface{} `json:"userDetails"`
	Address             interface{} `json:"address"`
}

// bookingAddress is the structured guest address stored per booking inside
// UserDetails["address"], so the guest and invoice/admin views can show the
// exact address supplied for that booking (not the profile's current one).
type bookingAddress struct {
	Street  string `json:"street"`
	City    string `json:"city"`
	State   string `json:"state"`
	Country string `json:"country"`
	ZipCode string `json:"zipCode"`
}

func trimField(s string, max int) string {
	s = strings.TrimSpace(s)
	if len(s) > max {
		s = strings.TrimSpace(s[:max])
	}
	return s
}

// normalizeBookingAddress accepts a JSON object (or a JSON string of one) and
// returns a cleaned address, or nil when nothing usable was supplied.
func normalizeBookingAddress(raw interface{}) *bookingAddress {
	if raw == nil {
		return nil
	}
	var addr bookingAddress
	switch v := raw.(type) {
	case map[string]interface{}:
		b, err := json.Marshal(v)
		if err != nil {
			return nil
		}
		if err := json.Unmarshal(b, &addr); err != nil {
			return nil
		}
	case string:
		if strings.TrimSpace(v) == "" {
			return nil
		}
		if err := json.Unmarshal([]byte(v), &addr); err != nil {
			// Plain-text address (legacy profile format): keep it as street.
			addr.Street = v
		}
	default:
		b, err := json.Marshal(v)
		if err != nil {
			return nil
		}
		if err := json.Unmarshal(b, &addr); err != nil {
			return nil
		}
	}
	addr.Street = trimField(addr.Street, 200)
	addr.City = trimField(addr.City, 100)
	addr.State = trimField(addr.State, 100)
	addr.Country = trimField(addr.Country, 100)
	addr.ZipCode = trimField(addr.ZipCode, 20)
	if addr == (bookingAddress{}) {
		return nil
	}
	return &addr
}

// addressFromRequest resolves the address from the top-level `address` field
// or from `userDetails.address`, whichever the client sent.
func addressFromRequest(reqAddress, userDetails interface{}) *bookingAddress {
	if addr := normalizeBookingAddress(reqAddress); addr != nil {
		return addr
	}
	if m, ok := userDetails.(map[string]interface{}); ok {
		return normalizeBookingAddress(m["address"])
	}
	return nil
}

type CancelBookingRequest struct {
	Reason string `json:"reason"`
}

// ServiceFeeRate and GstRate are applied server-side so the amount shown to the
// guest, the Razorpay order, the receipt and the GST invoice all agree.
const (
	ServiceFeeRate = 0.05
	GstRate        = 0.18
)

// NightPrice is one night of a stay, used for the quoted breakdown.
type NightPrice struct {
	Date      string  `json:"date"`
	Price     float64 `json:"price"`
	IsWeekend bool    `json:"isWeekend"`
}

// PriceBreakdown is the authoritative cost of a stay.
type PriceBreakdown struct {
	Base                float64      `json:"base"`
	ServiceFee          float64      `json:"serviceFee"`
	GstAmount           float64      `json:"gstAmount"`
	Total               float64      `json:"total"`
	Nights              int          `json:"nights"`
	PerNight            []NightPrice `json:"perNight"`
	DiscountRate        float64      `json:"discountRate,omitempty"`
	DiscountAmount      float64      `json:"discountAmount,omitempty"`
	OfferDiscountAmount float64      `json:"offerDiscountAmount,omitempty"`
	OfferApplied        bool         `json:"offerApplied,omitempty"`
	RequiresApproval    bool         `json:"requiresApproval,omitempty"`
	CustomQuote         bool         `json:"customQuote,omitempty"`
}

func roundMoney(v float64) float64 {
	return math.Round(v*100) / 100
}

type PriceOptions struct {
	Package             string `json:"package,omitempty"`
	IncludeHorizonSuite bool   `json:"includeHorizonSuite,omitempty"`
}

func opalStayError(villa models.Villa, checkIn, checkOut time.Time) string {
	return OpalStayValidate(villa, checkIn, checkOut, PriceOptions{})
}

func OpalStayValidate(villa models.Villa, checkIn, checkOut time.Time, opts PriceOptions) string {
	if !strings.EqualFold(strings.TrimSpace(villa.Name), "Opal Villa") {
		return ""
	}
	nights := int(checkOut.Sub(checkIn).Hours() / 24)
	if nights < 2 {
		return "Opal Villa requires a minimum stay of 2 nights"
	}
	pkg := strings.ToLower(strings.TrimSpace(opts.Package))
	if pkg == "midweek_family" && nights < 3 {
		return "Midweek Family Stay requires a minimum stay of 3 nights"
	}
	if nights >= 28 {
		return "Stays of 28 nights or longer require a custom quotation"
	}
	if nights >= 14 {
		return "Stays of 14 nights or longer require manual approval before booking"
	}

	// Midweek packages are strictly valid only for Monday-Thursday (or Sunday-Thursday for family)
	if pkg == "midweek_couple_regular" || pkg == "midweek_couple_horizon" {
		for cur := checkIn; cur.Before(checkOut); cur = cur.AddDate(0, 0, 1) {
			wd := cur.Weekday()
			if wd == time.Friday || wd == time.Saturday || wd == time.Sunday {
				return "Midweek Couple's Retreat is available for Monday to Thursday stays only (no weekend nights)"
			}
		}
	} else if pkg == "midweek_family" {
		for cur := checkIn; cur.Before(checkOut); cur = cur.AddDate(0, 0, 1) {
			wd := cur.Weekday()
			if wd == time.Friday || wd == time.Saturday {
				return "Midweek Family Stay is available for Sunday to Thursday stays only (no Friday or Saturday nights)"
			}
		}
	}

	return ""
}

// PriceBooking computes the full cost of a stay with optional package and suite options.
func PriceBooking(villa models.Villa, checkIn, checkOut time.Time, options ...PriceOptions) PriceBreakdown {
	var opts PriceOptions
	if len(options) > 0 {
		opts = options[0]
	}

	isOpal := strings.EqualFold(strings.TrimSpace(villa.Name), "Opal Villa")
	weekdayPrice := villa.WeekdayPrice
	if weekdayPrice <= 0 {
		weekdayPrice = villa.Price
	}
	weekendPrice := villa.WeekendPrice
	if weekendPrice <= 0 {
		weekendPrice = villa.Price
	}

	breakdown := PriceBreakdown{PerNight: []NightPrice{}}
	if !checkOut.After(checkIn) {
		return breakdown
	}

	pkg := strings.ToLower(strings.TrimSpace(opts.Package))
	hasHorizon := opts.IncludeHorizonSuite || pkg == "villa_horizon_suite" || pkg == "midweek_couple_horizon"
	isPromoPackage := pkg == "midweek_couple_regular" || pkg == "midweek_couple_horizon" || pkg == "midweek_family"

	// Active offers for this villa, loaded once. Semantics (matching the
	// storefront): offer_amount is the final discounted nightly price, never
	// a price increase. Skipped when DB is unavailable (unit tests).
	type offerWindow struct {
		from, to time.Time
		amount   float64
	}
	var offerWindows []offerWindow
	if database.DB != nil && villa.Name != "" {
		var rows []models.Offer
		if err := database.DB.Where("villa_name = ? AND is_active = ? AND offer_amount > 0", villa.Name, true).Find(&rows).Error; err == nil {
			for _, o := range rows {
				offerWindows = append(offerWindows, offerWindow{from: o.OfferDateFrom, to: o.OfferDateTo, amount: o.OfferAmount})
			}
		}
	}

	for cur := checkIn; cur.Before(checkOut); cur = cur.AddDate(0, 0, 1) {
		isWeekend := cur.Weekday() == time.Saturday || cur.Weekday() == time.Sunday
		nightPrice := weekdayPrice
		if isOpal {
			switch pkg {
			case "midweek_couple_regular":
				nightPrice = 35000
			case "midweek_couple_horizon":
				nightPrice = 60000 // 35,000 + 25,000
			case "midweek_family":
				nightPrice = 35000
			default:
				switch cur.Weekday() {
				case time.Friday, time.Sunday:
					nightPrice = 45000
				case time.Saturday:
					nightPrice = 65000
				default:
					nightPrice = 40000
				}
				if hasHorizon {
					nightPrice += 25000
				}
			}
		} else if isWeekend {
			nightPrice = weekendPrice
		}
		if len(offerWindows) > 0 && !isPromoPackage {
			best := math.Inf(1)
			for _, o := range offerWindows {
				if (cur.Equal(o.from) || cur.After(o.from)) && (cur.Before(o.to) || cur.Equal(o.to)) && o.amount < best {
					best = o.amount
				}
			}
			if !math.IsInf(best, 1) {
				if isOpal && hasHorizon {
					if stripped := nightPrice - 25000; best < stripped {
						breakdown.OfferDiscountAmount += stripped - best
						nightPrice = best + 25000
						breakdown.OfferApplied = true
					}
				} else if best < nightPrice {
					breakdown.OfferDiscountAmount += nightPrice - best
					nightPrice = best
					breakdown.OfferApplied = true
				}
			}
		}
		breakdown.Nights++
		breakdown.Base += nightPrice
		breakdown.PerNight = append(breakdown.PerNight, NightPrice{
			Date:      cur.Format("2006-01-02"),
			Price:     roundMoney(nightPrice),
			IsWeekend: isWeekend,
		})
	}

	if breakdown.Nights == 0 {
		return breakdown
	}
	if isOpal {
		switch {
		case breakdown.Nights >= 28:
			breakdown.CustomQuote = true
		case breakdown.Nights >= 14:
			breakdown.RequiresApproval = true
		}

		// Length-of-stay discount applies ONLY to standard villa accommodation.
		// Promotional packages (couple/family) and Horizon suite do NOT receive length-of-stay discounts.
		isPromoPackage := pkg == "midweek_couple_regular" || pkg == "midweek_couple_horizon" || pkg == "midweek_family"
		if !isPromoPackage {
			switch {
			case breakdown.Nights >= 14:
				breakdown.DiscountRate = 0.15
			case breakdown.Nights >= 7:
				breakdown.DiscountRate = 0.10
			case breakdown.Nights >= 4:
				breakdown.DiscountRate = 0.05
			}
			if breakdown.DiscountRate > 0 {
				standardVillaBase := breakdown.Base
				if hasHorizon {
					// Exclude the ₹25,000/night Horizon Suite add-on from the discount base
					standardVillaBase = breakdown.Base - float64(breakdown.Nights*25000)
				}
				if standardVillaBase > 0 {
					breakdown.DiscountAmount = roundMoney(standardVillaBase * breakdown.DiscountRate)
					breakdown.Base = roundMoney(breakdown.Base - breakdown.DiscountAmount)
				}
			}
		}
	}

	breakdown.Base = roundMoney(breakdown.Base)
	breakdown.OfferDiscountAmount = roundMoney(breakdown.OfferDiscountAmount)
	breakdown.ServiceFee = roundMoney(breakdown.Base * ServiceFeeRate)
	breakdown.GstAmount = roundMoney((breakdown.Base + breakdown.ServiceFee) * GstRate)
	breakdown.Total = roundMoney(breakdown.Base + breakdown.ServiceFee + breakdown.GstAmount)
	return breakdown
}

// CalculateBookingPrice returns the tax-inclusive total and the number of nights.
func CalculateBookingPrice(villa models.Villa, checkIn, checkOut time.Time) (float64, int) {
	b := PriceBooking(villa, checkIn, checkOut)
	return b.Total, b.Nights
}

// QuoteBooking returns the authoritative price for a stay before any booking
// exists, so the client never has to derive service fee or GST itself.
func QuoteBooking(c *fiber.Ctx) error {
	var req struct {
		VillaID             string `json:"villaId"`
		CheckIn             string `json:"checkIn"`
		CheckOut            string `json:"checkOut"`
		Package             string `json:"package"`
		IncludeHorizonSuite bool   `json:"includeHorizonSuite"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	villaID, err := ResolveVillaID(req.VillaID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}

	checkIn, err := time.Parse("2006-01-02", req.CheckIn)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid checkIn date, expected YYYY-MM-DD"})
	}
	checkOut, err := time.Parse("2006-01-02", req.CheckOut)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid checkOut date, expected YYYY-MM-DD"})
	}
	if !checkOut.After(checkIn) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Check-out date must be after check-in date"})
	}
	if isPastCheckIn(checkIn) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Check-in date cannot be in the past"})
	}

	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}

	priceOpts := PriceOptions{
		Package:             req.Package,
		IncludeHorizonSuite: req.IncludeHorizonSuite,
	}
	pricing := PriceBooking(villa, checkIn, checkOut, priceOpts)
	if msg := OpalStayValidate(villa, checkIn, checkOut, priceOpts); msg != "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": msg})
	}
	if pricing.Nights == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Could not price the selected dates"})
	}

	// Availability probe alongside pricing: quotes used to succeed for
	// booked/blocked dates, leaving the failure to surface at submit time.
	isAvailable := true
	var overlapCount int64
	if err := database.DB.Model(&models.Booking{}).Where(availableStatusesSQL, villaID, statusCancelled, checkOut, checkIn, statusPending).Count(&overlapCount).Error; err == nil && overlapCount > 0 {
		isAvailable = false
	}
	if isAvailable {
		var blockCount int64
		if err := database.DB.Model(&models.BlockedDate{}).Where("villa_id = ? AND start_date < ? AND end_date > ?", villaID, checkOut, checkIn).Count(&blockCount).Error; err == nil && blockCount > 0 {
			isAvailable = false
		}
	}

	return c.JSON(fiber.Map{"success": true, "breakdown": pricing, "villaName": villa.Name, "isAvailable": isAvailable})
}

// CreateBooking creates a new pending/confirmed booking for the authenticated user
func CreateBooking(c *fiber.Ctx) error {
	var req CreateBookingRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "Unauthorized"})
	}
	userId, err := uuid.Parse(userIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	idempotencyKey := strings.TrimSpace(c.Get("Idempotency-Key"))
	if len(idempotencyKey) > 128 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Idempotency-Key is too long"})
	}
	if idempotencyKey != "" {
		var existing models.Booking
		if err := database.DB.Where("user_id = ? AND idempotency_key = ?", userId, idempotencyKey).First(&existing).Error; err == nil {
			return c.Status(fiber.StatusOK).JSON(fiber.Map{"success": true, "booking": existing, "idempotent": true})
		}
	}

	// Fetch User Details
	var user models.User
	if err := database.DB.First(&user, "id = ?", userId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "User not found"})
	}

	targetVillaID := req.VillaID
	if targetVillaID == "" {
		targetVillaID = req.RoomID
	}
	if targetVillaID == "" {
		targetVillaID = req.HotelID
	}
	if targetVillaID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "villaId is required"})
	}

	villaId, err := ResolveVillaID(targetVillaID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid villa ID or villa not found"})
	}

	// Fetch Villa details
	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Villa not found"})
	}

	checkInStr := req.CheckIn
	if checkInStr == "" {
		checkInStr = req.CheckInDate
	}
	checkOutStr := req.CheckOut
	if checkOutStr == "" {
		checkOutStr = req.CheckOutDate
	}

	checkIn, err := time.Parse("2006-01-02", checkInStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid checkIn date format (expected YYYY-MM-DD)"})
	}

	checkOut, err := time.Parse("2006-01-02", checkOutStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid checkOut date format (expected YYYY-MM-DD)"})
	}

	if !checkOut.After(checkIn) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Check-out date must be after check-in date"})
	}
	if isPastCheckIn(checkIn) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Check-in date cannot be in the past. Please choose future dates."})
	}

	priceOpts := PriceOptions{
		Package:             req.Package,
		IncludeHorizonSuite: req.IncludeHorizonSuite,
	}
	// The server is the pricing authority: nightly base, 5% service fee and 18% GST
	// are computed here and never taken from the request body.
	pricing := PriceBooking(villa, checkIn, checkOut, priceOpts)
	if msg := OpalStayValidate(villa, checkIn, checkOut, priceOpts); msg != "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": msg})
	}
	totalDays := pricing.Nights
	if pricing.Nights == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Could not price the selected dates"})
	}

	// Lock ownership and availability are judged against the session email, never
	// against an email in the request body: a body value let any caller claim
	// another guest's held slot.
	sessionEmail := ""
	if user.Email != nil {
		sessionEmail = *user.Email
	}

	email := sessionEmail
	if email == "" {
		email = req.Email
	}
	if email == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "An email address is required"})
	}

	guestName := req.GuestName
	if guestName == "" {
		guestName = req.UserName
	}
	if guestName == "" && user.Name != "" {
		guestName = user.Name
	}
	if guestName == "" {
		guestName = "Guest"
	}

	// Reject rather than silently clamp: a 0-guest or 50-infant booking is a
	// client bug the guest should hear about, not a booking we invent numbers for.
	if req.Guests < 1 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "At least 1 guest is required"})
	}
	if req.Infants < 0 || req.Infants > 10 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Infants must be between 0 and 10"})
	}

	maxAllowedGuests := villa.Guests
	if strings.EqualFold(strings.TrimSpace(villa.Name), "Opal Villa") {
		pkg := strings.ToLower(strings.TrimSpace(req.Package))
		switch pkg {
		case "midweek_couple_regular", "midweek_couple_horizon":
			maxAllowedGuests = 2
		case "midweek_family":
			maxAllowedGuests = 5
		default:
			if req.IncludeHorizonSuite || pkg == "villa_horizon_suite" {
				maxAllowedGuests = 12
			} else {
				maxAllowedGuests = 10
			}
		}
	}

	if maxAllowedGuests > 0 && req.Guests > maxAllowedGuests {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fmt.Sprintf("This package accommodates up to %d guests; you requested %d", maxAllowedGuests, req.Guests),
		})
	}

	checkInTime := orDefault(req.CheckInTime, "14:00")
	checkOutTime := orDefault(req.CheckOutTime, "12:00")
	payMethod := orDefault(req.PaymentMethod, "Pay at Hotel")

	// totalDays is the number of nights and always comes from the server pricing;
	// a client-supplied totalDays would desync it from TotalAmount.
	var booking models.Booking

	err = database.DB.Transaction(func(tx *gorm.DB) error {
		// Advisory lock, availability check and insert in a single transaction.
		// Split across separate statements, two concurrent requests both read
		// "free" and both write a booking for the same villa and dates.
		if err := lockVilla(tx, villaId); err != nil {
			return err
		}
		if err := assertVillaAvailable(tx, villaId, checkIn, checkOut, nil); err != nil {
			return err
		}

		foreign, mine, err := heldLocks(tx, villaId, checkIn, checkOut, sessionEmail)
		if err != nil {
			return err
		}
		if len(foreign) > 0 {
			return fiber.NewError(fiber.StatusConflict, "This slot is currently locked by another user. Please try again in a few minutes.")
		}
		for _, l := range mine {
			if err := tx.Delete(&models.BookingLock{}, l.ID).Error; err != nil {
				return err
			}
		}

		expiresAt := time.Now().Add(15 * time.Minute)
		booking = models.Booking{
			UserID:        userId,
			VillaID:       villaId,
			VillaName:     villa.Name,
			Email:         email,
			GuestName:     guestName,
			Phone:         req.Phone,
			CheckIn:       checkIn,
			CheckOut:      checkOut,
			CheckInTime:   checkInTime,
			CheckOutTime:  checkOutTime,
			Guests:        req.Guests,
			Infants:       req.Infants,
			TotalDays:     totalDays,
			BaseAmount:    &pricing.Base,
			ServiceFee:    &pricing.ServiceFee,
			GstAmount:     &pricing.GstAmount,
			TotalAmount:   pricing.Total,
			Status:        statusPending,
			PaymentMethod: payMethod,
			// Payment verification promotes this reservation to confirmed.
			IsPaid:         false,
			PaymentStatus:  "pending",
			ExpiresAt:      &expiresAt,
			IdempotencyKey: idempotencyKey,
		}

		detailsMap := make(map[string]interface{})
		if req.UserDetails != nil {
			if b, ok := req.UserDetails.([]byte); ok {
				_ = json.Unmarshal(b, &detailsMap)
			} else if m, ok := req.UserDetails.(map[string]interface{}); ok {
				detailsMap = m
			} else {
				if b, err := json.Marshal(req.UserDetails); err == nil {
					_ = json.Unmarshal(b, &detailsMap)
				}
			}
		}
		if addr := addressFromRequest(req.Address, req.UserDetails); addr != nil {
			detailsMap["address"] = addr
		}
		if req.Package != "" {
			detailsMap["package"] = req.Package
		}
		if req.IncludeHorizonSuite {
			detailsMap["includeHorizonSuite"] = true
		}
		if len(detailsMap) > 0 {
			jsonBytes, err := json.Marshal(detailsMap)
			if err != nil {
				return fmt.Errorf("invalid user details: %w", err)
			}
			booking.UserDetails = jsonBytes
		}

		return tx.Create(&booking).Error
	})
	if err != nil {
		var fiberErr *fiber.Error
		if errors.As(err, &fiberErr) {
			return c.Status(fiberErr.Code).JSON(fiber.Map{"success": false, "error": fiberErr.Message})
		}
		log.Printf("[BOOKING] failed to create booking for user %s: %v", userId, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to create booking"})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"booking": booking,
	})
}

// GetUserBookings returns all bookings belonging to the authenticated user
// enrichBookingJSON adds the villa's location and any pending guest
// cancellation request (with its preview refund figures) to a booking's
// JSON representation, so list/detail UIs never have to guess or fabricate.
func enrichBookingJSON(b models.Booking, location string, pending *models.CancelRequest) map[string]interface{} {
	raw, _ := json.Marshal(b)
	var m map[string]interface{}
	if err := json.Unmarshal(raw, &m); err != nil {
		return map[string]interface{}{"location": location, "cancelRequestPending": pending != nil}
	}
	m["location"] = location
	m["cancelRequestPending"] = pending != nil
	if pending != nil {
		m["refundAmount"] = pending.RefundAmount
		m["refundPercentage"] = pending.RefundPercentage
	}
	return m
}

// Customer-facing booking responses never need raw payment-gateway internals
// (signature/order/payment ids); keep them server-side only.
func stripPaymentSecrets(m map[string]interface{}) map[string]interface{} {
	delete(m, "razorpayOrderId")
	delete(m, "razorpayPaymentId")
	delete(m, "razorpaySignature")
	return m
}

func GetUserBookings(c *fiber.Ctx) error {
	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "Unauthorized"})
	}
	userId, err := uuid.Parse(userIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	limit, offset, page := pagination(c)
	var total int64
	query := database.DB.Model(&models.Booking{}).Where("user_id = ?", userId)
	// Optional status filter so the My Bookings tabs filter the whole history,
	// not just the rows on the current page.
	if status := strings.TrimSpace(c.Query("status")); status != "" && status != "all" {
		query = query.Where("status = ?", status)
	}
	if err := query.Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to count bookings"})
	}
	var bookings []models.Booking
	if err := query.Order("created_at desc").Limit(limit).Offset(offset).Find(&bookings).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch bookings"})
	}

	locByVilla := map[string]string{}
	pendingByBooking := map[string]*models.CancelRequest{}
	if len(bookings) > 0 {
		villaIDs := make([]uuid.UUID, 0, len(bookings))
		bookingIDs := make([]uuid.UUID, 0, len(bookings))
		seenVilla := map[uuid.UUID]bool{}
		for _, b := range bookings {
			bookingIDs = append(bookingIDs, b.ID)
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
		var reqs []models.CancelRequest
		database.DB.Where("booking_id IN ? AND status = ?", bookingIDs, "pending").Find(&reqs)
		for i := range reqs {
			r := reqs[i]
			pendingByBooking[r.BookingID.String()] = &r
		}
	}
	enriched := make([]map[string]interface{}, 0, len(bookings))
	for _, b := range bookings {
		enriched = append(enriched, stripPaymentSecrets(enrichBookingJSON(b, locByVilla[b.VillaID.String()], pendingByBooking[b.ID.String()])))
	}

	return c.JSON(fiber.Map{
		"success":    true,
		"bookings":   enriched,
		"pagination": pageMeta(total, page, limit),
	})
}

// GetBookingByID returns a single booking by ID (requires ownership or admin)
func GetBookingByID(c *fiber.Ctx) error {
	idStr := c.Params("id")
	bookingId, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid booking ID"})
	}

	var booking models.Booking
	if err := database.DB.First(&booking, "id = ?", bookingId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Booking not found"})
	}

	// Verify ownership or admin
	userIdStr, _ := c.Locals("userId").(string)
	userRole, _ := c.Locals("role").(string)
	if userRole != "admin" && booking.UserID.String() != userIdStr {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "Forbidden: You do not have permission to view this booking"})
	}

	var villaRow models.Villa
	location := ""
	if err := database.DB.Select("location").First(&villaRow, "id = ?", booking.VillaID).Error; err == nil {
		location = villaRow.Location
	}
	var pendingReq models.CancelRequest
	var pendingPtr *models.CancelRequest
	if err := database.DB.Where("booking_id = ? AND status = ?", booking.ID, "pending").First(&pendingReq).Error; err == nil {
		pendingPtr = &pendingReq
	}
	enriched := stripPaymentSecrets(enrichBookingJSON(booking, location, pendingPtr))

	return c.JSON(fiber.Map{
		"success": true,
		"booking": enriched,
		"data":    enriched,
	})
}

// SearchBookings returns unavailable villas / bookings for given date range (omits customer PII)
func SearchBookings(c *fiber.Ctx) error {
	checkInStr := c.Query("checkIn")
	checkOutStr := c.Query("checkOut")

	if checkInStr == "" || checkOutStr == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "checkIn and checkOut dates are required",
		})
	}

	checkIn, err := time.Parse("2006-01-02", checkInStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid checkIn date"})
	}

	checkOut, err := time.Parse("2006-01-02", checkOutStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid checkOut date"})
	}
	if !checkOut.After(checkIn) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Check-out date must be after check-in date"})
	}

	// Only villa_id is needed to build the unavailable list — selecting full
	// booking rows loads every overlapping booking just to read one column.
	var bookings []models.Booking
	if err := database.DB.Select("villa_id").Where("status <> ? AND check_in < ? AND check_out > ? AND (status <> ? OR payment_status <> 'pending' OR expires_at IS NULL OR expires_at > NOW())", statusCancelled, checkOut, checkIn, statusPending).Find(&bookings).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to search bookings"})
	}

	var blockedDates []models.BlockedDate
	database.DB.Select("villa_id").Where("start_date < ? AND end_date > ?", checkOut, checkIn).Find(&blockedDates)

	// Active 5-minute booking holds also make a villa unavailable to everyone
	// (including the owner's own search), so a held slot never shows as free.
	var activeLocks []models.BookingLock
	database.DB.Select("villa_id").Where("expires_at > ? AND check_in < ? AND check_out > ?", time.Now(), checkOut, checkIn).Find(&activeLocks)

	unavailableMap := make(map[string]bool)
	for _, b := range bookings {
		unavailableMap[b.VillaID.String()] = true
	}
	for _, bd := range blockedDates {
		unavailableMap[bd.VillaID.String()] = true
	}
	lockedSeen := make(map[string]bool)
	lockedList := make([]string, 0, len(activeLocks))
	for _, lock := range activeLocks {
		id := lock.VillaID.String()
		unavailableMap[id] = true
		if !lockedSeen[id] {
			lockedSeen[id] = true
			lockedList = append(lockedList, id)
		}
	}

	unavailableList := make([]string, 0, len(unavailableMap))
	for id := range unavailableMap {
		unavailableList = append(unavailableList, id)
	}

	return c.JSON(fiber.Map{
		"success":             true,
		"unavailableVillaIds": unavailableList,
		"lockedVillaIds":      lockedList,
	})
}

// GetGuestDetails returns last known guest details for the authenticated user
func GetGuestDetails(c *fiber.Ctx) error {
	userIdStr, _ := c.Locals("userId").(string)
	userRole, _ := c.Locals("role").(string)

	var user models.User
	if err := database.DB.Where("id = ?", userIdStr).First(&user).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "User not found"})
	}

	// Only an admin may look up someone else's details. For everyone else the
	// address is taken from their own session, never from the query string.
	email := ""
	if userRole == "admin" {
		email = c.Query("email")
	}
	if email == "" {
		if user.Email == nil || *user.Email == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "No email on this profile"})
		}
		email = *user.Email
	}

	var lastBooking models.Booking
	err := database.DB.Where("email = ?", email).Order("created_at desc").First(&lastBooking).Error

	var targetUser models.User
	userErr := database.DB.Where("email = ?", email).First(&targetUser).Error

	guestName := ""
	phone := ""
	address := ""

	if err == nil {
		guestName = lastBooking.GuestName
	}
	if userErr == nil {
		if guestName == "" {
			guestName = targetUser.Name
		}
		if lastBooking.Phone != "" {
			phone = lastBooking.Phone
		} else if targetUser.PhoneNumber != nil {
			phone = *targetUser.PhoneNumber
		}
		if targetUser.Address != nil {
			address = *targetUser.Address
		}
	}

	return c.JSON(fiber.Map{
		"success": true,
		"guestDetails": fiber.Map{
			"name":    guestName,
			"email":   email,
			"phone":   phone,
			"address": address,
		},
	})
}

// CancelBooking processes user cancellation and calculates refunds based on time rules
func CancelBooking(c *fiber.Ctx) error {
	bookingIdStr := c.Params("id")
	bookingId, err := uuid.Parse(bookingIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid booking ID"})
	}

	userIdStr, ok := c.Locals("userId").(string)
	if !ok || userIdStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "Unauthorized"})
	}
	userId, err := uuid.Parse(userIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	var booking models.Booking
	if err := database.DB.Where("id = ?", bookingId).First(&booking).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Booking not found"})
	}

	// Check if booking belongs to user or user is an admin
	roleStr, _ := c.Locals("role").(string)
	if booking.UserID != userId && roleStr != "admin" {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "Forbidden: You do not own this booking"})
	}

	if booking.Status == "cancelled" {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "Booking is already cancelled"})
	}

	var cancelReq CancelBookingRequest
	c.BodyParser(&cancelReq)

	if cancelReq.Reason == "" {
		cancelReq.Reason = "Cancelled by user"
	}

	// Refund bands for a direct cancellation:
	// - more than 48 hours before check-in: 100%
	// - 24 to 48 hours: 50%
	// - under 24 hours: nothing
	// This is deliberately separate from the guest-request policy (75/50/0 at 30/15
	// days); the two coexist by product decision.
	now := time.Now()
	timeToCheckIn := checkInMoment(booking.CheckIn, booking.CheckInTime).Sub(now)

	var refundPercent float64 = 0.0
	if timeToCheckIn > 48*time.Hour {
		refundPercent = 100.0
	} else if timeToCheckIn > 24*time.Hour {
		refundPercent = 50.0
	}

	refundAmt := roundMoney((refundPercent / 100.0) * booking.TotalAmount)

	paymentStatus := booking.PaymentStatus
	switch {
	case booking.PaymentStatus == "paid" && refundAmt > 0:
		// No Razorpay refund is issued on this path, so it must not claim one. The
		// money is owed, and AdminProcessCancelRequest is what moves it.
		paymentStatus = "refund_due"
	case booking.PaymentStatus == "pending":
		paymentStatus = "failed"
	}

	updates := map[string]interface{}{
		"status":            statusCancelled,
		"cancel_reason":     cancelReq.Reason,
		"cancelled_at":      now,
		"refund_percentage": refundPercent,
		"refund_amount":     refundAmt,
		"payment_status":    paymentStatus,
	}
	if err := database.DB.Model(&models.Booking{}).Where("id = ?", booking.ID).Updates(updates).Error; err != nil {
		log.Printf("[BOOKING] cancellation failed for %s: %v", booking.ID, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to update booking status"})
	}
	booking.Status = statusCancelled
	booking.PaymentStatus = paymentStatus
	booking.RefundAmount = refundAmt
	booking.RefundPercentage = refundPercent

	message := "Booking cancelled successfully"
	if paymentStatus == "refund_due" {
		message = "Booking cancelled. A refund is pending and will be processed by our team."
	}

	return c.JSON(fiber.Map{
		"success":          true,
		"message":          message,
		"refundPercentage": refundPercent,
		"refundAmount":     refundAmt,
		"refundPending":    paymentStatus == "refund_due",
		"booking":          booking,
	})
}

// --- ADMIN MANUAL BOOKING & AVAILABILITY CONTROLLERS ---

func AdminCreateManualBooking(c *fiber.Ctx) error {
	var req CreateBookingRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid request body"})
	}

	if req.Email == "" || req.VillaID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Email and Villa ID are required"})
	}
	if !validEmailAddress(req.Email) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid email address"})
	}
	if strings.TrimSpace(req.GuestName) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Guest name is required"})
	}
	// NOTE: the guest user row is created AFTER all validation/pricing below,
	// so a rejected manual booking never leaves an orphan user behind.

	villaId, err := ResolveVillaID(req.VillaID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid villa ID or villa not found"})
	}

	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Villa not found"})
	}

	checkIn, err := parseDate(req.CheckIn, "check-in")
	if err != nil {
		return err
	}
	checkOut, err := parseDate(req.CheckOut, "check-out")
	if err != nil {
		return err
	}
	if !checkOut.After(checkIn) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Check-out date must be after check-in date"})
	}

	priceOpts := PriceOptions{
		Package:             req.Package,
		IncludeHorizonSuite: req.IncludeHorizonSuite,
	}
	pricing := PriceBooking(villa, checkIn, checkOut, priceOpts)
	if pricing.Nights == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Could not price the selected dates"})
	}
	// Manual bookings skip the web flow's past-check-in rule (admins may
	// record a past stay), but Opal stay-length/package rules still apply —
	// otherwise a manually priced 1-night Opal booking bypasses them.
	if msg := OpalStayValidate(villa, checkIn, checkOut, priceOpts); msg != "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": msg})
	}

	totalDays := pricing.Nights

	// An admin may record an offline or negotiated amount; when they leave it
	// blank the server price applies. Nights always come from the dates.
	totalAmount := req.TotalAmount
	baseAmount, serviceFee, gstAmount := pricing.Base, pricing.ServiceFee, pricing.GstAmount
	if totalAmount <= 0 {
		totalAmount = pricing.Total
	} else {
		baseAmount, serviceFee, gstAmount = totalAmount, 0, 0
	}

	checkInTime := orDefault(req.CheckInTime, "14:00")
	checkOutTime := orDefault(req.CheckOutTime, "12:00")
	payMethod := orDefault(req.PaymentMethod, "Pay at Hotel")

	isPaid := req.IsPaid
	payStatus := "pending"
	if isPaid {
		payStatus = "paid"
	}

	if req.TotalAmount < 0 || math.IsNaN(req.TotalAmount) || math.IsInf(req.TotalAmount, 0) || req.TotalAmount > 10000000 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid total amount"})
	}
	if villa.Guests > 0 && req.Guests > villa.Guests {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Guests exceed villa capacity", "capacity": villa.Guests})
	}
	if req.Guests < 1 {
		req.Guests = 1
	}
	if req.Infants < 0 {
		req.Infants = 0
	}

	// The guest user is found-or-created INSIDE the transaction below.
	// Doing it beforehand raced: two concurrent manual bookings for a new
	// email both passed the lookup and one died on the unique-email
	// constraint with a 500 instead of a clean 409.
	var user models.User
	var booking models.Booking
	err = database.DB.Transaction(func(tx *gorm.DB) error {
		// Manual bookings used to skip every availability rule, so an admin could
		// confirm two guests onto the same villa for the same nights.
		if err := lockVilla(tx, villaId); err != nil {
			return err
		}
		if err := assertVillaAvailable(tx, villaId, checkIn, checkOut, nil); err != nil {
			return err
		}
		// Respect live 5-minute guest holds just like the public booking flow.
		var activeLocks []models.BookingLock
		if err := tx.Where("villa_id = ? AND expires_at > ? AND check_in < ? AND check_out > ?",
			villaId, time.Now(), checkOut, checkIn).Find(&activeLocks).Error; err != nil {
			return err
		}
		if len(activeLocks) > 0 {
			return fiber.NewError(fiber.StatusConflict, "Selected dates are temporarily on hold by a guest. Please try again in a few minutes.")
		}

		if err := tx.Where("email = ?", req.Email).First(&user).Error; err != nil {
			if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}
			user = models.User{
				Email:    &req.Email,
				Name:     req.GuestName,
				Role:     "user",
				IsActive: true,
			}
			if err := tx.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "email"}}, DoNothing: true}).Create(&user).Error; err != nil {
				return err
			}
			if user.ID == uuid.Nil {
				// Lost the insert race to a concurrent request: use its row.
				if err := tx.Where("email = ?", req.Email).First(&user).Error; err != nil {
					return err
				}
			}
		}

		booking = models.Booking{
			UserID:        user.ID,
			VillaID:       villaId,
			VillaName:     villa.Name,
			Email:         req.Email,
			GuestName:     req.GuestName,
			Phone:         req.Phone,
			CheckIn:       checkIn,
			CheckOut:      checkOut,
			CheckInTime:   checkInTime,
			CheckOutTime:  checkOutTime,
			Guests:        req.Guests,
			Infants:       req.Infants,
			TotalDays:     totalDays,
			BaseAmount:    &baseAmount,
			ServiceFee:    &serviceFee,
			GstAmount:     &gstAmount,
			TotalAmount:   totalAmount,
			Status:        statusConfirmed,
			PaymentMethod: payMethod,
			IsPaid:        isPaid,
			PaymentStatus: payStatus,
		}

		details := map[string]interface{}{}
		if addr := addressFromRequest(req.Address, req.UserDetails); addr != nil {
			details["address"] = addr
		}
		if strings.TrimSpace(req.PaymentID) != "" {
			details["paymentId"] = strings.TrimSpace(req.PaymentID)
		}
		if strings.TrimSpace(req.Notes) != "" {
			details["notes"] = strings.TrimSpace(req.Notes)
		}
		if strings.TrimSpace(req.Package) != "" {
			details["package"] = strings.TrimSpace(req.Package)
		}
		if req.IncludeHorizonSuite {
			details["includeHorizonSuite"] = true
		}
		if len(details) > 0 {
			if b, err := json.Marshal(details); err == nil {
				booking.UserDetails = b
			}
		}

		return tx.Create(&booking).Error
	})
	if err != nil {
		var fiberErr *fiber.Error
		if errors.As(err, &fiberErr) {
			return c.Status(fiberErr.Code).JSON(fiber.Map{"success": false, "error": fiberErr.Message})
		}
		log.Printf("[BOOKING] manual booking creation failed: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to create manual booking"})
	}

	// Sent inline so the email actually leaves on serverless. A failed notification
	// must not undo the booking the admin just recorded.
	utils.RecordAudit(c, "booking.manual_create", "booking", booking.ID.String(), fiber.Map{"villaName": booking.VillaName, "totalAmount": booking.TotalAmount, "isPaid": booking.IsPaid})
	sendBookingReceipt(booking, user.Email)

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"message": "Manual booking created successfully",
		"booking": booking,
	})
}

func AdminGetAllManualBookings(c *fiber.Ctx) error {
	limit, offset, page := pagination(c)
	var total int64
	if err := database.DB.Model(&models.Booking{}).Count(&total).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to count bookings"})
	}
	var bookings []models.Booking
	err := database.DB.Order("created_at desc").Limit(limit).Offset(offset).Find(&bookings).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to fetch bookings"})
	}

	return c.JSON(fiber.Map{
		"success":    true,
		"count":      len(bookings),
		"bookings":   bookings,
		"pagination": pageMeta(total, page, limit),
	})
}

func CheckVillaAvailability(c *fiber.Ctx) error {
	villaIdStr := c.Query("villaId")
	checkInStr := c.Query("checkIn")
	checkOutStr := c.Query("checkOut")

	if villaIdStr == "" || checkInStr == "" || checkOutStr == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Villa ID, check-in and check-out dates are required",
		})
	}

	villaId, err := ResolveVillaID(villaIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid Villa ID format or villa not found"})
	}

	checkIn, err := time.Parse("2006-01-02", checkInStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid check-in date format"})
	}

	checkOut, err := time.Parse("2006-01-02", checkOutStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid check-out date format"})
	}

	// Query for overlapping bookings
	var overlappingBookings []models.Booking
	err = database.DB.Where(availableStatusesSQL, villaId, statusCancelled, checkOut, checkIn, statusPending).
		Find(&overlappingBookings).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to check availability"})
	}

	formattedOverlaps := []fiber.Map{}
	for _, booking := range overlappingBookings {
		formattedOverlaps = append(formattedOverlaps, fiber.Map{
			"checkIn":   booking.CheckIn,
			"checkOut":  booking.CheckOut,
			"bookingId": booking.ID.String(),
		})
	}

	// Admin-blocked dates must also make the probe unavailable — booking
	// creation already rejects them with 409, so the probe must agree or
	// the manual-booking form greens-lights dates that then fail on submit.
	var blockedOverlaps []models.BlockedDate
	if err := database.DB.Where("villa_id = ? AND start_date < ? AND end_date > ?", villaId, checkOut, checkIn).Find(&blockedOverlaps).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to check availability"})
	}
	formattedBlocked := []fiber.Map{}
	for _, b := range blockedOverlaps {
		formattedBlocked = append(formattedBlocked, fiber.Map{
			"checkIn":  b.StartDate,
			"checkOut": b.EndDate,
			"reason":   b.Reason,
		})
	}

	// Active 5-minute guest holds also make the dates unavailable.
	var activeLockCount int64
	if err := database.DB.Model(&models.BookingLock{}).
		Where("villa_id = ? AND expires_at > ? AND check_in < ? AND check_out > ?", villaId, time.Now(), checkOut, checkIn).
		Count(&activeLockCount).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to check availability"})
	}

	return c.JSON(fiber.Map{
		"success":             true,
		"isAvailable":         len(overlappingBookings) == 0 && len(blockedOverlaps) == 0 && activeLockCount == 0,
		"overlappingBookings": formattedOverlaps,
		"blockedDates":        formattedBlocked,
	})
}

func GetVillaBookingBlockedDates(c *fiber.Ctx) error {
	villaIdStr := c.Params("villaId")
	if villaIdStr == "" {
		villaIdStr = c.Query("villaId")
	}

	if villaIdStr == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "message": "villaId parameter is required"})
	}

	villaId, err := ResolveVillaID(villaIdStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "message": "Invalid villa ID format or villa not found"})
	}

	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "message": "Villa not found"})
	}

	// Find all live bookings. Expired unpaid pending reservations release the
	// dates (matching real availability), so they must not stay on the calendar.
	var bookings []models.Booking
	err = database.DB.Where("villa_id = ? AND status <> ? AND (status <> ? OR payment_status <> 'pending' OR expires_at IS NULL OR expires_at > NOW())",
		villaId, statusCancelled, statusPending).Find(&bookings).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "message": "Error fetching blocked dates"})
	}

	// Also find admin-blocked dates
	var adminBlocked []models.BlockedDate
	_ = database.DB.Where("villa_id = ?", villaId).Find(&adminBlocked).Error

	// Active 5-minute booking holds are shown as "lock" so every visitor sees
	// the dates as temporarily on hold (no holder email in the response).
	var activeLocks []models.BookingLock
	_ = database.DB.Where("villa_id = ? AND expires_at > ?", villaId, time.Now()).Find(&activeLocks).Error

	// Format response. Booking IDs and admin block reasons/IDs are internal —
	// the public calendar only needs the date ranges, type and lock expiry.
	blockedDates := []fiber.Map{}
	for _, booking := range bookings {
		blockedDates = append(blockedDates, fiber.Map{
			"checkIn":  booking.CheckIn,
			"checkOut": booking.CheckOut,
			"type":     "booking",
		})
	}
	for _, block := range adminBlocked {
		blockedDates = append(blockedDates, fiber.Map{
			"checkIn":  block.StartDate,
			"checkOut": block.EndDate,
			"type":     "blocked",
		})
	}
	for _, lock := range activeLocks {
		blockedDates = append(blockedDates, fiber.Map{
			"checkIn":   lock.CheckIn,
			"checkOut":  lock.CheckOut,
			"bookingId": lock.ID.String(),
			"type":      "lock",
			"expiresAt": lock.ExpiresAt,
		})
	}

	return c.JSON(fiber.Map{
		"success":      true,
		"villaName":    villa.Name,
		"blockedDates": blockedDates,
	})
}

func ServeBookingReceipt(c *fiber.Ctx) error {
	id := c.Params("id")
	bookingId, err := uuid.Parse(id)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid booking ID"})
	}

	var booking models.Booking
	if err := database.DB.First(&booking, "id = ?", bookingId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Booking not found"})
	}

	// Receipts carry PII (name, email, amount, dates). Allow the booking owner
	// or an admin only; anyone else is denied before the PDF is rendered.
	if role, _ := c.Locals("role").(string); role != "admin" {
		userID, _ := c.Locals("userId").(string)
		if userID == "" || booking.UserID.String() != userID {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "Forbidden: You do not have access to this booking"})
		}
	}

	// Generated in memory: the previous version wrote under uploads/receipts and
	// served it back with SendFile, which always fails on a read-only serverless
	// filesystem.
	pdfBytes, err := utils.GenerateReceiptPDF(&booking)
	if err != nil {
		log.Printf("[BOOKING] receipt PDF generation failed for %s: %v", booking.ID, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to generate receipt PDF"})
	}

	c.Set("Content-Type", "application/pdf")
	c.Set("Content-Disposition", fmt.Sprintf("attachment; filename=receipt-%s.pdf", booking.ID.String()))
	return c.Send(pdfBytes)
}

func ServeBookingInvoice(c *fiber.Ctx) error {
	id := c.Params("id")
	bookingId, err := uuid.Parse(id)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "Invalid booking ID"})
	}

	var booking models.Booking
	if err := database.DB.First(&booking, "id = ?", bookingId).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": "Booking not found"})
	}

	if role, _ := c.Locals("role").(string); role != "admin" {
		userID, _ := c.Locals("userId").(string)
		if userID == "" || booking.UserID.String() != userID {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"success": false, "error": "Forbidden: You do not have access to this booking"})
		}
	}

	pdfBytes, err := utils.GenerateInvoicePDF(&booking)
	if err != nil {
		log.Printf("[BOOKING] invoice PDF generation failed for %s: %v", booking.ID, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": "Failed to generate invoice PDF"})
	}

	c.Set("Content-Type", "application/pdf")
	c.Set("Content-Disposition", fmt.Sprintf("attachment; filename=tax-invoice-%s.pdf", booking.ID.String()))
	return c.Send(pdfBytes)
}
