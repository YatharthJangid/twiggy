package httpapi

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/twiggy-genie/backend/internal/auth"
	"github.com/twiggy-genie/backend/internal/mcpserver"
	"github.com/twiggy-genie/backend/internal/service"
)

func NewRouter(svc *service.Service, authMgr *auth.Manager, allowedOrigins []string) *gin.Engine {
	r := gin.Default()
	r.Use(corsMiddleware(allowedOrigins))

	r.GET("/health", func(c *gin.Context) {
		count, err := svc.HealthCheck(c.Request.Context())
		if err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "error", "error": err.Error()})
			return
		}
		c.JSON(http.StatusOK, gin.H{"status": "ok", "restaurants": count})
	})

	r.GET("/healthz", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	// Remote MCP Server (Streamable HTTP, stateless, Bearer-authenticated)
	mcpHandler := mcpserver.NewHTTPHandler(svc, authMgr, allowedOrigins)
	r.Any("/mcp", gin.WrapH(mcpHandler))

	api := r.Group("/api")
	{
		// Public auth & eval token endpoints
		api.POST("/auth/signup", func(c *gin.Context) {
			var in service.SignupInput
			if err := c.ShouldBindJSON(&in); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "code": "INVALID_JSON"})
				return
			}
			tok, prof, err := svc.Signup(c.Request.Context(), in)
			if err != nil {
				writeErr(c, err)
				return
			}
			c.JSON(http.StatusCreated, gin.H{"token": tok, "user_id": prof.ID, "profile": prof})
		})

		api.POST("/auth/login", func(c *gin.Context) {
			var in service.LoginInput
			if err := c.ShouldBindJSON(&in); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "code": "INVALID_JSON"})
				return
			}
			tok, prof, err := svc.Login(c.Request.Context(), in)
			if err != nil {
				writeErr(c, err)
				return
			}
			c.JSON(http.StatusOK, gin.H{"token": tok, "user_id": prof.ID, "profile": prof})
		})

		api.POST("/eval/token", func(c *gin.Context) {
			var in service.EvalTokenInput
			if err := c.ShouldBindJSON(&in); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "code": "INVALID_JSON"})
				return
			}
			tok, uid, prof, err := svc.CreateEvalToken(c.Request.Context(), in)
			if err != nil {
				writeErr(c, err)
				return
			}
			c.JSON(http.StatusCreated, gin.H{"token": tok, "user_id": uid.String(), "profile": prof})
		})

		// Public group-order share-code routes (friends can join without signup)
		api.GET("/groups/:code", func(c *gin.Context) {
			group, err := svc.GetGroup(c.Request.Context(), c.Param("code"))
			if err != nil {
				writeErr(c, err)
				return
			}
			c.JSON(http.StatusOK, group)
		})

		api.POST("/groups/:code/items", func(c *gin.Context) {
			var in service.AddGroupItemInput
			if err := c.ShouldBindJSON(&in); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "code": "INVALID_JSON"})
				return
			}
			group, err := svc.AddGroupItem(c.Request.Context(), c.Param("code"), in)
			if err != nil {
				writeErr(c, err)
				return
			}
			c.JSON(http.StatusOK, group)
		})

		api.GET("/groups/:code/stream", func(c *gin.Context) {
			code := strings.ToUpper(strings.TrimSpace(c.Param("code")))
			current, err := svc.GetGroup(c.Request.Context(), code)
			if err != nil {
				writeErr(c, err)
				return
			}

			c.Header("Content-Type", "text/event-stream")
			c.Header("Cache-Control", "no-cache")
			c.Header("Connection", "keep-alive")
			c.Header("X-Accel-Buffering", "no")

			flusher, ok := c.Writer.(http.Flusher)
			if !ok {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "streaming unsupported"})
				return
			}

			ch, unsubscribe := svc.GroupBus().Subscribe(code)
			defer unsubscribe()

			writeSSE := func(event string, payload any) error {
				b, err := json.Marshal(payload)
				if err != nil {
					return err
				}
				if _, err := fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", event, b); err != nil {
					return err
				}
				flusher.Flush()
				return nil
			}

			if err := writeSSE("group", current); err != nil {
				return
			}
			if current.Status == "ORDERED" || current.Status == "CLOSED" {
				return
			}

			heartbeat := time.NewTicker(15 * time.Second)
			defer heartbeat.Stop()

			for {
				select {
				case <-c.Request.Context().Done():
					return
				case update, open := <-ch:
					if !open {
						return
					}
					if err := writeSSE("group", update); err != nil {
						return
					}
					if update.Status == "ORDERED" || update.Status == "CLOSED" {
						return
					}
				case <-heartbeat.C:
					if _, err := fmt.Fprintf(c.Writer, ": ping\n\n"); err != nil {
						return
					}
					flusher.Flush()
				}
			}
		})

		// Authenticated endpoints
		authed := api.Group("")
		authed.Use(authMgr.Middleware())
		{
			authed.GET("/profile", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				prof, err := svc.GetProfile(c.Request.Context(), uid)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, prof)
			})

			authed.PATCH("/profile", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				var in service.UpdateProfileInput
				if err := c.ShouldBindJSON(&in); err != nil {
					c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "code": "INVALID_JSON"})
					return
				}
				prof, err := svc.UpdateProfile(c.Request.Context(), uid, in)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, prof)
			})

			authed.GET("/restaurants", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				in := service.SearchRestaurantsInput{
					City:    c.Query("city"),
					Cuisine: c.Query("cuisine"),
					Query:   c.Query("query"),
				}
				if v := c.Query("max_price"); v != "" {
					if n, err := strconv.Atoi(v); err == nil {
						in.MaxPrice = int32(n)
					}
				}
				if v := c.Query("min_rating"); v != "" {
					if f, err := strconv.ParseFloat(v, 64); err == nil {
						in.MinRating = f
					}
				}
				if v := c.Query("max_eta_minutes"); v != "" {
					if n, err := strconv.Atoi(v); err == nil {
						in.MaxETAMinutes = n
					}
				}
				if v := c.Query("min_spice"); v != "" {
					if n, err := strconv.Atoi(v); err == nil {
						x := int32(n)
						in.MinSpice = &x
					}
				}
				if v := c.Query("max_spice"); v != "" {
					if n, err := strconv.Atoi(v); err == nil {
						x := int32(n)
						in.MaxSpice = &x
					}
				}
				if v := c.Query("open_only"); v != "" {
					b := strings.EqualFold(v, "true") || v == "1"
					in.OpenOnly = &b
				}
				if v := c.Query("limit"); v != "" {
					if n, err := strconv.Atoi(v); err == nil && n > 0 {
						in.Limit = n
					}
				}
				res, err := svc.SearchRestaurants(c.Request.Context(), uid, in)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, gin.H{"restaurants": res})
			})

			authed.GET("/restaurants/:id/menu", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				safeOnly := strings.EqualFold(c.Query("safe_only"), "true") || c.Query("safe_only") == "1"
				menu, err := svc.GetMenu(c.Request.Context(), uid, c.Param("id"), safeOnly)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, menu)
			})

			authed.GET("/cart", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				cart, err := svc.ViewCart(c.Request.Context(), uid)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, cart)
			})

			authed.POST("/cart/items", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				var in service.AddToCartInput
				if err := c.ShouldBindJSON(&in); err != nil {
					c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "code": "INVALID_JSON"})
					return
				}
				cart, err := svc.AddToCart(c.Request.Context(), uid, in)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, cart)
			})

			authed.POST("/orders/preview", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				preview, err := svc.PreviewOrder(c.Request.Context(), uid)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, preview)
			})

			authed.POST("/orders", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				var in service.PlaceOrderInput
				if err := c.ShouldBindJSON(&in); err != nil {
					c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "code": "INVALID_JSON"})
					return
				}
				order, err := svc.PlaceOrder(c.Request.Context(), uid, in)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusCreated, order)
			})

			authed.GET("/orders", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				orders, err := svc.ListOrders(c.Request.Context(), uid)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, gin.H{"orders": orders})
			})

			authed.GET("/orders/:id", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				order, err := svc.TrackOrder(c.Request.Context(), uid, c.Param("id"))
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, order)
			})

			authed.POST("/orders/:id/cancel", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				order, err := svc.CancelOrder(c.Request.Context(), uid, c.Param("id"))
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, order)
			})

			// Host-only Group Order routes
			authed.POST("/groups", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				var in service.CreateGroupInput
				if err := c.ShouldBindJSON(&in); err != nil {
					c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "code": "INVALID_JSON"})
					return
				}
				res, err := svc.CreateGroup(c.Request.Context(), uid, in)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusCreated, res)
			})

			authed.POST("/groups/:code/checkout", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				preview, err := svc.CheckoutGroup(c.Request.Context(), uid, c.Param("code"))
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusOK, preview)
			})

			authed.POST("/groups/:code/place", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				var in service.PlaceOrderInput
				if err := c.ShouldBindJSON(&in); err != nil {
					c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "code": "INVALID_JSON"})
					return
				}
				order, group, err := svc.PlaceGroupOrder(c.Request.Context(), uid, c.Param("code"), in)
				if err != nil {
					writeErr(c, err)
					return
				}
				c.JSON(http.StatusCreated, gin.H{"order": order, "group": group})
			})

			// SSE stream for live order status updates
			authed.GET("/orders/:id/stream", func(c *gin.Context) {
				uid, _ := auth.UserIDFromContext(c)
				orderID := c.Param("id")
				current, err := svc.TrackOrder(c.Request.Context(), uid, orderID)
				if err != nil {
					writeErr(c, err)
					return
				}

				c.Header("Content-Type", "text/event-stream")
				c.Header("Cache-Control", "no-cache")
				c.Header("Connection", "keep-alive")
				c.Header("X-Accel-Buffering", "no")

				flusher, ok := c.Writer.(http.Flusher)
				if !ok {
					c.JSON(http.StatusInternalServerError, gin.H{"error": "streaming unsupported"})
					return
				}

				ch, unsubscribe := svc.Bus().Subscribe(orderID)
				defer unsubscribe()

				writeSSE := func(event string, payload any) error {
					b, err := json.Marshal(payload)
					if err != nil {
						return err
					}
					if _, err := fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", event, b); err != nil {
						return err
					}
					flusher.Flush()
					return nil
				}

				if err := writeSSE("status", current); err != nil {
					return
				}
				if current.Status == "DELIVERED" || current.Status == "CANCELLED" {
					return
				}

				heartbeat := time.NewTicker(15 * time.Second)
				defer heartbeat.Stop()

				for {
					select {
					case <-c.Request.Context().Done():
						return
					case update, open := <-ch:
						if !open {
							return
						}
						if err := writeSSE("status", update); err != nil {
							return
						}
						if update.Status == "DELIVERED" || update.Status == "CANCELLED" {
							return
						}
					case <-heartbeat.C:
						if _, err := fmt.Fprintf(c.Writer, ": ping\n\n"); err != nil {
							return
						}
						flusher.Flush()
					}
				}
			})
		}
	}

	return r
}

func writeErr(c *gin.Context, err error) {
	status, body := service.StatusFromError(err)
	c.JSON(status, body)
}

func corsMiddleware(allowed []string) gin.HandlerFunc {
	allowAll := false
	set := make(map[string]struct{}, len(allowed))
	for _, o := range allowed {
		trimmed := strings.TrimRight(strings.TrimSpace(o), "/")
		if trimmed == "*" {
			allowAll = true
		}
		if trimmed != "" {
			set[trimmed] = struct{}{}
		}
	}
	return func(c *gin.Context) {
		// /mcp handles its own open CORS headers including MCP-specific headers.
		if c.Request.URL.Path == "/mcp" {
			c.Next()
			return
		}
		origin := strings.TrimRight(c.GetHeader("Origin"), "/")
		if origin != "" {
			c.Header("Vary", "Origin")
			if allowAll {
				c.Header("Access-Control-Allow-Origin", origin)
			} else if _, ok := set[origin]; ok {
				c.Header("Access-Control-Allow-Origin", origin)
			}
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Access-Control-Allow-Headers", "Authorization, Content-Type")
			c.Header("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS")
		}
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}
