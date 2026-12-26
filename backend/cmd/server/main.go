package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/twiggy-genie/backend/internal/auth"
	"github.com/twiggy-genie/backend/internal/bootstrap"
	"github.com/twiggy-genie/backend/internal/config"
	httpapi "github.com/twiggy-genie/backend/internal/http"
	"github.com/twiggy-genie/backend/internal/service"
)

func main() {
	cfg := config.Load()
	ctx := context.Background()

	pool, err := bootstrap.ConnectPool(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("connect postgres: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		log.Fatalf("ping postgres: %v", err)
	}

	if cfg.AutoMigrateSeed {
		log.Printf("AUTO_MIGRATE_SEED enabled: running migrations and idempotent seed via direct connection")
		adminPool, err := bootstrap.ConnectPool(ctx, cfg.DatabaseURLUnpooled)
		if err != nil {
			log.Fatalf("connect direct postgres for migrate/seed: %v", err)
		}
		if err := bootstrap.RunMigrations(ctx, adminPool); err != nil {
			adminPool.Close()
			log.Fatalf("auto migrate: %v", err)
		}
		if err := bootstrap.SeedIfNeeded(ctx, adminPool, cfg.DataDir, false); err != nil {
			adminPool.Close()
			log.Fatalf("auto seed: %v", err)
		}
		adminPool.Close()
	}

	authMgr := auth.NewManager(cfg.JWTSecret)
	svc := service.New(pool, authMgr, cfg.SimulatorTickSec)
	defer svc.Close()

	router := httpapi.NewRouter(svc, authMgr, cfg.CORSAllowedOrigins)
	srv := &http.Server{
		Addr:    ":" + cfg.Port,
		Handler: router,
	}

	go func() {
		log.Printf("Twiggy Commerce API listening on :%s (simulator tick=%ds)", cfg.Port, cfg.SimulatorTickSec)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("http server error: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdownCtx)
}
