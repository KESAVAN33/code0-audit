package utils

import (
	"bytes"
	"fmt"
	"html/template"
	"log"
	stdmail "net/mail"
	"os"
	"strconv"
	"strings"
	"time"

	"luxorholidayhomes/backend/models"

	"github.com/google/uuid"
	"gopkg.in/mail.v2"
)

// sanitizeHeaderValue strips line breaks and caps length so attacker-controlled
// text cannot inject additional SMTP headers (gopkg.in/mail.v2 does not do this).
func sanitizeHeaderValue(value string) string {
	cleaned := strings.NewReplacer("\r", " ", "\n", " ", "\t", " ").Replace(value)
	cleaned = strings.TrimSpace(cleaned)
	if runes := []rune(cleaned); len(runes) > 200 {
		return string(runes[:200])
	}
	return cleaned
}

// safeAddress returns the address only when it parses as a single valid one,
// so a submitted "email" cannot become an arbitrary SMTP recipient.
func safeAddress(value string) string {
	value = sanitizeHeaderValue(value)
	if value == "" {
		return ""
	}
	if _, err := stdmail.ParseAddress(value); err != nil {
		return ""
	}
	return value
}

// SendOTPEmail sends an OTP to the user's email for verification or password reset.
func SendOTPEmail(email, otp string, isPasswordReset bool) error {
	// TEMPORARY LOCAL-DEV MODE (user request, 2026-12-14): while TEST_OTP_CODE
	// is set, OTP emails are NOT dispatched — the fixed test code (123456) is
	// accepted by the verify endpoints instead. Unsetting TEST_OTP_CODE
	// restores real email sending automatically; no code change needed.
	if !strings.EqualFold(strings.TrimSpace(os.Getenv("ENVIRONMENT")), "production") && strings.TrimSpace(os.Getenv("TEST_OTP_CODE")) != "" {
		log.Printf("[MAIL][TEST ONLY] OTP email suppressed for %s (TEST_OTP_CODE mode) — no email sent", email)
		return nil
	}

	mailer := mail.NewMessage()
	senderEmail := os.Getenv("EMAIL_USER")
	senderPassword := os.Getenv("EMAIL_PASSWORD")

	if senderEmail == "" || senderPassword == "" {
		return fmt.Errorf("email sender credentials not configured")
	}

	mailer.SetHeader("From", fmt.Sprintf("Luxor Stay Homes <%s>", senderEmail))
	mailer.SetHeader("To", email)

	var subject string
	if isPasswordReset {
		subject = "Password Reset - Your OTP Code"
	} else {
		subject = "Verify Your Email - Your OTP Code"
	}
	mailer.SetHeader("Subject", subject)

	var body bytes.Buffer
	templateData := struct {
		OTP             string
		IsPasswordReset bool
		Year            int
	}{
		OTP:             otp,
		IsPasswordReset: isPasswordReset,
		Year:            time.Now().Year(),
	}

	tmpl, _ := template.New("email").Parse(otpEmailTemplate)
	tmpl.Execute(&body, templateData)
	mailer.SetBody("text/html", body.String())

	dialer := smtpDialer()

	return dialer.DialAndSend(mailer)
}

