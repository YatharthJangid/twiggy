package service

import (
	"sync"
)

// OrderEventBus provides thread-safe in-memory pub/sub for SSE order updates.
type OrderEventBus struct {
	mu   sync.RWMutex
	subs map[string]map[chan OrderDTO]struct{}
}

func NewOrderEventBus() *OrderEventBus {
	return &OrderEventBus{
		subs: make(map[string]map[chan OrderDTO]struct{}),
	}
}

func (b *OrderEventBus) Subscribe(orderID string) (chan OrderDTO, func()) {
	ch := make(chan OrderDTO, 8)
	b.mu.Lock()
	if _, ok := b.subs[orderID]; !ok {
		b.subs[orderID] = make(map[chan OrderDTO]struct{})
	}
	b.subs[orderID][ch] = struct{}{}
	b.mu.Unlock()

	unsubscribe := func() {
		b.mu.Lock()
		if set, ok := b.subs[orderID]; ok {
			if _, exists := set[ch]; exists {
				delete(set, ch)
				close(ch)
			}
			if len(set) == 0 {
				delete(b.subs, orderID)
			}
		}
		b.mu.Unlock()
	}
	return ch, unsubscribe
}

func (b *OrderEventBus) Publish(order OrderDTO) {
	b.mu.RLock()
	set := b.subs[order.ID]
	for ch := range set {
		select {
		case ch <- order:
		default:
			// Drop oldest buffered event to avoid blocking publishers.
		}
	}
	b.mu.RUnlock()
}
