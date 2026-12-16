package main

import (
	"crypto/rand"
	"encoding/base64"
	"errors"
	"log"
	"os"

	"luxorholidayhomes/backend/database"
	"luxorholidayhomes/backend/models"
	"luxorholidayhomes/backend/utils"

	"github.com/joho/godotenv"
	"gorm.io/gorm"
)

func main() {
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found")
	}

	database.ConnectDB()
	if database.DB == nil {
		log.Fatal("Database is not connected; cannot seed admin")
	}

	email := os.Getenv("ADMIN_EMAIL")
	if email == "" {
		email = "luxorholidayhomestays@gmail.com"
	}

	password := os.Getenv("ADMIN_PASSWORD")
	generated := ""
	if password == "" {
		// Never fall back to a known default password for an admin account.
		buf := make([]byte, 18)
		if _, err := rand.Read(buf); err != nil {
			log.Fatalf("Could not generate an admin password: %v", err)
		}
		generated = base64.RawStdEncoding.EncodeToString(buf)
		password = generated
	}

	hash, err := utils.HashPassword(password)
	if err != nil {
		log.Fatalf("Could not hash the admin password: %v", err)
	}

	var existing models.User
	result := database.DB.Where("email = ?", email).First(&existing)
	if result.Error == nil {
		if err := database.DB.Model(&existing).Updates(map[string]interface{}{
			"password_hash": hash,
			"role":          "admin",
			"is_verified":   true,
		}).Error; err != nil {
			log.Fatalf("Could not update the existing admin: %v", err)
		}
		log.Printf("Admin user updated: %s", email)
	} else if errors.Is(result.Error, gorm.ErrRecordNotFound) {
		admin := models.User{
			Name:         "Admin User",
			Email:        &email,
			PasswordHash: &hash,
			Role:         "admin",
			IsVerified:   true,
			IsActive:     true,
		}
		if err := database.DB.Create(&admin).Error; err != nil {
			log.Fatalf("Failed to create admin: %v", err)
		}
		log.Printf("Admin user seeded: %s", email)
	} else {
		log.Fatalf("Failed to look up the admin: %v", result.Error)
	}

	if generated != "" {
		log.Printf("No ADMIN_PASSWORD was set. One-time admin password for %s: %s", email, generated)
		log.Println("Set ADMIN_PASSWORD and re-run to avoid printing it again.")
	} else {
		log.Printf("Admin password for %s was taken from ADMIN_PASSWORD.", email)
	}
}