// SendBookingConfirmationEmail sends the booking confirmation with the
// receipt PDF and tax invoice PDF attached (either may be nil), plus the
// villa's cover image (coverImage/coverName) attached when available and
// always linked in the body (villaImageURL). PDFs are passed as bytes
// because the serverless filesystem is read-only.
func SendBookingConfirmationEmail(email string, booking models.Booking, pdfBytes []byte, invoiceBytes []byte, coverImage []byte, coverName string, villaImageURL string) error {
	mailer := mail.NewMessage()
	senderEmail := os.Getenv("EMAIL_USER")
	senderPassword := os.Getenv("EMAIL_PASSWORD")

	if senderEmail == "" || senderPassword == "" {
		return fmt.Errorf("email sender credentials not configured")
	}

	mailer.SetHeader("From", fmt.Sprintf("Luxor Stay Homes <%s>", senderEmail))
	mailer.SetHeader("To", email)
	mailer.SetHeader("Subject", fmt.Sprintf("Booking Confirmed - %s", booking.VillaName))

	// Calculations for the email template
	days := booking.TotalDays
	if days <= 0 {
		days = int(booking.CheckOut.Sub(booking.CheckIn).Hours() / 24)
	}
	if days <= 0 {
		days = 1
	}
	totalAmt := booking.TotalAmount
	basePrice, cgst, sgst := invoiceTaxSplit(&booking)

	var body bytes.Buffer
	templateData := struct {
		VillaName     string
		CheckIn       string
		CheckOut      string
		Guests        int
		TotalAmount   string
		BasePrice     string
		CGST          string
		SGST          string
		Days          int
		Year          int
		VillaImageURL string
	}{
		VillaName:     booking.VillaName,
		CheckIn:       booking.CheckIn.Format("02 Jan 2006"),
		CheckOut:      booking.CheckOut.Format("02 Jan 2006"),
		Guests:        booking.Guests,
		TotalAmount:   fmt.Sprintf("%.2f", totalAmt),
		BasePrice:     fmt.Sprintf("%.2f", basePrice),
		CGST:          fmt.Sprintf("%.2f", cgst),
		SGST:          fmt.Sprintf("%.2f", sgst),
		Days:          days,
		Year:          time.Now().Year(),
		VillaImageURL: villaImageURL,
	}

	tmpl, _ := template.New("bookingConfirmation").Parse(bookingConfirmationTemplate)
	tmpl.Execute(&body, templateData)
	mailer.SetBody("text/html", body.String())

	// Attach the receipt and tax invoice PDFs from memory (bytes, not paths).
	if len(pdfBytes) > 0 {
		name := "receipt.pdf"
		if booking.ID != uuid.Nil {
			name = fmt.Sprintf("receipt-%s.pdf", booking.ID)
		}
		mailer.AttachReader(name, bytes.NewReader(pdfBytes))
	}
	if len(invoiceBytes) > 0 {
		name := "tax-invoice.pdf"
		if booking.ID != uuid.Nil {
			name = fmt.Sprintf("tax-invoice-%s.pdf", booking.ID)
		}
		mailer.AttachReader(name, bytes.NewReader(invoiceBytes))
	}

	// Attach the villa's cover (order-1) image when the caller managed to
	// fetch it. Failure to fetch never fails the email: the body still
	// links the hosted image.
	if len(coverImage) > 0 {
		name := coverName
		if idx := strings.LastIndex(name, "/"); idx >= 0 {
			name = name[idx+1:]
		}
		if name == "" || name == "." {
			name = "villa-cover.jpg"
		}
		mailer.AttachReader(name, bytes.NewReader(coverImage))
	}

	dialer := smtpDialer()

	return dialer.DialAndSend(mailer)
}

