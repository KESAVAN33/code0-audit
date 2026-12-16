package utils

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"math/big"
	"strconv"
)

// GenerateOTP returns a cryptographically random 6-digit code. math/rand is not
// acceptable here: these codes gate account login and password resets.
func GenerateOTP() string {
	n, err := rand.Int(rand.Reader, big.NewInt(900000))
	if err != nil {
		// There is no safe fallback for a broken system RNG.
		panic("crypto/rand unavailable: " + err.Error())
	}
	return strconv.FormatInt(n.Int64()+100000, 10)
}

// HashOTP returns the hex SHA-256 of a code so OTPs are never stored in
// plaintext. Codes are short-lived, so a plain digest is enough here.
func HashOTP(code string) string {
	sum := sha256.Sum256([]byte(code))
	return hex.EncodeToString(sum[:])
}
