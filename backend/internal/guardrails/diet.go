package guardrails

import (
	"fmt"
	"strings"
)

// NormalizeDiet maps user-supplied diet strings to canonical values:
// "jain", "veg", "eggetarian", or "nonveg".
func NormalizeDiet(raw string) (string, error) {
	s := strings.ToLower(strings.TrimSpace(raw))
	s = strings.ReplaceAll(s, "-", "")
	s = strings.ReplaceAll(s, "_", "")
	s = strings.ReplaceAll(s, " ", "")

	switch s {
	case "jain":
		return "jain", nil
	case "veg", "vegetarian", "pureveg":
		return "veg", nil
	case "egg", "eggetarian", "eggitarian":
		return "eggetarian", nil
	case "nonveg", "nonvegetarian", "all", "anything":
		return "nonveg", nil
	default:
		return "", fmt.Errorf("invalid diet %q: must be one of veg, jain, eggetarian, nonveg", raw)
	}
}

// NormalizeVegType normalizes dish veg_type to "veg", "egg", or "nonveg".
func NormalizeVegType(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	s = strings.ReplaceAll(s, "-", "")
	s = strings.ReplaceAll(s, "_", "")
	switch s {
	case "veg", "vegetarian":
		return "veg"
	case "egg":
		return "egg"
	case "nonveg", "nonvegetarian":
		return "nonveg"
	default:
		return s
	}
}

// CheckDietAllowed deterministically enforces the strict diet hierarchy:
// jain < veg < eggetarian < nonveg.
// Returns (allowed, reason).
func CheckDietAllowed(userDiet string, vegType string, jainFriendly bool) (bool, string) {
	diet, err := NormalizeDiet(userDiet)
	if err != nil {
		return false, fmt.Sprintf("unrecognized user diet %q", userDiet)
	}
	vt := NormalizeVegType(vegType)

	switch diet {
	case "jain":
		if vt == "veg" && jainFriendly {
			return true, ""
		}
		if vt != "veg" {
			return false, fmt.Sprintf("diet is jain but dish veg_type is %s", vt)
		}
		return false, "diet is jain but dish is not jain_friendly"
	case "veg":
		if vt == "veg" {
			return true, ""
		}
		return false, fmt.Sprintf("diet is veg but dish veg_type is %s", vt)
	case "eggetarian":
		if vt == "veg" || vt == "egg" {
			return true, ""
		}
		return false, fmt.Sprintf("diet is eggetarian but dish veg_type is %s", vt)
	case "nonveg":
		return true, ""
	default:
		return false, fmt.Sprintf("unsupported diet %q", diet)
	}
}
