package utils

import (
	"regexp"
	"testing"
)

var sixDigits = regexp.MustCompile(`^[0-9]{6}$`)

func TestGenerateOTPFormatAndSpread(t *testing.T) {
	seen := map[string]bool{}
	for i := 0; i < 500; i++ {
		code := GenerateOTP()
		if !sixDigits.MatchString(code) {
			t.Fatalf("GenerateOTP returned %q, want exactly 6 digits", code)
		}
		seen[code] = true
	}
	// 6-digit space is 900k; 500 draws colliding more than a few times would mean
	// a very weak generator.
	if len(seen) < 480 {
		t.Fatalf("only %d distinct codes from 500 draws", len(seen))
	}
}

func TestHashOTPIsStableAndNotTheCode(t *testing.T) {
	h := HashOTP("123456")
	if h != HashOTP("123456") {
		t.Fatal("HashOTP is not deterministic")
	}
	if len(h) != 64 {
		t.Fatalf("expected 64 hex chars, got %d", len(h))
	}
	if h == "123456" {
		t.Fatal("hash returned the plaintext code")
	}
	if HashOTP("123457") == h {
		t.Fatal("different codes hashed equal")
	}
}
