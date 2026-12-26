# Build from repo root:
#   docker build -f backend/Dockerfile -t twiggy-backend:latest .

FROM golang:1.25-alpine AS builder

WORKDIR /src/backend

RUN apk add --no-cache git ca-certificates

COPY backend/go.mod backend/go.sum ./
RUN go mod download

COPY backend/ ./

RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server && \
    CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/seed ./cmd/seed

FROM alpine:3.21

RUN apk add --no-cache ca-certificates tzdata && \
    addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

COPY --from=builder /out/server /app/server
COPY --from=builder /out/seed /app/seed
COPY backend/migrations/ /app/migrations/
COPY data/restaurants.json data/dishes.json /app/data/

RUN chown -R appuser:appgroup /app

USER appuser

ENV PORT=8080 \
    DATA_DIR=/app/data \
    GIN_MODE=release \
    AUTO_MIGRATE_SEED=false

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD wget -qO- http://127.0.0.1:${PORT}/health || exit 1

CMD ["/app/server"]
