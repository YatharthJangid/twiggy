package main

import (
	"context"
	"log"

	"github.com/twiggy-genie/backend/internal/bootstrap"
	"github.com/twiggy-genie/backend/internal/config"
)

func main() {
	cfg := config.Load()
	ctx := context.Background()

	pool, err := bootstrap.ConnectPool(ctx, cfg.DatabaseURLUnpooled)
	if err != nil {
		log.Fatalf("connect db: %v", err)
	}
	defer pool.Close()

	if err := bootstrap.RunMigrations(ctx, pool); err != nil {
		log.Fatalf("migrate failed: %v", err)
	}
}
