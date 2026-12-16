package controllers

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/url"
	"os"
	"strings"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"github.com/razorpay/razorpay-go"
	"gorm.io/datatypes"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type CreateOrderRequest struct {
	BookingID           string  `json:"bookingId"`
	VillaID             string  `json:"villaId"`
	CheckIn             string  `json:"checkIn"`
	CheckOut            string  `json:"checkOut"`
	Package             string  `json:"package"`
	IncludeHorizonSuite bool    `json:"includeHorizonSuite"`
	Amount              float64 `json:"amount"`
}

// razorpayClient builds an authenticated client, refusing to run when either key
// is missing: with an empty secret the HMAC below is computable by anyone.
func razorpayClient() (*razorpay.Client, error) {
	keyID := os.Getenv("RAZORPAY_KEY_ID")
	keySecret := os.Getenv("RAZORPAY_KEY_SECRET")
	if keyID == "" || keySecret == "" {
		return nil, errors.New("Razorpay is not configured on the server")
	}
	return razorpay.NewClient(keyID, keySecret), nil
}

// CreateRazorpayOrder opens a payment order. The amount is always derived from a
// booking or recomputed from villa + dates; a client-supplied amount is ignored,
// because accepting one let anyone buy any booking for one rupee.
func CreateRazorpayOrder(c *fiber.Ctx) error {
	var req CreateOrderRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request payload"})
	}

	client, err := razorpayClient()
	if err != nil {
		log.Printf("[PAYMENT] %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Payments are unavailable right now"})
	}

	userIdStr, _ := c.Locals("userId").(string)
	userRole, _ := c.Locals("role").(string)

	var calculatedAmount float64
	var bookingID *uuid.UUID

	switch {
	case req.BookingID != "":
		parsed, err := uuid.Parse(req.BookingID)
		if err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid booking ID format"})
		}

		var booking models.Booking
		if err := database.DB.First(&booking, "id = ?", parsed).Error; err != nil {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Booking not found"})
		}
		if userRole != "admin" && booking.UserID.String() != userIdStr {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "Forbidden: You do not own this booking"})
		}
		if booking.IsPaid || booking.PaymentStatus == "paid" {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "This booking is already paid"})
		}
		if booking.Status == statusCancelled {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "This booking was cancelled"})
		}
		if booking.RazorpayOrderID != "" {
			return c.JSON(fiber.Map{
				"success":    true,
				"orderId":    booking.RazorpayOrderID,
				"id":         booking.RazorpayOrderID,
				"amount":     amountInPaise(booking.TotalAmount),
				"currency":   "INR",
				"keyId":      os.Getenv("RAZORPAY_KEY_ID"),
				"idempotent": true,
			})
		}

		calculatedAmount = booking.TotalAmount
		bookingID = &parsed

	case req.VillaID != "" && req.CheckIn != "" && req.CheckOut != "":
		villaID, err := ResolveVillaID(req.VillaID)
		if err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid villa ID"})
		}
		var villa models.Villa
		if err := database.DB.First(&villa, "id = ?", villaID).Error; err != nil {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Villa not found"})
		}

		cIn, err := parseDate(req.CheckIn, "check-in")
		if err != nil {
			return err
		}
		cOut, err := parseDate(req.CheckOut, "check-out")
		if err != nil {
			return err
		}
		if !cOut.After(cIn) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Check-out date must be after check-in date"})
		}
		priceOpts := PriceOptions{
			Package:             req.Package,
			IncludeHorizonSuite: req.IncludeHorizonSuite,
		}
		if msg := OpalStayValidate(villa, cIn, cOut, priceOpts); msg != "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": msg})
		}

		calculatedAmount = PriceBooking(villa, cIn, cOut, priceOpts).Total

	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "A booking ID, or villa and check-in/check-out dates, are required",
		})
	}

	paise := amountInPaise(calculatedAmount)
	if paise < 100 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Calculated booking amount is too small to charge"})
	}

	receipt := "rcpt_" + uuid.NewString()
	if bookingID != nil {
		receipt = "rcpt_" + bookingID.String()
	}

	body, err := client.Order.Create(map[string]interface{}{
		"amount":   paise,
		"currency": "INR",
		"receipt":  receipt,
	}, nil)
	if err != nil {
		log.Printf("[PAYMENT] Razorpay order creation failed: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to create Razorpay order"})
	}

	orderID, _ := body["id"].(string)
	if orderID == "" {
		log.Printf("[PAYMENT] Razorpay returned an order without an id: %+v", body)
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{"error": "Razorpay did not return an order id"})
	}

	// The stored order id is what VerifyPayment later demands a match against, so
	// failing to persist it would make the booking unverifiable.
	if bookingID != nil {
		if err := database.DB.Model(&models.Booking{}).Where("id = ?", *bookingID).
			Update("razorpay_order_id", orderID).Error; err != nil {
			log.Printf("[PAYMENT] could not store order id %s on booking %s: %v", orderID, bookingID, err)
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to record the payment order"})
		}
	}

	return c.JSON(fiber.Map{
		"success":  true,
		"orderId":  orderID,
		"id":       orderID,
		"amount":   paise,
		"currency": "INR",
		// The publishable key comes from the server so the browser bundle carries
		// no hardcoded gateway credentials.
		"keyId": os.Getenv("RAZORPAY_KEY_ID"),
		"order": fiber.Map{
			"id":       orderID,
			"amount":   paise,
			"currency": "INR",
		},
	})
}

