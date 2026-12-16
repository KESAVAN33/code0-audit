package main

import (
	"fmt"
	"log"
	"os"

	"luxorholidayhomes/backend/app"

	"github.com/joho/godotenv"
)

func main() {
	// Load environment variables
	err := godotenv.Load()
	if err != nil {
		log.Println("No .env file found, relying on system environment variables")
	}

	serverApp := app.CreateApp()

	// Get port from environment variable or use a default
	port := os.Getenv("PORT")
	if port == "" {
		port = "9000" // Default port
	}

	log.Printf("Server is starting on port %s", port)
	log.Fatal(serverApp.Listen(fmt.Sprintf(":%s", port)))
}
