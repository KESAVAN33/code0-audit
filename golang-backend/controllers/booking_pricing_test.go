package controllers

import (
	"math"
	"testing"
	"time"

	"luxorholidayhomes/backend/models"
)

func dated(s string) time.Time {
	t, err := time.Parse("2006-01-02", s)
	if err != nil {
		panic(err)
	}
	return t
}

func TestPriceBookingWeekendIsSaturdayAndSundayOnly(t *testing.T) {
	// 2026-01-01 is a Thursday, so 02=Fri 03=Sat 04=Sun 05=Mon.
	villa := models.Villa{Price: 10000, WeekdayPrice: 10000, WeekendPrice: 20000}

	breakdown := PriceBooking(villa, dated("2026-01-02"), dated("2026-01-05"))

	// Nights: Fri (weekday), Sat (weekend), Sun (weekend). Friday must NOT be a
	// weekend night -- that was the old behaviour.
	if breakdown.Nights != 3 {
		t.Fatalf("nights = %d, want 3", breakdown.Nights)
	}
	if want := 50000.0; breakdown.Base != want {
		t.Fatalf("base = %v, want %v", breakdown.Base, want)
	}
	if breakdown.PerNight[0].Date != "2026-01-02" {
		t.Fatalf("first night date = %s, want 2026-01-02", breakdown.PerNight[0].Date)
	}
	if breakdown.PerNight[0].IsWeekend {
		t.Error("Friday was priced as a weekend night")
	}
	if !breakdown.PerNight[1].IsWeekend || !breakdown.PerNight[2].IsWeekend {
		t.Error("Saturday and Sunday nights must be weekend nights")
	}
}

func TestPriceBookingAppliesServiceFeeAndGSTOnce(t *testing.T) {
	villa := models.Villa{Price: 10000, WeekdayPrice: 10000, WeekendPrice: 20000}

	// Three plain weekday nights: base 30000, fee 1500, GST (30000+1500)*0.18=5670.
	breakdown := PriceBooking(villa, dated("2026-01-05"), dated("2026-01-08"))

	if breakdown.Base != 30000 {
		t.Fatalf("base = %v, want 30000", breakdown.Base)
	}
	if breakdown.ServiceFee != 1500 {
		t.Fatalf("serviceFee = %v, want 1500", breakdown.ServiceFee)
	}
	if breakdown.GstAmount != 5670 {
		t.Fatalf("gstAmount = %v, want 5670", breakdown.GstAmount)
	}
	if breakdown.Total != 37170 {
		t.Fatalf("total = %v, want 37170", breakdown.Total)
	}

	// The invoice in utils/pdf.go inverts the tax as Total/1.18; assert the parts
	// reconcile so a receipt can never disagree with what was charged.
	if math.Abs((breakdown.Base+breakdown.ServiceFee+breakdown.GstAmount)-breakdown.Total) > 0.01 {
		t.Fatal("breakdown parts do not sum to the total")
	}
}

func TestPriceBookingRejectsNonPositiveStay(t *testing.T) {
	villa := models.Villa{Price: 10000}

	if b := PriceBooking(villa, dated("2026-01-08"), dated("2026-01-08")); b.Nights != 0 || b.Total != 0 {
		t.Fatalf("same-day stay should price to nothing, got %+v", b)
	}
	if b := PriceBooking(villa, dated("2026-01-09"), dated("2026-01-08")); b.Nights != 0 {
		t.Fatalf("reversed dates should price to nothing, got %+v", b)
	}
}

func TestPriceBookingFallsBackToPriceWhenTiersMissing(t *testing.T) {
	villa := models.Villa{Price: 15000}
	breakdown := PriceBooking(villa, dated("2026-01-03"), dated("2026-01-04"))
	if breakdown.Base != 15000 {
		t.Fatalf("base = %v, want 15000", breakdown.Base)
	}
}

func TestOpalVillaPDFCalculations(t *testing.T) {
	opal := models.Villa{Name: "Opal Villa", Price: 40000}

	// 1. Friday-Saturday, 2 nights -> Rs. 110,000 (Friday 45k + Saturday 65k)
	// 2026-01-02 (Fri) to 2026-01-04 (Sun)
	b1 := PriceBooking(opal, dated("2026-01-02"), dated("2026-01-04"))
	if b1.Nights != 2 || b1.Base != 110000 {
		t.Fatalf("Friday-Saturday 2 nights base = %v, want 110000", b1.Base)
	}

	// 2. Friday-Sunday, 3 nights -> Rs. 155,000 (Fri 45k + Sat 65k + Sun 45k)
	// 2026-01-02 (Fri) to 2026-01-05 (Mon)
	b2 := PriceBooking(opal, dated("2026-01-02"), dated("2026-01-05"))
	if b2.Nights != 3 || b2.Base != 155000 {
		t.Fatalf("Friday-Sunday 3 nights base = %v, want 155000", b2.Base)
	}

	// 3. Thursday-Sunday, 4 nights -> Normal Rs. 195,000 (Thu 40k + Fri 45k + Sat 65k + Sun 45k),
	// Discount 5% (-Rs. 9,750), Final accommodation base Rs. 185,250
	// 2026-01-01 (Thu) to 2026-01-05 (Mon)
	b3 := PriceBooking(opal, dated("2026-01-01"), dated("2026-01-05"))
	if b3.Nights != 4 || b3.DiscountAmount != 9750 || b3.Base != 185250 {
		t.Fatalf("Thursday-Sunday 4 nights base = %v, discount = %v (want 185250, 9750)", b3.Base, b3.DiscountAmount)
	}

	// 4. Monday-Sunday, 7 nights -> Normal Rs. 315,000, Discount 10% (-Rs. 31,500), Final base Rs. 283,500
	// 2026-01-05 (Mon) to 2026-01-12 (Mon)
	b4 := PriceBooking(opal, dated("2026-01-05"), dated("2026-01-12"))
	if b4.Nights != 7 || b4.DiscountAmount != 31500 || b4.Base != 283500 {
		t.Fatalf("Monday-Sunday 7 nights base = %v, discount = %v (want 283500, 31500)", b4.Base, b4.DiscountAmount)
	}

	// 5. 7 nights + Horizon Suite -> Villa Rs. 315,000 + Suite Rs. 175,000, Discount 10% on villa only (-Rs. 31,500), Final accommodation base Rs. 458,500
	b5 := PriceBooking(opal, dated("2026-01-05"), dated("2026-01-12"), PriceOptions{IncludeHorizonSuite: true})
	if b5.Nights != 7 || b5.DiscountAmount != 31500 || b5.Base != 458500 {
		t.Fatalf("7 nights + Horizon Suite base = %v, discount = %v (want 458500, 31500)", b5.Base, b5.DiscountAmount)
	}

	// 6. Midweek Couple's Retreat - Regular Room -> Rs. 35,000 / night
	b6 := PriceBooking(opal, dated("2026-01-05"), dated("2026-01-07"), PriceOptions{Package: "midweek_couple_regular"})
	if b6.Nights != 2 || b6.Base != 70000 {
		t.Fatalf("Midweek Couple Retreat base = %v, want 70000", b6.Base)
	}

	// 7. Midweek Couple's Retreat + Horizon Suite -> Rs. 60,000 / night
	b7 := PriceBooking(opal, dated("2026-01-05"), dated("2026-01-07"), PriceOptions{Package: "midweek_couple_horizon"})
	if b7.Nights != 2 || b7.Base != 120000 {
		t.Fatalf("Midweek Couple Retreat + Horizon Suite base = %v, want 120000", b7.Base)
	}
}