type BookingDataPayload struct {
	VillaID             string      `json:"villaId"`
	VillaName           string      `json:"villaName"`
	Email               string      `json:"email"`
	GuestName           string      `json:"guestName"`
	Phone               string      `json:"phone"`
	CheckIn             string      `json:"checkIn"`
	CheckOut            string      `json:"checkOut"`
	CheckInTime         string      `json:"checkInTime"`
	CheckOutTime        string      `json:"checkOutTime"`
	Guests              int         `json:"guests"`
	Infants             int         `json:"infants"`
	TotalAmount         float64     `json:"totalAmount"`
	TotalDays           int         `json:"totalDays"`
	TotalNights         int         `json:"totalNights"`
	Package             string      `json:"package"`
	IncludeHorizonSuite bool        `json:"includeHorizonSuite"`
	Address             interface{} `json:"address"`
}

type VerifyPaymentRequest struct {
	BookingID         string              `json:"bookingId"`
	RazorpayOrderID   string              `json:"razorpay_order_id"`
	RazorpayPaymentID string              `json:"razorpay_payment_id"`
	RazorpaySignature string              `json:"razorpay_signature"`
	BookingData       *BookingDataPayload `json:"bookingData"`
}

// paymentSignatureMatches verifies the checkout HMAC in constant time.
func paymentSignatureMatches(orderID, paymentID, signature string) (bool, error) {
	secret := os.Getenv("RAZORPAY_KEY_SECRET")
	if secret == "" {
		return false, errors.New("Razorpay is not configured on the server")
	}

	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(orderID + "|" + paymentID))
	expected := mac.Sum(nil)

	provided, err := hex.DecodeString(signature)
	if err != nil {
		return false, nil
	}
	return hmac.Equal(expected, provided), nil
}

