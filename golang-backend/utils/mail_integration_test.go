package utils

import (
	"os"
	"testing"
	"time"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"

	"github.com/google/uuid"
)

// Live SMTP check, opt-in only: SEND_TEST_EMAIL_TO=<address> go test ./utils -run TestBookingConfirmationEmailIntegration -v
// Sends one confirmation with a cover image attached to the given address.
func TestBookingConfirmationEmailIntegration(t *testing.T) {
	to := os.Getenv("SEND_TEST_EMAIL_TO")
	if to == "" {
		t.Skip("set SEND_TEST_EMAIL_TO to run the live email test")
	}
	coverURL := os.Getenv("TEST_COVER_URL")
	if coverURL == "" {
		coverURL = "https://midudhdephhmknfbibno.supabase.co/storage/v1/object/public/villa-images/villas/da039ec1-66e6-4a44-938f-34f787bbd9e9/thumb/opal5.webp"
	}
	thumb := ThumbURL(coverURL)
	data, name, err := DownloadImageBytes(thumb)
	if err != nil {
		t.Fatalf("cover download failed: %v", err)
	}
	booking := models.Booking{
		ID:          uuid.New(),
		VillaName:   "Opal Villa (email test)",
		GuestName:   "Test Guest",
		Email:       to,
		Guests:      4,
		TotalAmount: 75000,
		CheckIn:     time.Now().Add(7 * 24 * time.Hour),
		CheckOut:    time.Now().Add(9 * 24 * time.Hour),
		TotalDays:   2,
	}
	database.ConnectDB()
	pdfBytes, err := GenerateReceiptPDF(&booking)
	if err != nil {
		t.Fatalf("receipt generation failed: %v", err)
	}
	invoiceBytes, err := GenerateInvoicePDF(&booking)
	if err != nil {
		t.Fatalf("invoice generation failed: %v", err)
	}
	if err := SendBookingConfirmationEmail(to, booking, pdfBytes, invoiceBytes, data, name, thumb); err != nil {
		t.Fatalf("send failed: %v", err)
	}
	t.Logf("sent confirmation with receipt (%d bytes) + invoice (%d bytes) + cover %s (%d bytes) to %s", len(pdfBytes), len(invoiceBytes), name, len(data), to)
}
