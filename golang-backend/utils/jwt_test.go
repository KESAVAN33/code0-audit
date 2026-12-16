package utils

import (
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

func TestGenerateTokenRequiresSecret(t *testing.T) {
	t.Setenv("JWT_SECRET", "")
	if _, err := GenerateToken(uuid.New(), "admin"); err != ErrMissingJWTSecret {
		t.Fatalf("expected ErrMissingJWTSecret, got %v", err)
	}
}

func TestTokenRoundTripRejectsWrongKey(t *testing.T) {
	t.Setenv("JWT_SECRET", "secret-used-only-for-this-test")

	userID := uuid.New()
	tokenString, err := GenerateToken(userID, "admin")
	if err != nil {
		t.Fatalf("GenerateToken: %v", err)
	}

	claims := parseWith(t, tokenString, "secret-used-only-for-this-test")
	if claims["userId"] != userID.String() {
		t.Fatalf("userId claim = %v, want %v", claims["userId"], userID.String())
	}
	if claims["role"] != "admin" {
		t.Fatalf("role claim = %v, want admin", claims["role"])
	}

	// A different signing key must never validate.
	if _, err := jwt.Parse(tokenString, func(*jwt.Token) (interface{}, error) {
		return []byte("a-different-secret-key"), nil
	}, jwt.WithValidMethods([]string{"HS256"})); err == nil {
		t.Fatal("token verified against the wrong signing key")
	}
}

func TestExpiredTokenRejected(t *testing.T) {
	t.Setenv("JWT_SECRET", "secret-used-only-for-this-test")
	key, _ := JWTSigningKey()

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"userId": uuid.New().String(),
		"role":   "admin",
		"exp":    time.Now().Add(-time.Hour).Unix(),
	})
	signed, err := token.SignedString(key)
	if err != nil {
		t.Fatalf("SignedString: %v", err)
	}

	if _, err := jwt.Parse(signed, func(*jwt.Token) (interface{}, error) {
		return key, nil
	}, jwt.WithValidMethods([]string{"HS256"})); err == nil {
		t.Fatal("expired token was accepted")
	}
}

func TestAlgorithmNoneIsRejected(t *testing.T) {
	t.Setenv("JWT_SECRET", "secret-used-only-for-this-test")

	// Forged with alg=none, as an algorithm-confusion attack would.
	token := jwt.NewWithClaims(jwt.SigningMethodNone, jwt.MapClaims{
		"userId": uuid.New().String(),
		"role":   "admin",
		"exp":    time.Now().Add(time.Hour).Unix(),
	})
	signed, err := token.SignedString(jwt.UnsafeAllowNoneSignatureType)
	if err != nil {
		t.Fatalf("SignedString: %v", err)
	}

	if _, err := jwt.Parse(signed, func(*jwt.Token) (interface{}, error) {
		return []byte("secret-used-only-for-this-test"), nil
	}, jwt.WithValidMethods([]string{"HS256"})); err == nil {
		t.Fatal("alg=none token was accepted")
	}
}

func parseWith(t *testing.T, tokenString, secret string) jwt.MapClaims {
	t.Helper()
	token, err := jwt.Parse(tokenString, func(*jwt.Token) (interface{}, error) {
		return []byte(secret), nil
	}, jwt.WithValidMethods([]string{"HS256"}))
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		t.Fatal("claims are not MapClaims")
	}
	return claims
}