// confirmPaidOrder proves that the order the client names actually exists at
// Razorpay, was raised for the currency we sell in, and was for the amount the
// server computed for this booking. A valid HMAC alone only proves that *some*
// order was paid, which let one small payment confirm an unrelated booking.
func confirmPaidOrder(client *razorpay.Client, orderID, paymentID string, expectedPaise int) error {
	order, err := client.Order.Fetch(orderID, nil, nil)
	if err != nil {
		log.Printf("[PAYMENT] could not fetch order %s: %v", orderID, err)
		return fiber.NewError(fiber.StatusBadGateway, "Could not confirm the payment with Razorpay")
	}

	amount, ok := order["amount"].(float64)
	if !ok || int(amount) != expectedPaise {
		return fiber.NewError(fiber.StatusBadRequest, "The paid amount does not match this booking")
	}
	if currency, _ := order["currency"].(string); currency != "INR" {
		return fiber.NewError(fiber.StatusBadRequest, "Unexpected payment currency")
	}

	// The order alone does not prove money moved: fetch the payment itself
	// and require it to belong to this order, for the full amount, captured.
	if paymentID != "" {
		payment, err := client.Payment.Fetch(paymentID, nil, nil)
		if err != nil {
			log.Printf("[PAYMENT] could not fetch payment %s: %v", paymentID, err)
			return fiber.NewError(fiber.StatusBadGateway, "Could not confirm the payment with Razorpay")
		}
		if gotOrder, _ := payment["order_id"].(string); gotOrder != orderID {
			return fiber.NewError(fiber.StatusBadRequest, "Payment does not belong to this order")
		}
		if pAmount, ok := payment["amount"].(float64); !ok || int(pAmount) != expectedPaise {
			return fiber.NewError(fiber.StatusBadRequest, "The paid amount does not match this booking")
		}
		if status, _ := payment["status"].(string); status != "captured" && status != "authorized" {
			return fiber.NewError(fiber.StatusBadRequest, "Payment has not been captured")
		}
	}
	return nil
}

// RazorpayCallback is the redirect target for mobile UPI payments. Razorpay
// POSTs (or GETs) the payment ids here after the guest returns from the UPI
// app; a static SPA host would 404 that POST, so we bounce straight back to
// the Booking Review page with the ids in the query string. The page then
// verifies server-side via /payments/verify (signature + amount re-checked),
// so this hop trusts nothing.
func RazorpayCallback(c *fiber.Ctx) error {
	paymentID := c.Query("razorpay_payment_id")
	if paymentID == "" {
		paymentID = c.FormValue("razorpay_payment_id")
	}
	orderID := c.Query("razorpay_order_id")
	if orderID == "" {
		orderID = c.FormValue("razorpay_order_id")
	}
	signature := c.Query("razorpay_signature")
	if signature == "" {
		signature = c.FormValue("razorpay_signature")
	}

	frontend := strings.TrimSpace(os.Getenv("FRONTEND_URL"))
	if frontend == "" {
		for _, origin := range strings.Split(os.Getenv("ALLOWED_ORIGINS"), ",") {
			origin = strings.TrimSpace(origin)
			if strings.Contains(origin, "5174") {
				frontend = origin
				break
			}
			if frontend == "" {
				frontend = origin
			}
		}
	}
	if frontend == "" {
		frontend = "http://localhost:5174"
	}
	target := strings.TrimSuffix(frontend, "/") + "/booking-review" +
		"?razorpay_payment_id=" + url.QueryEscape(paymentID) +
		"&razorpay_order_id=" + url.QueryEscape(orderID) +
		"&razorpay_signature=" + url.QueryEscape(signature)
	return c.Redirect(target, fiber.StatusFound)
}