const otpEmailTemplate = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{if .IsPasswordReset}}Reset Your Password{{else}}Verify Your Email{{end}}</title>
  <style>
    body {
      font-family: 'Arial', sans-serif;
      line-height: 1.6;
      color: #333;
      background-color: #f4f4f4;
      margin: 0;
      padding: 0;
    }
    .container {
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
      background: #ffffff;
      border-radius: 8px;
      box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
    }
    .header {
      background: #BF953F;
      color: white;
      padding: 20px;
      text-align: center;
      border-radius: 8px 8px 0 0;
    }
    .content {
      padding: 20px;
    }
    .otp-container {
      margin: 30px 0;
      text-align: center;
    }
    .otp {
      font-size: 32px;
      font-weight: bold;
      color: #BF953F;
      letter-spacing: 5px;
      padding: 10px;
      background: #fdfbf7;
      border-radius: 4px;
      border: 1px dashed #BF953F;
    }
    .footer {
      text-align: center;
      margin-top: 30px;
      color: #666;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1 style="margin:0;">{{if .IsPasswordReset}}Reset Your Password{{else}}Verify Your Email{{end}}</h1>
    </div>
    <div class="content">
      <p>Dear User,</p>
      <p>{{if .IsPasswordReset}}We received a request to reset your password. Please use the following OTP to complete the process:{{else}}To log in or sign up to Luxor Holiday Home Stays, please verify your email address using the following OTP:{{end}}</p>
      <div class="otp-container">
        <div class="otp">{{.OTP}}</div>
      </div>
      <p>This OTP is valid for 10 minutes. Please do not share this code with anyone.</p>
      <p>Thank you,<br>Luxor Holiday Home Stays Team</p>
    </div>
    <div class="footer">
      &copy; {{.Year}} Luxor Holiday Home Stays. All rights reserved.
    </div>
  </div>
</body>
</html>
`

const bookingConfirmationTemplate = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Booking Confirmed</title>
  <style>
    body {
      font-family: 'Arial', sans-serif;
      line-height: 1.6;
      color: #333;
      background-color: #f4f4f4;
      margin: 0;
      padding: 0;
    }
    .container {
      max-width: 600px;
      margin: 20px auto;
      padding: 20px;
      background: #ffffff;
      border-radius: 8px;
      box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
    }
    .header {
      background: #1f2937;
      color: #BF953F;
      padding: 25px;
      text-align: center;
      border-radius: 8px 8px 0 0;
    }
    .content {
      padding: 25px;
    }
    .details-table {
      width: 100%;
      border-collapse: collapse;
      margin: 20px 0;
    }
    .details-table th, .details-table td {
      padding: 12px;
      text-align: left;
      border-bottom: 1px solid #eee;
    }
    .details-table th {
      background-color: #f9f9f9;
      font-weight: bold;
    }
    .price-summary {
      background-color: #fdfbf7;
      border: 1px solid #f3ebd7;
      padding: 15px;
      border-radius: 6px;
      margin-top: 20px;
    }
    .footer {
      text-align: center;
      margin-top: 30px;
      color: #888;
      font-size: 12px;
      border-top: 1px solid #eee;
      padding-top: 15px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1 style="margin:0; font-size: 24px; letter-spacing: 1px;">BOOKING CONFIRMED</h1>
      <p style="margin:5px 0 0 0; font-size:14px; color:#aaa;">Thank you for booking with Luxor Stay Homes</p>
    </div>
    <div class="content">
      <p>Dear Guest,</p>
      <p>We are delighted to confirm your luxury stay at <strong>{{.VillaName}}</strong>. Your receipt and tax invoice are attached to this email as PDFs. Below are your booking details:</p>
      {{if .VillaImageURL}}<p style="text-align:center;"><img src="{{.VillaImageURL}}" alt="{{.VillaName}}" style="max-width:100%;border-radius:8px;"></p>{{end}}
      
      <table class="details-table">
        <tr>
          <th>Villa Name</th>
          <td>{{.VillaName}}</td>
        </tr>
        <tr>
          <th>Check-In</th>
          <td>{{.CheckIn}} (From 2:00 PM)</td>
        </tr>
        <tr>
          <th>Check-Out</th>
          <td>{{.CheckOut}} (Before 12:00 PM)</td>
        </tr>
        <tr>
          <th>Nights</th>
          <td>{{.Days}} Nights</td>
        </tr>
        <tr>
          <th>Guests</th>
          <td>{{.Guests}} Guests</td>
        </tr>
      </table>

      <div class="price-summary">
        <h3 style="margin-top:0; color:#BF953F; border-bottom:1px solid #f3ebd7; padding-bottom:5px;">Payment Summary</h3>
        <table style="width:100%; font-size:14px;">
          <tr>
            <td>Base Accommodation Charges:</td>
            <td style="text-align:right;">INR {{.BasePrice}}</td>
          </tr>
          <tr>
            <td>CGST (9%):</td>
            <td style="text-align:right;">INR {{.CGST}}</td>
          </tr>
          <tr>
            <td>SGST (9%):</td>
            <td style="text-align:right;">INR {{.SGST}}</td>
          </tr>
          <tr style="font-weight:bold; font-size:16px; border-top:1px solid #f3ebd7;">
            <td style="padding-top:10px; color:#BF953F;">Grand Total Paid:</td>
            <td style="text-align:right; padding-top:10px; color:#BF953F;">INR {{.TotalAmount}}</td>
          </tr>
        </table>
      </div>

      <p style="font-size: 13px; color: #666; margin-top: 25px;">
        * A copy of your receipt and tax invoice has been generated and attached to this email for your records. Please present a government ID at the time of check-in.
      </p>
      
      <p>Warm regards,<br><strong>The LuxorStay Team</strong></p>
    </div>
    <div class="footer">
      &copy; {{.Year}} Luxor Stay Homes. All rights reserved.
    </div>
  </div>
</body>
</html>
`

// SendContactFormEmails sends a contact submission email to admin and a receipt confirmation to the user
func SendContactFormEmails(name, email, phone, subject, message string) error {
	senderEmail := os.Getenv("EMAIL_USER")
	senderPassword := os.Getenv("EMAIL_PASSWORD")
	contactEmail := os.Getenv("CONTACT_EMAIL")
	if contactEmail == "" {
		contactEmail = senderEmail
	}

	if senderEmail == "" || senderPassword == "" {
		return fmt.Errorf("email sender credentials not configured")
	}

	// 1. Send to Admin
	replyTo := safeAddress(email)
	if replyTo == "" {
		return fmt.Errorf("refusing to send contact email: submitter address is not valid")
	}

	adminMailer := mail.NewMessage()
	adminMailer.SetHeader("From", fmt.Sprintf("Luxor Contact Form <%s>", senderEmail))
	adminMailer.SetHeader("To", contactEmail)
	adminMailer.SetHeader("Subject", sanitizeHeaderValue(fmt.Sprintf("New Contact Form: %s", subject)))
	adminMailer.SetHeader("Reply-To", replyTo)

	adminBody := fmt.Sprintf("Name: %s\nEmail: %s\nPhone: %s\nSubject: %s\n\nMessage:\n%s",
		sanitizeHeaderValue(name), replyTo, sanitizeHeaderValue(phone), sanitizeHeaderValue(subject), message)
	adminMailer.SetBody("text/plain", adminBody)

	// 2. Send Auto-Reply to User
	userMailer := mail.NewMessage()
	userMailer.SetHeader("From", fmt.Sprintf("Luxor Stay Homes <%s>", senderEmail))
	userMailer.SetHeader("To", replyTo)
	userMailer.SetHeader("Subject", "Thank you for contacting LuxorStay")

	userBody := fmt.Sprintf("Dear %s,\n\nThank you for reaching out to LuxorStay. We have received your message and will respond within 24-48 hours.\n\nYour Message:\n%s\n\nWarm regards,\nThe LuxorStay Team", sanitizeHeaderValue(name), message)
	userMailer.SetBody("text/plain", userBody)

	dialer := smtpDialer()

	if err := dialer.DialAndSend(adminMailer); err != nil {
		return err
	}
	_ = dialer.DialAndSend(userMailer)
	return nil
}

// smtpDialer builds the SMTP dialer from the environment, defaulting to Gmail.
// Previously every call site hardcoded smtp.gmail.com:587, so the app could not
// be pointed at another provider without editing source.
func smtpDialer() *mail.Dialer {
	host := os.Getenv("SMTP_HOST")
	if host == "" {
		host = "smtp.gmail.com"
	}

	port := 587
	if p := os.Getenv("SMTP_PORT"); p != "" {
		if n, err := strconv.Atoi(p); err == nil {
			port = n
		}
	}

	dialer := mail.NewDialer(host, port, os.Getenv("EMAIL_USER"), os.Getenv("EMAIL_PASSWORD"))
	dialer.SSL = port == 465
	return dialer
}

func requireSenderCredentials() error {
	if os.Getenv("EMAIL_USER") == "" || os.Getenv("EMAIL_PASSWORD") == "" {
		return fmt.Errorf("email sender credentials not configured")
	}
	return nil
}

// SendNewsletterBatch delivers one campaign email by BCC, so recipient addresses
// are not exposed to each other and the send costs a single SMTP conversation.
func SendNewsletterBatch(emails []string, subject, htmlBody string) error {
	if err := requireSenderCredentials(); err != nil {
		return err
	}
	if len(emails) == 0 {
		return nil
	}

	mailer := mail.NewMessage()
	from := os.Getenv("EMAIL_USER")
	mailer.SetHeader("From", fmt.Sprintf("Luxor Holiday Home Stays <%s>", from))
	// A To: of the sender with everyone on BCC keeps the list private. Each
	// address is re-validated so nothing stored earlier can inject header lines.
	mailer.SetHeader("To", from)

	recipients := make([]string, 0, len(emails))
	for _, email := range emails {
		if safe := safeAddress(email); safe != "" {
			recipients = append(recipients, safe)
		}
	}
	if len(recipients) == 0 {
		return fmt.Errorf("no valid newsletter recipients")
	}
	mailer.SetHeader("Bcc", strings.Join(recipients, ", "))
	mailer.SetHeader("Subject", sanitizeHeaderValue(subject))
	mailer.SetBody("text/html", htmlBody)

	return smtpDialer().DialAndSend(mailer)
}
func SendCancelRequestAdminNotification(booking models.Booking, request models.CancelRequest) error {
	if err := requireSenderCredentials(); err != nil {
		return err
	}

	to := os.Getenv("CONTACT_EMAIL")
	if to == "" {
		to = os.Getenv("EMAIL_USER")
	}

	mailer := mail.NewMessage()
	mailer.SetHeader("From", fmt.Sprintf("Luxor Stay Homes <%s>", os.Getenv("EMAIL_USER")))
	mailer.SetHeader("To", to)
	mailer.SetHeader("Subject", sanitizeHeaderValue(fmt.Sprintf("Cancellation request for %s", booking.VillaName)))

	body := fmt.Sprintf(
		"A guest has requested cancellation.\n\nBooking: %s\nVilla: %s\nGuest: %s (%s)\nStay: %s to %s\nReason: %s\nRequested refund: INR %.2f (%.0f%%)\n\nReview it in the admin panel.",
		booking.ID, booking.VillaName, booking.GuestName, request.UserEmail,
		booking.CheckIn.Format("02 Jan 2006"), booking.CheckOut.Format("02 Jan 2006"),
		request.Reason, request.RefundAmount, request.RefundPercentage,
	)
	mailer.SetBody("text/plain", body)

	return smtpDialer().DialAndSend(mailer)
}

// SendCancellationDecisionEmail informs the guest whether their cancellation
// request was approved or declined.
func SendCancellationDecisionEmail(request models.CancelRequest, booking models.Booking, approved bool) error {
	if err := requireSenderCredentials(); err != nil {
		return err
	}

	to := sanitizeHeaderValue(request.UserEmail)
	if to == "" {
		to = sanitizeHeaderValue(booking.Email)
	}
	if to == "" {
		return fmt.Errorf("no recipient address for cancellation decision")
	}

	mailer := mail.NewMessage()
	mailer.SetHeader("From", fmt.Sprintf("Luxor Stay Homes <%s>", os.Getenv("EMAIL_USER")))
	mailer.SetHeader("To", to)

	var body string
	if approved {
		mailer.SetHeader("Subject", "Your cancellation request was approved")
		body = fmt.Sprintf(
			"Dear Guest,\n\nYour request to cancel booking #%s for %s has been approved.\n\nRefund: INR %.2f (%.0f%% of the amount paid)\n\nThe refund is processed to your original payment method and usually appears within 5-7 business days.\n\nThank you,\nLuxor Holiday Home Stays Team",
			booking.ID, booking.VillaName, request.RefundAmount, request.RefundPercentage,
		)
	} else {
		mailer.SetHeader("Subject", "Your cancellation request was declined")
		note := sanitizeHeaderValue(request.AdminResponse)
		if note == "" {
			note = "No note provided."
		}
		body = fmt.Sprintf(
			"Dear Guest,\n\nYour request to cancel booking #%s for %s has been declined.\n\nNote from our team: %s\n\nYour booking remains active.\n\nThank you,\nLuxor Holiday Home Stays Team",
			booking.ID, booking.VillaName, note,
		)
	}

	mailer.SetBody("text/plain", body)
	return smtpDialer().DialAndSend(mailer)
}
