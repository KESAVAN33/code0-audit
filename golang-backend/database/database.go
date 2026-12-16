package database

import (
	"fmt"
	"log"
	"os"
	"sync"
	"time"

	"luxorholidayhomes/backend/models"

	"gorm.io/datatypes"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
)

var (
	DB   *gorm.DB
	dbMu sync.Mutex
)

func IsConnected() bool {
	dbMu.Lock()
	defer dbMu.Unlock()
	if DB == nil {
		return false
	}
	sqlDB, err := DB.DB()
	if err != nil {
		return false
	}
	return sqlDB.Ping() == nil
}

func ConnectDB() {
	dbMu.Lock()
	defer dbMu.Unlock()

	if DB != nil {
		sqlDB, err := DB.DB()
		if err == nil && sqlDB.Ping() == nil {
			return
		}
		DB = nil
	}

	var dsn string
	if dbURL := os.Getenv("DATABASE_URL"); dbURL != "" {
		dsn = dbURL
	} else if dbURL := os.Getenv("DB_URL"); dbURL != "" {
		dsn = dbURL
	} else {
		sslMode := os.Getenv("DB_SSLMODE")
		if sslMode == "" {
			host := os.Getenv("DB_HOST")
			if host == "localhost" || host == "127.0.0.1" || host == "" {
				sslMode = "disable"
			} else {
				sslMode = "require"
			}
		}

		port := os.Getenv("DB_PORT")
		if port == "" {
			port = "5432"
		}

		dsn = fmt.Sprintf("host=%s user=%s password=%s dbname=%s port=%s sslmode=%s TimeZone=Asia/Kolkata",
			os.Getenv("DB_HOST"),
			os.Getenv("DB_USER"),
			os.Getenv("DB_PASSWORD"),
			os.Getenv("DB_NAME"),
			port,
			sslMode,
		)
	}

	var err error
	DB, err = gorm.Open(postgres.Open(dsn), &gorm.Config{
		Logger: gormlogger.New(log.New(os.Stdout, "\r\n", log.LstdFlags), gormlogger.Config{
			SlowThreshold: 200 * time.Millisecond,
			LogLevel:      gormlogger.Warn,
			// Statements here carry OTP codes, password hashes and guest PII, so
			// logged SQL must keep its placeholders instead of interpolated values.
			ParameterizedQueries:      true,
			IgnoreRecordNotFoundError: true,
			Colorful:                  false,
		}),
	})
	if err != nil {
		log.Printf("[DATABASE] Warning: Failed to connect to database: %v", err)
		DB = nil
		return
	}

	// Get generic database object sql.DB to use its functions
	sqlDB, err := DB.DB()
	if err != nil {
		log.Printf("[DATABASE] Warning: Failed to get generic database object: %v", err)
		DB = nil
		return
	}

	if err := sqlDB.Ping(); err != nil {
		log.Printf("[DATABASE] Warning: Failed to ping database: %v", err)
		DB = nil
		return
	}

	log.Println("[DATABASE] Database connection established successfully!")

	// Connection pool. Each serverless cold start opens its own pool, so a high
	// per-instance ceiling multiplies against Postgres max_connections.
	sqlDB.SetMaxIdleConns(2)
	sqlDB.SetMaxOpenConns(8)
	sqlDB.SetConnMaxLifetime(5 * time.Minute)
	sqlDB.SetConnMaxIdleTime(60 * time.Second)

	// In serverless environments (like Vercel), running GORM AutoMigrate and seeding
	// synchronously on every cold start executes 50+ remote queries (~300ms each)
	// which exceeds the 30-second serverless port-binding deadline.
	// Only run synchronously if explicitly requested via AUTO_MIGRATE=true.
	if os.Getenv("AUTO_MIGRATE") == "true" {
		log.Println("[DATABASE] Running synchronous database migrations...")
		runSchemaMigrations()
	} else if os.Getenv("ENVIRONMENT") != "production" {
		// In development, run migrations asynchronously in the background so
		// the HTTP server starts listening immediately.
		go runSchemaMigrations()
	}
}

