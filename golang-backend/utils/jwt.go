package utils

import (
	"errors"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// ErrMissingJWTSecret is returned whenever JWT_SECRET is unset. There is
// deliberately no development fallback: a publicly known signing key lets
// anyone mint a token with role=admin.
var ErrMissingJWTSecret = errors.New("JWT_SECRET is not configured on the server")

// JWTSigningKey returns the HMAC key used to sign and verify tokens.
func JWTSigningKey() ([]byte, error) {
	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		return nil, ErrMissingJWTSecret
	}
	return []byte(secret), nil
}

// GenerateToken generates a JWT token for a given user ID and role
func GenerateToken(userID uuid.UUID, role string) (string, error) {
	key, err := JWTSigningKey()
	if err != nil {
		return "", err
	}

	now := time.Now()
	claims := jwt.MapClaims{
		"userId": userID.String(),
		"role":   role,
		"exp":    now.Add(7 * 24 * time.Hour).Unix(), // 7-day access-token expiry (matches the auth cookie lifetime)
		"iat":    now.Unix(),
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(key)
}
