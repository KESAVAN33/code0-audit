package utils

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"strings"

	"github.com/jung-kurt/gofpdf"
	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
)

func companyIdentifier(name string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return "Not configured"
}

// bookingAddressString renders the per-booking guest address stored in
// UserDetails for the tax invoice's Customer Address field.
func bookingAddressString(b *models.Booking) string {
	if len(b.UserDetails) == 0 {
		return ""
	}
	var details struct {
		Address struct {
			Street  string `json:"street"`
			City    string `json:"city"`
			State   string `json:"state"`
			Country string `json:"country"`
			ZipCode string `json:"zipCode"`
		} `json:"address"`
	}
	if err := json.Unmarshal(b.UserDetails, &details); err != nil {
		return ""
	}
	parts := []string{}
	for _, p := range []string{details.Address.Street, details.Address.City, details.Address.State, details.Address.Country, details.Address.ZipCode} {
		if strings.TrimSpace(p) != "" {
			parts = append(parts, strings.TrimSpace(p))
		}
	}
	return strings.Join(parts, ", ")
}

func invoiceNumber(b *models.Booking) string {
	// database.DB can be nil before ConnectDB runs (or during reconnect);
	// never panic while generating a customer-facing document.
	if database.DB != nil {
		var sequence int64
		if err := database.DB.Raw("SELECT nextval('invoice_number_seq')").Scan(&sequence).Error; err == nil && sequence > 0 {
			return fmt.Sprintf("LUXOR/INV/%08d", sequence)
		}
	}
	return fmt.Sprintf("LUXOR/INV/%s", b.ID.String())
}

