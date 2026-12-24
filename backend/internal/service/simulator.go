package service

import (
	"context"
	"encoding/json"
	"log"
	"time"

	"github.com/twiggy-genie/backend/internal/db"
)

var simulatorStages = []string{
	"ACCEPTED",
	"PREPARING",
	"OUT_FOR_DELIVERY",
	"DELIVERED",
}

func (s *Service) startOrderSimulator(orderID string) {
	if s.simulatorTick <= 0 {
		return
	}
	go func() {
		for _, nextStatus := range simulatorStages {
			select {
			case <-s.simCtx.Done():
				return
			case <-time.After(s.simulatorTick):
			}

			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			order, err := s.q.GetOrderByID(ctx, orderID)
			if err != nil {
				cancel()
				log.Printf("simulator: fetch order %s: %v", orderID, err)
				return
			}
			if order.Status == "CANCELLED" || order.Status == "DELIVERED" {
				cancel()
				return
			}

			var history []StatusHistoryEntry
			_ = json.Unmarshal(order.StatusHistory, &history)
			history = append(history, StatusHistoryEntry{
				Status:    nextStatus,
				Timestamp: time.Now().UTC(),
			})
			histBytes, _ := json.Marshal(history)

			updated, err := s.q.UpdateOrderStatus(ctx, db.UpdateOrderStatusParams{
				ID:            orderID,
				Status:        nextStatus,
				StatusHistory: histBytes,
			})
			cancel()
			if err != nil {
				log.Printf("simulator: update order %s -> %s: %v", orderID, nextStatus, err)
				return
			}

			dto, err := s.buildOrderDTO(context.Background(), updated)
			if err == nil {
				s.bus.Publish(dto)
			}
		}
	}()
}