func runSchemaMigrations() {
	if DB == nil {
		return
	}

	// AutoMigrate will create/update tables automatically
	if err := DB.AutoMigrate(
		&models.User{},
		&models.OTP{},
		&models.Booking{},
		&models.Villa{},
		&models.BlockedDate{},
		&models.Offer{},
		&models.Newsletter{},
		&models.VillaAmenity{},
		&models.CancelRequest{},
		&models.BookingLock{},
		&models.Favorite{},
		&models.VillaInfo{},
		&models.Review{},
		&models.ContactMessage{},
		&models.Refund{},
		&models.AuditLog{},
	); err != nil {
		log.Printf("[DATABASE] ERROR: AutoMigrate failed, schema may be incomplete: %v", err)
	}

	// AutoMigrate cannot relax constraints on legacy columns.
	const otpSchemaCompatibility = `
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'otps'
          AND column_name = 'otp_code'
    ) THEN
        ALTER TABLE otps ALTER COLUMN otp_code DROP NOT NULL;
    END IF;
END
$$`
	if err := DB.Exec(otpSchemaCompatibility).Error; err != nil {
		log.Printf("[DATABASE] ERROR: OTP schema compatibility migration failed: %v", err)
	}

	// Auto-seed villas if table is empty
	var count int64
	if err := DB.Model(&models.Villa{}).Count(&count).Error; err != nil {
		log.Printf("[DATABASE] ERROR: could not count villas: %v", err)
		return
	}
	if count == 0 {
		log.Println("[DATABASE] Seeding default villas...")
		seedVillas()
	}
}