func VerifyPayment(c *fiber.Ctx) error {
	var req VerifyPaymentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request"})
	}

	if req.RazorpayOrderID == "" || req.RazorpayPaymentID == "" || req.RazorpaySignature == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Missing payment verification parameters"})
	}

	matched, err := paymentSignatureMatches(req.RazorpayOrderID, req.RazorpayPaymentID, req.RazorpaySignature)
	if err != nil {
		log.Printf("[PAYMENT] %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Payments are unavailable right now"})
	}
	if !matched {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid payment signature"})
	}

	client, err := razorpayClient()
	if err != nil {
		log.Printf("[PAYMENT] %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Payments are unavailable right now"})
	}

	userIdStr, _ := c.Locals("userId").(string)
	userRole, _ := c.Locals("role").(string)

	var booking models.Booking
	var emailUser models.User
	userUUID, userErr := uuid.Parse(userIdStr)
	if userErr != nil || userUUID == uuid.Nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "Authenticated user is required"})
	}
	if err := database.DB.First(&emailUser, "id = ?", userUUID).Error; err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "Authenticated user was not found"})
	}

	switch {
	case req.BookingID != "":
		bookingUUID, err := uuid.Parse(req.BookingID)
		if err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid booking ID"})
		}

		err = database.DB.Transaction(func(tx *gorm.DB) error {
			// Lock the booking row so two concurrent verifies cannot both write,
			// and so a cancellation in flight cannot slip between check and update.
			var locked models.Booking
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
				Where("id = ?", bookingUUID).First(&locked).Error; err != nil {
				return fiber.NewError(fiber.StatusNotFound, "Booking not found")
			}

			if userRole != "admin" && locked.UserID.String() != userIdStr {
				return fiber.NewError(fiber.StatusForbidden, "Forbidden: You do not own this booking")
			}

			// Idempotent: a replay of an already-confirmed payment is a no-op that
			// reports success, never a re-confirmation.
			if locked.IsPaid && locked.PaymentStatus == "paid" {
				booking = locked
				return nil
			}

			// The order must be the one this booking was issued.
			if locked.RazorpayOrderID == "" || locked.RazorpayOrderID != req.RazorpayOrderID {
				return fiber.NewError(fiber.StatusBadRequest, "This payment order does not belong to the booking")
			}

			// Never resurrect a cancelled booking or confirm dates that were freed
			// and re-sold while this payment was in flight.
			if locked.Status == statusCancelled {
				return fiber.NewError(fiber.StatusConflict, "This booking was cancelled")
			}
			if err := assertVillaAvailable(tx, locked.VillaID, locked.CheckIn, locked.CheckOut, &locked.ID); err != nil {
				return err
			}

			if err := confirmPaidOrder(client, req.RazorpayOrderID, req.RazorpayPaymentID, amountInPaise(locked.TotalAmount)); err != nil {
				return err
			}

			updates := map[string]interface{}{
				"status":              statusConfirmed,
				"payment_status":      "paid",
				"is_paid":             true,
				"razorpay_payment_id": req.RazorpayPaymentID,
				"razorpay_signature":  req.RazorpaySignature,
			}
			// Backfill the address when the booking was created before the
			// review page collected one: the verify call re-sends it.
			if req.BookingData != nil {
				if addr := normalizeBookingAddress(req.BookingData.Address); addr != nil {
					details := map[string]interface{}{}
					_ = json.Unmarshal(locked.UserDetails, &details)
					if _, has := details["address"]; !has {
						details["address"] = addr
						if b, err := json.Marshal(details); err == nil {
							updates["user_details"] = datatypes.JSON(b)
						}
					}
				}
			}
			if err := tx.Model(&models.Booking{}).Where("id = ?", locked.ID).Updates(updates).Error; err != nil {
				return err
			}

			// Reload so the response and the email carry persisted values.
			return tx.First(&booking, "id = ?", locked.ID).Error
		})
		if err != nil {
			return respondTxError(c, err, "Failed to verify payment")
		}

	case req.BookingData != nil:
		bData := req.BookingData
		guestEmail := ""
		if emailUser.Email != nil {
			guestEmail = *emailUser.Email
		}
		if guestEmail == "" || emailUser.Name == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Your account must have a name and email before booking"})
		}

		villaID, err := ResolveVillaID(bData.VillaID)
		if err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid villa ID"})
		}
		var villa models.Villa
		if err := database.DB.First(&villa, "id = ?", villaID).Error; err != nil {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Villa not found"})
		}

		cIn, err := parseDate(bData.CheckIn, "check-in")
		if err != nil {
			return err
		}
		cOut, err := parseDate(bData.CheckOut, "check-out")
		if err != nil {
			return err
		}
		if !cOut.After(cIn) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Check-out date must be after check-in date"})
		}

		priceOpts := PriceOptions{
			Package:             bData.Package,
			IncludeHorizonSuite: bData.IncludeHorizonSuite,
		}
		pricing := PriceBooking(villa, cIn, cOut, priceOpts)
		if pricing.Nights == 0 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Could not price the selected dates"})
		}
		if msg := OpalStayValidate(villa, cIn, cOut, priceOpts); msg != "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": msg})
		}

		// The client never sets the price: the server total is what gets verified.
		if err := confirmPaidOrder(client, req.RazorpayOrderID, req.RazorpayPaymentID, amountInPaise(pricing.Total)); err != nil {
			return respondTxError(c, err, "Failed to verify payment")
		}

		if isPastCheckIn(cIn) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Check-in date cannot be in the past"})
		}
		guests := bData.Guests
		if guests < 1 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "At least 1 guest is required"})
		}
		infants := bData.Infants
		if infants < 0 || infants > 10 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Infants must be between 0 and 10"})
		}
		maxAllowedGuests := villa.Guests
		if strings.EqualFold(strings.TrimSpace(villa.Name), "Opal Villa") {
			pkg := strings.ToLower(strings.TrimSpace(bData.Package))
			switch pkg {
			case "midweek_couple_regular", "midweek_couple_horizon":
				maxAllowedGuests = 2
			case "midweek_family":
				maxAllowedGuests = 5
			default:
				if bData.IncludeHorizonSuite || pkg == "villa_horizon_suite" {
					maxAllowedGuests = 12
				} else {
					maxAllowedGuests = 10
				}
			}
		}
		if maxAllowedGuests > 0 && guests > maxAllowedGuests {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": fmt.Sprintf("This package accommodates up to %d guests", maxAllowedGuests)})
		}

		checkInTime := bData.CheckInTime
		if checkInTime == "" {
			checkInTime = "14:00"
		}
		checkOutTime := bData.CheckOutTime
		if checkOutTime == "" {
			checkOutTime = "12:00"
		}

		err = database.DB.Transaction(func(tx *gorm.DB) error {
			var existingBooking models.Booking
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
				Where("razorpay_order_id = ?", req.RazorpayOrderID).First(&existingBooking).Error; err == nil {
				return fiber.NewError(fiber.StatusConflict, "This payment has already been used for a booking")
			} else if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}
			if err := lockVilla(tx, villaID); err != nil {
				return err
			}
			if err := assertVillaAvailable(tx, villaID, cIn, cOut, nil); err != nil {
				return err
			}
			foreign, mine, err := heldLocks(tx, villaID, cIn, cOut, guestEmail)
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

			newBooking := models.Booking{
				UserID:            userUUID,
				VillaID:           villaID,
				VillaName:         villa.Name,
				Email:             guestEmail,
				GuestName:         emailUser.Name,
				Phone:             bData.Phone,
				CheckIn:           cIn,
				CheckOut:          cOut,
				CheckInTime:       checkInTime,
				CheckOutTime:      checkOutTime,
				Guests:            guests,
				Infants:           infants,
				TotalDays:         pricing.Nights,
				BaseAmount:        &pricing.Base,
				ServiceFee:        &pricing.ServiceFee,
				GstAmount:         &pricing.GstAmount,
				TotalAmount:       pricing.Total,
				Status:            statusConfirmed,
				PaymentMethod:     "Razorpay",
				IsPaid:            true,
				PaymentStatus:     "paid",
				RazorpayOrderID:   req.RazorpayOrderID,
				RazorpayPaymentID: req.RazorpayPaymentID,
				RazorpaySignature: req.RazorpaySignature,
			}

			detailsMap := make(map[string]interface{})
			if addr := normalizeBookingAddress(bData.Address); addr != nil {
				detailsMap["address"] = addr
			}
			if bData.Package != "" {
				detailsMap["package"] = bData.Package
			}
			if bData.IncludeHorizonSuite {
				detailsMap["includeHorizonSuite"] = true
			}
			if len(detailsMap) > 0 {
				detailsBytes, err := json.Marshal(detailsMap)
				if err != nil {
					return fmt.Errorf("invalid details: %w", err)
				}
				newBooking.UserDetails = detailsBytes
			}

			if err := tx.Create(&newBooking).Error; err != nil {
				return err
			}
			booking = newBooking
			return nil
		})
		if err != nil {
			return respondTxError(c, err, "Failed to create booking")
		}

	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "No booking reference provided"})
	}

	// Confirmation email is sent inline: on serverless the invocation is frozen
	// once the response is written, so a goroutine here never delivers it. A
	// failed email must not undo a paid booking, so the error is logged only.
	if booking.ID != uuid.Nil {
		if booking.UserID != uuid.Nil {
			database.DB.First(&emailUser, booking.UserID)
		}
		sendBookingReceipt(booking, emailUser.Email)
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Payment verified and booking confirmed",
		"booking": booking,
	})
}

