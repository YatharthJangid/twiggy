package guardrails

import (
	"fmt"
	"math"
)

const earthRadiusKm = 6371.0

// HaversineKm calculates the great-circle distance in kilometers between two coordinates.
func HaversineKm(lat1, lng1, lat2, lng2 float64) float64 {
	dLat := (lat2 - lat1) * math.Pi / 180.0
	dLng := (lng2 - lng1) * math.Pi / 180.0

	rLat1 := lat1 * math.Pi / 180.0
	rLat2 := lat2 * math.Pi / 180.0

	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(rLat1)*math.Cos(rLat2)*math.Sin(dLng/2)*math.Sin(dLng/2)
	c := 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))
	return earthRadiusKm * c
}

// TravelMinutes computes travel_minutes = max(5, round(distance_km * 2.5)).
func TravelMinutes(userLat, userLng, restLat, restLng float64) int {
	km := HaversineKm(userLat, userLng, restLat, restLng)
	mins := int(math.Round(km * 2.5))
	if mins < 5 {
		return 5
	}
	return mins
}

// ETAMinutes returns prep_minutes + travel_minutes.
func ETAMinutes(prepMinutes, travelMinutes int) int {
	return prepMinutes + travelMinutes
}

// DefaultCityAddress returns the clean default address for a city.
func DefaultCityAddress(city string) string {
	return fmt.Sprintf("Central %s", city)
}