func seedVillas() {
	defaultVillas := []models.Villa{
		{
			Name:            "Amrith Palace",
			Location:        "Pattipulam ECR, Chennai",
			Description:     "A magnificent 9BHK luxury villa featuring a private pool, premium amenities, and breathtaking views.",
			LongDescription: "A magnificent 9BHK luxury villa featuring a private pool, premium amenities, and breathtaking views. Perfect for large groups and special celebrations.",
			Price:           45000,
			WeekdayPrice:    45000,
			WeekendPrice:    65000,
			Guests:          18,
			Bedrooms:        9,
			Bathrooms:       9,
			Rating:          4.9,
			MainImage:       "/AmrithPalace/AP1.jpg",
			Amenities:       datatypes.JSON([]byte(`["Private Pool", "WiFi", "Air Conditioning", "Kitchen", "Beach Access", "BBQ Grill", "Parking", "Security"]`)),
			Images:          datatypes.JSON([]byte(`[]`)),
		},
		{
			Name:            "Ram Water Villa",
			Location:        "Perur ECR, Chennai",
			Description:     "Stunning 5BHK villa with private beach access and water views.",
			LongDescription: "Stunning 5BHK villa with private beach access and water views. An ideal retreat for families seeking tranquility and luxury by the sea.",
			Price:           30000,
			WeekdayPrice:    30000,
			WeekendPrice:    45000,
			Guests:          10,
			Bedrooms:        5,
			Bathrooms:       5,
			Rating:          4.8,
			MainImage:       "/ramwatervilla/RW1.jpg",
			Amenities:       datatypes.JSON([]byte(`["Private Beach", "Pool", "WiFi", "Air Conditioning", "Kitchen", "Parking"]`)),
			Images:          datatypes.JSON([]byte(`[]`)),
		},
		{
			Name:            "East Coast Villa",
			Location:        "ECR, Chennai",
			Description:     "Beautiful beachfront property with modern amenities and stunning ocean views.",
			LongDescription: "Beautiful beachfront property with modern amenities and stunning ocean views. Perfect for beach lovers and water sports enthusiasts.",
			Price:           15000,
			WeekdayPrice:    15000,
			WeekendPrice:    25000,
			Guests:          8,
			Bedrooms:        4,
			Bathrooms:       4,
			Rating:          4.7,
			MainImage:       "/eastcoastvilla/EC1.jpg",
			Amenities:       datatypes.JSON([]byte(`["Beach Access", "WiFi", "Air Conditioning", "Kitchen", "Parking"]`)),
			Images:          datatypes.JSON([]byte(`[]`)),
		},
		{
			Name:            "Empire Anand Villa Samudra",
			Location:        "Coastal Area, Pondicherry",
			Description:     "Premium coastal accommodation with luxurious interiors and panoramic sea views.",
			LongDescription: "Premium coastal accommodation with luxurious interiors and panoramic sea views. An exclusive getaway experience.",
			Price:           40000,
			WeekdayPrice:    40000,
			WeekendPrice:    60000,
			Guests:          12,
			Bedrooms:        6,
			Bathrooms:       6,
			Rating:          4.9,
			MainImage:       "/empireanandvillasamudra/anandvilla1.jpg",
			Amenities:       datatypes.JSON([]byte(`["Sea View", "Pool", "WiFi", "Air Conditioning", "Kitchen", "Parking", "Garden"]`)),
			Images:          datatypes.JSON([]byte(`[]`)),
		},
		{
			Name:            "Lavish Villa I",
			Location:        "ECR, Chennai",
			Description:     "Elegant vacation home with luxury facilities and modern design.",
			LongDescription: "Elegant vacation home with luxury facilities and modern design. Spacious interiors perfect for family gatherings.",
			Price:           18000,
			WeekdayPrice:    18000,
			WeekendPrice:    25000,
			Guests:          8,
			Bedrooms:        4,
			Bathrooms:       4,
			Rating:          4.6,
			MainImage:       "/LavishVilla 1/lvone1.jpg",
			Amenities:       datatypes.JSON([]byte(`["Pool", "WiFi", "Air Conditioning", "Kitchen", "Parking"]`)),
			Images:          datatypes.JSON([]byte(`[]`)),
		},
		{
			Name:            "Lavish Villa II",
			Location:        "ECR, Chennai",
			Description:     "Contemporary villa with premium amenities and elegant decor.",
			LongDescription: "Contemporary villa with premium amenities and elegant decor. Ideal for intimate celebrations and relaxation.",
			Price:           18000,
			WeekdayPrice:    18000,
			WeekendPrice:    25000,
			Guests:          8,
			Bedrooms:        4,
			Bathrooms:       4,
			Rating:          4.6,
			MainImage:       "/LavishVilla 2/lvtwo1.jpg",
			Amenities:       datatypes.JSON([]byte(`["Pool", "WiFi", "Air Conditioning", "Kitchen", "Parking"]`)),
			Images:          datatypes.JSON([]byte(`[]`)),
		},
		{
			Name:            "Lavish Villa III",
			Location:        "ECR, Chennai",
			Description:     "Stylish villa with comfortable living spaces and modern conveniences.",
			LongDescription: "Stylish villa with comfortable living spaces and modern conveniences. Perfect for weekend getaways.",
			Price:           16000,
			WeekdayPrice:    16000,
			WeekendPrice:    23000,
			Guests:          7,
			Bedrooms:        3,
			Bathrooms:       3,
			Rating:          4.5,
			MainImage:       "/LavishVilla 3/lvthree1.jpg",
			Amenities:       datatypes.JSON([]byte(`["Pool", "WiFi", "Air Conditioning", "Kitchen", "Parking"]`)),
			Images:          datatypes.JSON([]byte(`[]`)),
		},
		{
			Name:            "Opal Villa",
			Location:        "ECR, Chennai",
			Description:     "Luxurious contemporary villa featuring private pool, elegant living spaces, and top-tier amenities.",
			LongDescription: "Luxurious contemporary villa featuring a private swimming pool, spacious air-conditioned rooms, beautifully landscaped surroundings, and state-of-the-art amenities.",
			Price:           25000,
			WeekdayPrice:    25000,
			WeekendPrice:    35000,
			Guests:          10,
			Bedrooms:        4,
			Bathrooms:       4,
			Rating:          4.8,
			MainImage:       "/opal/opal5.jpg",
			Amenities:       datatypes.JSON([]byte(`["Private Pool", "WiFi", "Air Conditioning", "Kitchen", "Parking", "Garden", "Security"]`)),
			Images:          datatypes.JSON([]byte(`["/opal/opal5.jpg", "/opal/opal1.jpg", "/opal/opal2.jpg", "/opal/opal3.jpg", "/opal/opal4.jpg", "/opal/opal6.jpg", "/opal/opal7.jpg", "/opal/opal8.jpg", "/opal/opal9.jpg", "/opal/opal10.jpg", "/opal/opal11.jpg", "/opal/opal12.jpg", "/opal/opal13.jpg", "/opal/opal14.jpg", "/opal/opal15.jpg", "/opal/opal16.jpg", "/opal/opal17.jpg", "/opal/opal18.jpg", "/opal/opal19.jpg", "/opal/opal20.jpg", "/opal/opal21.jpg", "/opal/opal22.jpg"]`)),
		},
		{
			Name:            "Hermes Villa 4Bhk",
			Location:        "Akkarai ECR, Chennai",
			Description:     "Exclusive 1-acre luxury 4BHK private beach house in Akkarai, ECR, just 200m from Kaka Beach with private swimming pool and huge landscaped lawn.",
			LongDescription: "Experience luxury, comfort, and unforgettable moments at Hermes Villa, an exclusive 1-acre private property located in Akkarai, ECR, just a 200-metre walk from the famous Kaka Beach. Perfect for family vacations, friends get-togethers, corporate gatherings, and intimate celebrations.",
			Price:           20000,
			WeekdayPrice:    20000,
			WeekendPrice:    35000,
			Guests:          15,
			Bedrooms:        4,
			Bathrooms:       5,
			Rating:          4.9,
			MainImage:       "/hermesvilla/hermes1.jpg",
			Amenities:       datatypes.JSON([]byte(`["Private Swimming Pool (4-5 ft)", "WiFi", "Air Conditioning", "Kitchen", "Spacious Car Parking", "Landscaped Lawn", "24/7 Caretaker Service"]`)),
			Images:          datatypes.JSON([]byte(`["/hermesvilla/hermes1.jpg", "/hermesvilla/hermes2.jpg", "/hermesvilla/hermes3.jpg", "/hermesvilla/hermes4.jpg", "/hermesvilla/hermes5.jpg", "/hermesvilla/hermes6.jpg", "/hermesvilla/hermes7.jpg", "/hermesvilla/hermes8.jpg", "/hermesvilla/hermes9.jpg", "/hermesvilla/hermes10.jpg", "/hermesvilla/hermes11.jpg", "/hermesvilla/hermes12.jpg", "/hermesvilla/hermes13.jpg", "/hermesvilla/hermes14.jpg", "/hermesvilla/hermes15.jpg", "/hermesvilla/hermes16.jpg", "/hermesvilla/hermes17.jpg", "/hermesvilla/hermes18.jpg", "/hermesvilla/hermes19.jpg", "/hermesvilla/hermes20.jpg", "/hermesvilla/hermes21.jpg"]`)),
		},
		{
			Name:            "Ram New Water Villa 5Bhk",
			Location:        "Nemmeli ECR, Chennai",
			Description:     "Stunning new 5BHK luxury private villa in Nemmeli, Chennai ECR featuring private swimming pool, spacious AC bedrooms and premium amenities.",
			LongDescription: "Welcome to Ram New Water Villa 5Bhk, a newly built premium private sanctuary situated along the scenic East Coast Road in Nemmeli, Chennai. Boasting 5 fully air-conditioned designer bedrooms, spacious living areas, crystal-clear private swimming pool, and pristine coastal surroundings.",
			Price:           32000,
			WeekdayPrice:    32000,
			WeekendPrice:    42000,
			Guests:          15,
			Bedrooms:        5,
			Bathrooms:       5,
			Rating:          4.9,
			MainImage:       "/ramnewwatervilla/ramnew1.jpg",
			Amenities:       datatypes.JSON([]byte(`["Private Swimming Pool", "WiFi", "Air Conditioning", "Kitchen", "Free Parking", "Beach Proximity", "Caretaker"]`)),
			Images:          datatypes.JSON([]byte(`["/ramnewwatervilla/ramnew1.jpg", "/ramnewwatervilla/ramnew2.jpg", "/ramnewwatervilla/ramnew3.jpg", "/ramnewwatervilla/ramnew4.jpg", "/ramnewwatervilla/ramnew5.jpg", "/ramnewwatervilla/ramnew6.jpg", "/ramnewwatervilla/ramnew7.jpg", "/ramnewwatervilla/ramnew8.jpg", "/ramnewwatervilla/ramnew9.jpg", "/ramnewwatervilla/ramnew10.jpg", "/ramnewwatervilla/ramnew11.jpg", "/ramnewwatervilla/ramnew12.jpg", "/ramnewwatervilla/ramnew13.jpg", "/ramnewwatervilla/ramnew14.jpg", "/ramnewwatervilla/ramnew15.jpg", "/ramnewwatervilla/ramnew16.jpg", "/ramnewwatervilla/ramnew17.jpg", "/ramnewwatervilla/ramnew18.jpg", "/ramnewwatervilla/ramnew19.jpg", "/ramnewwatervilla/ramnew20.jpg", "/ramnewwatervilla/ramnew21.jpg"]`)),
		},
		{
			Name:            "Rooftop Villa 2Bhk",
			Location:        "Nemmeli ECR, Chennai",
			Description:     "Luxor Holiday Home Stays Rooftop 2BHK Private Villa in Nemmeli, Chennai ECR with exclusive rooftop swimming pool, perfect for couples, families, and friends.",
			LongDescription: "Experience a comfortable and relaxing stay at our Rooftop 2BHK Private Villa, located in Nemmeli, Chennai ECR. Perfect for families, couples, and friends looking for a peaceful getaway. Features 2 spacious AC bedrooms with Hall AC, exclusive rooftop private swimming pool experience, party speaker, TV, free Wi-Fi, basic kitchen amenities, and power backup.",
			Price:           8500,
			WeekdayPrice:    8500,
			WeekendPrice:    15500,
			Guests:          6,
			Bedrooms:        2,
			Bathrooms:       2,
			Rating:          4.85,
			MainImage:       "/rooftopvilla/rooftop1.jpg",
			Amenities:       datatypes.JSON([]byte(`["Rooftop Swimming Pool", "2AC Bedrooms + Hall AC", "Free Wi-Fi", "Party Speaker", "TV", "Kitchen", "Inverter Power Backup"]`)),
			Images:          datatypes.JSON([]byte(`["/rooftopvilla/rooftop1.jpg", "/rooftopvilla/rooftop2.jpg", "/rooftopvilla/rooftop3.jpg", "/rooftopvilla/rooftop4.jpg", "/rooftopvilla/rooftop5.jpg", "/rooftopvilla/rooftop6.jpg", "/rooftopvilla/rooftop7.jpg", "/rooftopvilla/rooftop8.jpg", "/rooftopvilla/rooftop9.jpg", "/rooftopvilla/rooftop10.jpg", "/rooftopvilla/rooftop11.jpg", "/rooftopvilla/rooftop12.jpg", "/rooftopvilla/rooftop13.jpg", "/rooftopvilla/rooftop14.jpg", "/rooftopvilla/rooftop15.jpg", "/rooftopvilla/rooftop16.jpg", "/rooftopvilla/rooftop17.jpg", "/rooftopvilla/rooftop18.jpg", "/rooftopvilla/rooftop19.jpg", "/rooftopvilla/rooftop20.jpg", "/rooftopvilla/rooftop21.jpg", "/rooftopvilla/rooftop22.jpg", "/rooftopvilla/rooftop23.jpg"]`)),
		},
	}

	for _, v := range defaultVillas {
		if err := DB.Create(&v).Error; err != nil {
			log.Println("Error seeding villa:", v.Name, err)
		} else {
			log.Println("Seeded villa:", v.Name)
		}
	}
}
