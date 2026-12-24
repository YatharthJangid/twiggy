package config

import (
	"os"
	"strconv"
	"strings"
)

type Config struct {
	DatabaseURL        string
	Port               string
	JWTSecret          string
	SimulatorTickSec   int
	DataDir            string
	CORSAllowedOrigins []string
}

func Load() Config {
	tickSec := 10
	if v := os.Getenv("SIMULATOR_TICK_SEC"); v != "" {
		if parsed, err := strconv.Atoi(v); err == nil && parsed > 0 {
			tickSec = parsed
		}
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		dbURL = "postgres://twiggy:twiggy@localhost:5432/twiggy?sslmode=disable"
	}

	jwtSecret := os.Getenv("JWT_SECRET")
	if jwtSecret == "" {
		jwtSecret = "dev-twiggy-genie-jwt-secret-change-in-prod"
	}

	dataDir := os.Getenv("DATA_DIR")
	if dataDir == "" {
		dataDir = "./data"
	}

	origins := []string{"http://localhost:3000"}
	if raw := os.Getenv("CORS_ALLOWED_ORIGINS"); raw != "" {
		parts := strings.Split(raw, ",")
		out := make([]string, 0, len(parts))
		for _, p := range parts {
			if s := strings.TrimSpace(p); s != "" {
				out = append(out, s)
			}
		}
		if len(out) > 0 {
			origins = out
		}
	}

	return Config{
		DatabaseURL:        dbURL,
		Port:               port,
		JWTSecret:          jwtSecret,
		SimulatorTickSec:   tickSec,
		DataDir:            dataDir,
		CORSAllowedOrigins: origins,
	}
}