// sendBookingReceipt emails the booking confirmation with the villa's
// cover (order-1) image attached when available.
func sendBookingReceipt(booking models.Booking, userEmail *string) {
	targetEmail := booking.Email
	if targetEmail == "" && userEmail != nil {
		targetEmail = *userEmail
	}
	if targetEmail == "" {
		log.Printf("[PAYMENT] booking %s has no email to send the confirmation to", booking.ID)
		return
	}

	coverURL, coverBytes, coverName := bookingCoverImage(booking)

	// Receipt + tax invoice PDFs are generated in memory. A PDF failure must
	// never block the confirmation email, so failures are logged and the
	// email simply goes out with whatever attached successfully.
	pdfBytes, err := utils.GenerateReceiptPDF(&booking)
	if err != nil {
		log.Printf("[PAYMENT] receipt PDF generation failed for booking %s: %v", booking.ID, err)
	}
	invoiceBytes, err := utils.GenerateInvoicePDF(&booking)
	if err != nil {
		log.Printf("[PAYMENT] tax invoice PDF generation failed for booking %s: %v", booking.ID, err)
	}

	if err := utils.SendBookingConfirmationEmail(targetEmail, booking, pdfBytes, invoiceBytes, coverBytes, coverName, coverURL); err != nil {
		log.Printf("[PAYMENT] confirmation email failed for booking %s: %v", booking.ID, err)
	}
}