var units = []string{"", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"}
var tens = []string{"", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"}

func intToWords(n int) string {
	if n == 0 {
		return ""
	}
	if n < 20 {
		return units[n]
	}
	if n < 100 {
		suffix := ""
		if n%10 != 0 {
			suffix = " " + units[n%10]
		}
		return tens[n/10] + suffix
	}
	if n < 1000 {
		suffix := ""
		if n%100 != 0 {
			suffix = " and " + intToWords(n%100)
		}
		return units[n/100] + " Hundred" + suffix
	}
	if n < 100000 {
		suffix := ""
		if n%1000 != 0 {
			suffix = " " + intToWords(n%1000)
		}
		return intToWords(n/1000) + " Thousand" + suffix
	}
	if n < 10000000 {
		suffix := ""
		if n%100000 != 0 {
			suffix = " " + intToWords(n%100000)
		}
		return intToWords(n/100000) + " Lakh" + suffix
	}
	suffix := ""
	if n%10000000 != 0 {
		suffix = " " + intToWords(n%10000000)
	}
	return intToWords(n/10000000) + " Crore" + suffix
}

// invoiceTaxSplit returns the taxable value and the CGST/SGST split for a booking.
//
// For bookings priced server-side, TotalAmount == (Base+ServiceFee)*1.18, so the
// taxable value is exactly Base+ServiceFee. Legacy rows stored the bare nightly
// base with no fee or tax ever charged, so inverting 1.18 would invent tax that
// was never collected; those fall back to the historical arithmetic.
func invoiceTaxSplit(b *models.Booking) (taxable float64, cgst float64, sgst float64) {
	if b.BaseAmount != nil && b.ServiceFee != nil && b.GstAmount != nil {
		taxable = *b.BaseAmount + *b.ServiceFee
		cgst = *b.GstAmount / 2
		sgst = *b.GstAmount - cgst
		return taxable, cgst, sgst
	}

	taxable = b.TotalAmount / 1.18
	return taxable, taxable * 0.09, taxable * 0.09
}

func NumberToWords(num float64) string {
	if num == 0 {
		return "Zero Rupees"
	}
	rupees := int(num)
	paise := int((num-float64(rupees))*100 + 0.5)

	rupeesStr := ""
	if rupees > 0 {
		rupeesStr = intToWords(rupees) + " Rupees"
	}

	paiseStr := ""
	if paise > 0 {
		paiseStr = intToWords(paise) + " Paise"
	}

	if rupeesStr != "" && paiseStr != "" {
		return rupeesStr + " and " + paiseStr + " only"
	} else if rupeesStr != "" {
		return rupeesStr + " only"
	} else {
		return paiseStr + " only"
	}
}

// GenerateReceiptPDF generates the Payment Receipt as a PDF byte slice.
func GenerateReceiptPDF(b *models.Booking) ([]byte, error) {
	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.AddPage()
	pdf.SetMargins(10, 10, 10)

	// Company details at the very top (Prominent)
	pdf.SetFont("Arial", "B", 10)
	pdf.CellFormat(190, 5, "LUXOR HOLIDAY HOME STAYS", "", 1, "L", false, 0, "")
	pdf.SetFont("Arial", "", 8)
	pdf.MultiCell(190, 4, fmt.Sprintf("Address: ECR, Chennai, Pondicherry, Tamil Nadu, India.\nPAN: %s\nGSTIN: %s", companyIdentifier("COMPANY_PAN"), companyIdentifier("COMPANY_GSTIN")), "", "L", false)
	pdf.Ln(4)

	// Document Title (Centered, filled background, clearly visible)
	pdf.SetFont("Arial", "B", 10)
	pdf.SetFillColor(230, 230, 230)
	pdf.CellFormat(190, 6, "PAYMENT RECEIPT", "1", 1, "C", true, 0, "")
	pdf.Ln(4)

	// Meta details: Transaction number & Date
	pdf.SetFont("Arial", "", 8)
	paymentID := b.RazorpayPaymentID
	if paymentID == "" {
		paymentID = "PAY_AT_HOTEL"
	}
	pdf.CellFormat(190, 4, fmt.Sprintf("TRANSACTION NUMBER: %s", paymentID), "", 1, "R", false, 0, "")
	pdf.CellFormat(190, 4, fmt.Sprintf("RECEIPT DATE: %s", b.CreatedAt.Format("January 02, 2006")), "", 1, "R", false, 0, "")
	pdf.Ln(4)

	// Header Separator line
	pdf.Line(10, pdf.GetY(), 200, pdf.GetY())

	// Event details (Left aligned as per user request)
	pdf.SetFont("Arial", "B", 9)
	eventText := fmt.Sprintf("VILLA NAME: %s", b.VillaName)
	pdf.CellFormat(190, 8, eventText, "", 1, "L", false, 0, "")

	// Separator line
	pdf.Line(10, pdf.GetY(), 200, pdf.GetY())
	pdf.Ln(4)

	// Customer Info
	pdf.SetFont("Arial", "", 9)
	pdf.CellFormat(190, 5, "To,", "", 1, "L", false, 0, "")
	pdf.SetFont("Arial", "B", 10)
	pdf.CellFormat(190, 5, b.GuestName, "", 1, "L", false, 0, "")
	pdf.Ln(4)

	// Columns widths (Total must be 190mm)
	widths := []float64{35, 30, 15, 10, 15, 12, 14, 13, 11, 11, 11, 13}
	headers := []string{"Particulars", "Entity", "Base Rate", "Qty", "Amount", "Disc", "w/o Ent", "Ent", "CGST", "SGST", "IGST", "Final"}

	// Table Headers
	pdf.SetFont("Arial", "B", 7)
	for i, h := range headers {
		align := "C"
		if i == 0 || i == 1 { // Particulars and Entity
			align = "L"
		}
		pdf.CellFormat(widths[i], 8, h, "TB", 0, align, false, 0, "")
	}
	pdf.Ln(8)

	pdf.SetFont("Arial", "", 7)
	totalQty := 0
	totalAmount := 0.0
	totalFinal := 0.0

	// Calculate days
	days := b.TotalDays
	if days <= 0 {
		days = 1
	}
	totalQty += days
	totalAmount += b.TotalAmount
	totalFinal += b.TotalAmount

	// The invoice's taxable value and GST split.
	basePrice, cgst, sgst := invoiceTaxSplit(b)
	igst := 0.0

	// Villa Accommodation Row
	partText := truncateText("Villa Accommodation - "+b.VillaName, 22)
	entityLine1, entityLine2 := splitStringToTwoLines("Luxor Holiday Home Stays", 20)

	pdf.CellFormat(widths[0], 7, partText, "", 0, "L", false, 0, "")
	pdf.CellFormat(widths[1], 7, entityLine1, "", 0, "L", false, 0, "")
	pdf.CellFormat(widths[2], 7, fmt.Sprintf("%.2f", basePrice/float64(days)), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[3], 7, fmt.Sprintf("%d", days), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[4], 7, fmt.Sprintf("%.2f", basePrice), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[5], 7, "0.00", "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[6], 7, fmt.Sprintf("%.2f", basePrice), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[7], 7, "0.00", "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[8], 7, fmt.Sprintf("%.2f", cgst), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[9], 7, fmt.Sprintf("%.2f", sgst), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[10], 7, fmt.Sprintf("%.2f", igst), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[11], 7, fmt.Sprintf("%.2f", b.TotalAmount), "", 1, "C", false, 0, "")

	if entityLine2 != "" {
		pdf.CellFormat(widths[0], 3, "", "", 0, "L", false, 0, "")
		pdf.CellFormat(widths[1], 3, entityLine2, "", 0, "L", false, 0, "")
		pdf.CellFormat(widths[2], 3, "", "", 0, "C", false, 0, "")
		pdf.CellFormat(widths[3], 3, "", "", 0, "C", false, 0, "")
		pdf.CellFormat(widths[4], 3, "", "", 0, "C", false, 0, "")
		pdf.CellFormat(widths[5], 3, "", "", 0, "C", false, 0, "")
		pdf.CellFormat(widths[6], 3, "", "", 0, "C", false, 0, "")
		pdf.CellFormat(widths[7], 3, "", "", 0, "C", false, 0, "")
		pdf.CellFormat(widths[8], 3, "", "", 0, "C", false, 0, "")
		pdf.CellFormat(widths[9], 3, "", "", 0, "C", false, 0, "")
		pdf.CellFormat(widths[10], 3, "", "", 0, "C", false, 0, "")
		pdf.CellFormat(widths[11], 3, "", "", 1, "C", false, 0, "")
	}

	// Separator line
	pdf.Line(10, pdf.GetY(), 200, pdf.GetY())

	// Total Row
	pdf.SetFont("Arial", "B", 7)
	pdf.CellFormat(widths[0], 8, "TOTAL", "", 0, "L", false, 0, "")
	pdf.CellFormat(widths[1], 8, "", "", 0, "L", false, 0, "")
	pdf.CellFormat(widths[2], 8, fmt.Sprintf("%.2f", basePrice/float64(days)), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[3], 8, "", "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[4], 8, fmt.Sprintf("%.2f", totalAmount), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[5], 8, "0.00", "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[6], 8, fmt.Sprintf("%.2f", basePrice), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[7], 8, "0.00", "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[8], 8, fmt.Sprintf("%.2f", cgst), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[9], 8, fmt.Sprintf("%.2f", sgst), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[10], 8, fmt.Sprintf("%.2f", igst), "", 0, "C", false, 0, "")
	pdf.CellFormat(widths[11], 8, fmt.Sprintf("%.2f", totalFinal), "", 1, "C", false, 0, "")

	pdf.Line(10, pdf.GetY(), 200, pdf.GetY())
	pdf.Ln(6)

	// Notes & Summary (Side by side)
	currY := pdf.GetY()

	// Notes (Left)
	pdf.SetXY(10, currY)
	pdf.SetFont("Arial", "B", 8)
	pdf.CellFormat(90, 4, "NOTES", "", 1, "L", false, 0, "")
	pdf.SetFont("Arial", "", 8)
	pdf.CellFormat(90, 4, "- Booking is confirmed upon payment.", "", 1, "L", false, 0, "")
	pdf.CellFormat(90, 4, "- No signature required for digital receipt.", "", 1, "L", false, 0, "")
	pdf.CellFormat(90, 4, "- All amounts are in INR.", "", 1, "L", false, 0, "")

	// Summary Box (Right)
	pdf.SetXY(110, currY)
	pdf.SetFont("Arial", "B", 8)
	pdf.CellFormat(90, 4, "SUMMARY", "", 1, "L", false, 0, "")

	pdf.SetXY(110, pdf.GetY())
	pdf.SetFillColor(240, 240, 240)
	pdf.CellFormat(50, 6, "GROSS VALUE", "1", 0, "L", true, 0, "")
	pdf.CellFormat(40, 6, fmt.Sprintf("%.2f", totalAmount), "1", 1, "R", true, 0, "")

	pdf.SetXY(110, pdf.GetY())
	pdf.CellFormat(50, 6, "ALL TAXES", "1", 0, "L", true, 0, "")
	pdf.CellFormat(40, 6, fmt.Sprintf("%.2f", cgst+sgst+igst), "1", 1, "R", true, 0, "")

	pdf.SetXY(110, pdf.GetY())
	pdf.CellFormat(50, 6, "RECEIPT VALUE", "1", 0, "L", true, 0, "")
	pdf.CellFormat(40, 6, fmt.Sprintf("%.2f", totalFinal), "1", 1, "R", true, 0, "")

	// CIN Section
	pdf.Ln(10)
	pdf.Line(10, pdf.GetY(), 200, pdf.GetY())
	pdf.Ln(2)
	pdf.SetFont("Arial", "B", 8)
	pdf.CellFormat(190, 4, fmt.Sprintf("CIN: %s", companyIdentifier("COMPANY_CIN")), "", 1, "C", false, 0, "")
	pdf.Ln(2)
	pdf.Line(10, pdf.GetY(), 200, pdf.GetY())

	var buf bytes.Buffer
	err := pdf.Output(&buf)
	return buf.Bytes(), err
}

// GenerateInvoicePDF generates the Tax Invoice as a PDF byte slice.
func GenerateInvoicePDF(b *models.Booking) ([]byte, error) {
	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.AddPage()
	pdf.SetMargins(10, 10, 10)

	// Invoice Header (Company Details)
	pdf.SetFont("Arial", "B", 10)
	pdf.CellFormat(190, 5, "LUXOR HOLIDAY HOME STAYS", "", 1, "L", false, 0, "")
	pdf.SetFont("Arial", "", 8)
	pdf.MultiCell(190, 4, fmt.Sprintf("Address: ECR, Chennai, Pondicherry, Tamil Nadu, India.\nPAN: %s\nGSTIN: %s", companyIdentifier("COMPANY_PAN"), companyIdentifier("COMPANY_GSTIN")), "", "L", false)
	pdf.Ln(4)

	// Section Title
	pdf.SetFont("Arial", "B", 10)
	pdf.SetFillColor(230, 230, 230)
	pdf.CellFormat(190, 6, "TAX INVOICE", "1", 1, "C", true, 0, "")

	// Metadata Table
	pdf.SetFont("Arial", "", 8)

	// Default state to Tamil Nadu
	custState := "Tamil Nadu"
	placeOfSupply := "Tamil Nadu"

	orderID := b.RazorpayOrderID
	if orderID == "" {
		orderID = "N/A"
	}
	paymentID := b.RazorpayPaymentID
	if paymentID == "" {
		paymentID = "N/A"
	}
	paymentMethod := b.PaymentMethod
	if paymentMethod == "" {
		paymentMethod = "N/A"
	}

	labels := []string{
		"Customer Details",
		"Customer GSTIN",
		"Customer Address",
		"Place of Supply",
		"Order ID",
		"Invoice Number",
		"Invoice Date",
		"Reverse Charge Applicability",
		"Payment Mode",
		"Transaction Ref. No.",
	}

	// Format customer details: Name/ Email
	custDetailsVal := fmt.Sprintf("%s/ %s", b.GuestName, b.Email)

	// Format address with code. Prefer the address supplied for this booking;
	// fall back to the default state line for older bookings without one.
	stateCode := getStateCode(custState)
	addressVal := custState
	if booked := bookingAddressString(b); booked != "" {
		addressVal = booked
		if stateCode != "" {
			addressVal = fmt.Sprintf("%s - %s", booked, stateCode)
		}
	} else if stateCode != "" {
		addressVal = fmt.Sprintf("%s - %s", custState, stateCode)
	}

	supplyCode := getStateCode(placeOfSupply)
	supplyVal := placeOfSupply
	if supplyCode != "" {
		supplyVal = fmt.Sprintf("%s - %s", placeOfSupply, supplyCode)
	}

	values := []string{
		custDetailsVal,
		"N/A", // Customer GSTIN
		addressVal,
		supplyVal,
		orderID,
		invoiceNumber(b),
		b.CreatedAt.Format("January 02, 2006"),
		"No",
		strings.ToUpper(paymentMethod),
		paymentID,
	}

	currY := pdf.GetY()
	pdf.SetXY(10, currY)
	// Draw left metadata borders (Labels)
	for i, text := range labels {
		border := "L"
		if i == len(labels)-1 {
			border = "LB"
		}
		pdf.CellFormat(90, 5, text, border, 1, "L", false, 0, "")
	}

	pdf.SetXY(100, currY)
	// Draw right metadata borders (Values)
	for i, text := range values {
		pdf.SetX(100) // Force alignment to right column
		text = truncateText(text, 75)
		border := "LR"
		if i == len(values)-1 {
			border = "LRB"
		}
		pdf.CellFormat(100, 5, text, border, 1, "L", false, 0, "")
	}
	pdf.Ln(4)

	// Table columns: S No (15mm) | Description of Goods (135mm) | Amount (40mm)
	pdf.SetFont("Arial", "B", 8)
	pdf.CellFormat(15, 6, "S No.", "1", 0, "C", false, 0, "")
	pdf.CellFormat(135, 6, "Description of Goods", "1", 0, "L", false, 0, "")
	pdf.CellFormat(40, 6, "Amount", "1", 1, "R", false, 0, "")

	pdf.SetFont("Arial", "", 8)
	// Calculate days and base price
	days := b.TotalDays
	if days <= 0 {
		days = 1
	}
	basePrice, cgst, sgst := invoiceTaxSplit(b)
	igst := 0.0

	// Villa Accommodation Row
	pdf.CellFormat(15, 6, "1", "LR", 0, "C", false, 0, "")
	pdf.CellFormat(135, 6, "Villa Accommodation - "+b.VillaName, "LR", 0, "L", false, 0, "")
	pdf.CellFormat(40, 6, fmt.Sprintf("%.2f", basePrice), "LR", 1, "R", false, 0, "")

	pdf.CellFormat(15, 5, "", "LRB", 0, "C", false, 0, "")
	pdf.CellFormat(135, 5, "SAC: 996311", "LRB", 0, "L", false, 0, "")
	pdf.CellFormat(40, 5, "", "LRB", 1, "R", false, 0, "")

	// GST Row
	if igst > 0 {
		pdf.CellFormat(15, 6, "", "LRB", 0, "C", false, 0, "")
		pdf.CellFormat(135, 6, "IGST @18.00%", "LRB", 0, "L", false, 0, "")
		pdf.CellFormat(40, 6, fmt.Sprintf("%.2f", igst), "LRB", 1, "R", false, 0, "")
	} else {
		pdf.CellFormat(15, 6, "", "LR", 0, "C", false, 0, "")
		pdf.CellFormat(135, 6, "CGST @9.00%", "LR", 0, "L", false, 0, "")
		pdf.CellFormat(40, 6, fmt.Sprintf("%.2f", cgst), "LR", 1, "R", false, 0, "")

		pdf.CellFormat(15, 6, "", "LRB", 0, "C", false, 0, "")
		pdf.CellFormat(135, 6, "SGST @9.00%", "LRB", 0, "L", false, 0, "")
		pdf.CellFormat(40, 6, fmt.Sprintf("%.2f", sgst), "LRB", 1, "R", false, 0, "")
	}

	// Total Row
	pdf.SetFont("Arial", "B", 8)
	pdf.CellFormat(150, 6, "Total Amount", "1", 0, "L", false, 0, "")
	pdf.CellFormat(40, 6, fmt.Sprintf("%.2f", b.TotalAmount), "1", 1, "R", false, 0, "")
	pdf.Ln(4)

	// Amount in Words
	pdf.SetFont("Arial", "B", 8)
	wordsText := fmt.Sprintf("Amount in Words: %s", NumberToWords(b.TotalAmount))
	pdf.CellFormat(190, 5, wordsText, "", 1, "L", false, 0, "")
	pdf.Ln(5)

	// CIN Section
	pdf.Ln(10)
	pdf.Line(10, pdf.GetY(), 200, pdf.GetY())
	pdf.Ln(2)
	pdf.SetFont("Arial", "B", 8)
	pdf.CellFormat(190, 4, fmt.Sprintf("CIN: %s", companyIdentifier("COMPANY_CIN")), "", 1, "C", false, 0, "")
	pdf.Ln(2)
	pdf.Line(10, pdf.GetY(), 200, pdf.GetY())

	var buf bytes.Buffer
	err := pdf.Output(&buf)
	return buf.Bytes(), err
}

// GenerateBookingPDF generates a PDF file and returns the file path (legacy function for compatibility)
// truncateText limits a string to maxLen characters. It slices runes, not bytes:
// byte slicing corrupts multi-byte names such as Tamil guest names on invoices.
func truncateText(text string, maxLen int) string {
	runes := []rune(text)
	if len(runes) > maxLen {
		return string(runes[:maxLen-3]) + "..."
	}
	return text
}

// splitStringToTwoLines breaks a long string at a space near maxLen. It works on
// runes, because byte-slicing corrupts multi-byte text such as Tamil guest names.
func splitStringToTwoLines(text string, maxLen int) (string, string) {
	runes := []rune(text)
	if len(runes) <= maxLen {
		return text, ""
	}

	bestSpace := -1
	for i := maxLen; i >= 5; i-- {
		if i < len(runes) && runes[i] == ' ' {
			bestSpace = i
			break
		}
	}
	if bestSpace == -1 {
		for i := maxLen + 1; i < len(runes)-5; i++ {
			if runes[i] == ' ' {
				bestSpace = i
				break
			}
		}
	}

	var line1, line2 string
	if bestSpace != -1 {
		line1 = strings.TrimSpace(string(runes[:bestSpace]))
		line2 = strings.TrimSpace(string(runes[bestSpace:]))
	} else {
		line1 = string(runes[:maxLen])
		line2 = string(runes[maxLen:])
	}

	line2 = truncateText(line2, maxLen)
	return line1, line2
}

// Helper to get Indian state GST code
func getStateCode(state string) string {
	state = strings.ToLower(strings.TrimSpace(state))
	switch state {
	case "jammu & kashmir", "jammu and kashmir":
		return "01"
	case "himachal pradesh":
		return "02"
	case "punjab":
		return "03"
	case "chandigarh":
		return "04"
	case "uttarakhand":
		return "05"
	case "haryana":
		return "06"
	case "delhi":
		return "07"
	case "rajasthan":
		return "08"
	case "uttar pradesh":
		return "09"
	case "bihar":
		return "10"
	case "sikkim":
		return "11"
	case "arunachal pradesh":
		return "12"
	case "nagaland":
		return "13"
	case "manipur":
		return "14"
	case "mizoram":
		return "15"
	case "tripura":
		return "16"
	case "meghalaya":
		return "17"
	case "assam":
		return "18"
	case "west bengal":
		return "19"
	case "jharkhand":
		return "20"
	case "odisha":
		return "21"
	case "chhattisgarh":
		return "22"
	case "madhya pradesh":
		return "23"
	case "gujarat":
		return "24"
	case "daman & diu", "daman and diu":
		return "25"
	case "dadra & nagar haveli", "dadra and nagar haveli":
		return "26"
	case "maharashtra":
		return "27"
	case "karnataka":
		return "29"
	case "goa":
		return "30"
	case "lakshadweep":
		return "31"
	case "kerala":
		return "32"
	case "tamil nadu", "tamilnadu":
		return "33"
	case "puducherry", "pondicherry":
		return "34"
	case "andaman & nicobar islands", "andaman and nicobar islands":
		return "35"
	case "telangana":
		return "36"
	case "andhra pradesh":
		return "37"
	case "ladakh":
		return "38"
	default:
		return ""
	}
}