// bookingCoverImage resolves the villa's cover (mainImage, else images[0]),
// preferring the small thumbnail for the email. Any failure returns what's
// available (URL for the body link) and never blocks the email itself.
func bookingCoverImage(booking models.Booking) (coverURL string, coverBytes []byte, coverName string) {
	villaID := booking.VillaID
	if villaID == uuid.Nil {
		resolved, err := ResolveVillaID(booking.VillaName)
		if err != nil {
			log.Printf("[PAYMENT] could not resolve villa for cover image (booking %s): %v", booking.ID, err)
			return "", nil, ""
		}
		villaID = resolved
	}

	var villa models.Villa
	if err := database.DB.First(&villa, "id = ?", villaID).Error; err != nil {
		log.Printf("[PAYMENT] villa lookup failed for cover image (booking %s): %v", booking.ID, err)
		return "", nil, ""
	}

	cover := strings.TrimSpace(villa.MainImage)
	if cover == "" {
		var imgs []string
		if err := json.Unmarshal(villa.Images, &imgs); err == nil && len(imgs) > 0 {
			cover = strings.TrimSpace(imgs[0])
		}
	}
	if cover == "" {
		return "", nil, ""
	}

	displayURL := utils.ThumbURL(cover)
	data, name, err := utils.DownloadImageBytes(displayURL)
	if err != nil && displayURL != cover {
		data, name, err = utils.DownloadImageBytes(cover)
	}
	if err != nil {
		log.Printf("[PAYMENT] cover image download failed for booking %s: %v", booking.ID, err)
		return displayURL, nil, ""
	}
	return displayURL, data, name
}

// respondTxError maps a fiber.Error raised inside a transaction to its status,
// and everything else to a 500 whose message does not leak internals.
func respondTxError(c *fiber.Ctx, err error, fallback string) error {
	var fiberErr *fiber.Error
	if errors.As(err, &fiberErr) {
		return c.Status(fiberErr.Code).JSON(fiber.Map{"error": fiberErr.Message})
	}
	log.Printf("[PAYMENT] %s: %v", fallback, err)
	return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": fallback})
}
