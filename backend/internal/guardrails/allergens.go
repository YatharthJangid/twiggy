package guardrails

import (
	"fmt"
	"regexp"
	"sort"
	"strings"
)

// CanonicalAllergens lists the 7 canonical allergen keys supported by Twiggy Genie.
var CanonicalAllergens = []string{
	"dairy",
	"gluten",
	"soy",
	"peanut",
	"tree_nut",
	"egg",
	"shellfish",
}

var allergenSynonyms = map[string]string{
	// dairy
	"dairy":   "dairy",
	"milk":    "dairy",
	"paneer":  "dairy",
	"cheese":  "dairy",
	"butter":  "dairy",
	"ghee":    "dairy",
	"cream":   "dairy",
	"curd":    "dairy",
	"yogurt":  "dairy",
	"yoghurt": "dairy",
	"dahi":    "dairy",
	"lactose": "dairy",
	"malai":   "dairy",
	// gluten
	"gluten":  "gluten",
	"wheat":   "gluten",
	"maida":   "gluten",
	"barley":  "gluten",
	"rye":     "gluten",
	"bread":   "gluten",
	"flour":   "gluten",
	"atta":    "gluten",
	// soy
	"soy":      "soy",
	"soya":     "soy",
	"soybean":  "soy",
	"soybeans": "soy",
	"tofu":     "soy",
	"edamame":  "soy",
	// peanut
	"peanut":     "peanut",
	"peanuts":    "peanut",
	"groundnut":  "peanut",
	"groundnuts": "peanut",
	"moongphali": "peanut",
	// tree_nut
	"tree_nut":   "tree_nut",
	"tree_nuts":  "tree_nut",
	"treenut":    "tree_nut",
	"treenuts":   "tree_nut",
	"tree nut":   "tree_nut",
	"tree nuts":  "tree_nut",
	"nut":        "tree_nut",
	"nuts":       "tree_nut",
	"cashew":     "tree_nut",
	"cashews":    "tree_nut",
	"kaju":       "tree_nut",
	"almond":     "tree_nut",
	"almonds":    "tree_nut",
	"badam":      "tree_nut",
	"walnut":     "tree_nut",
	"walnuts":    "tree_nut",
	"pistachio":  "tree_nut",
	"pistachios": "tree_nut",
	"pista":      "tree_nut",
	"hazelnut":   "tree_nut",
	"hazelnuts":  "tree_nut",
	"pecan":      "tree_nut",
	"pecans":     "tree_nut",
	// egg
	"egg":      "egg",
	"eggs":     "egg",
	"anda":     "egg",
	"omelette": "egg",
	"omelet":   "egg",
	// shellfish
	"shellfish": "shellfish",
	"prawn":     "shellfish",
	"prawns":    "shellfish",
	"shrimp":    "shellfish",
	"shrimps":   "shellfish",
	"crab":      "shellfish",
	"crabs":     "shellfish",
	"lobster":   "shellfish",
	"mussel":    "shellfish",
	"mussels":   "shellfish",
	"clam":      "shellfish",
	"clams":     "shellfish",
	"oyster":    "shellfish",
	"oysters":   "shellfish",
	"scallop":   "shellfish",
	"scallops":  "shellfish",
}

// Word-boundary keyword regexes per canonical allergen for dish name scanning.
var dishNameAllergenPatterns = map[string]*regexp.Regexp{
	"dairy":     regexp.MustCompile(`(?i)\b(milk|paneer|cheese|butter|ghee|cream|curd|yogurt|yoghurt|dahi|malai|makhani|rasmalai)\b`),
	"gluten":    regexp.MustCompile(`(?i)\b(wheat|maida|gluten|paratha|bhature|naan|roti|pav|bread|noodles|pasta)\b`),
	"soy":       regexp.MustCompile(`(?i)\b(soy|soya|soybean|tofu|edamame|manchurian)\b`),
	"peanut":    regexp.MustCompile(`(?i)\b(peanuts?|groundnuts?|moongphali)\b`),
	"tree_nut":  regexp.MustCompile(`(?i)\b(tree\s*nuts?|cashews?|kaju|almonds?|badam|walnuts?|pistachios?|pista|hazelnuts?|pecans?)\b`),
	"egg":       regexp.MustCompile(`(?i)\b(eggs?|omelettes?|omelets?|anda)\b`),
	"shellfish": regexp.MustCompile(`(?i)\b(shellfish|prawns?|shrimps?|crabs?|lobsters?|mussels?|clams?|oysters?|scallops?)\b`),
}

// NormalizeAllergen maps a raw allergen string to one of the 7 canonical keys.
// Unknown values are lowercased/trimmed and returned with recognized=false.
func NormalizeAllergen(raw string) (string, bool) {
	s := strings.ToLower(strings.TrimSpace(raw))
	s = strings.Join(strings.Fields(s), " ")
	if canon, ok := allergenSynonyms[s]; ok {
		return canon, true
	}
	underscored := strings.ReplaceAll(strings.ReplaceAll(s, "-", "_"), " ", "_")
	if canon, ok := allergenSynonyms[underscored]; ok {
		return canon, true
	}
	return underscored, false
}

// NormalizeAllergens normalizes and deduplicates a slice of allergen strings.
func NormalizeAllergens(raw []string) []string {
	seen := make(map[string]struct{}, len(raw))
	out := make([]string, 0, len(raw))
	for _, item := range raw {
		if strings.TrimSpace(item) == "" {
			continue
		}
		canon, _ := NormalizeAllergen(item)
		if _, exists := seen[canon]; exists {
			continue
		}
		seen[canon] = struct{}{}
		out = append(out, canon)
	}
	sort.Strings(out)
	return out
}

// CheckAllergenSafety checks:
//  (a) dish allergens[] normalized against user allergens[]
//  (b) if user has "egg" allergen, blocks veg_type == "egg"
//  (c) word-boundary keyword scan of dishName
// Returns (safe, matchedAllergen, reason).
func CheckAllergenSafety(userAllergens []string, dishAllergens []string, vegType string, dishName string) (bool, string, string) {
	normUser := NormalizeAllergens(userAllergens)
	if len(normUser) == 0 {
		return true, "", ""
	}
	userSet := make(map[string]struct{}, len(normUser))
	for _, a := range normUser {
		userSet[a] = struct{}{}
	}

	// (a) Explicit dish allergen list
	for _, da := range NormalizeAllergens(dishAllergens) {
		if _, blocked := userSet[da]; blocked {
			return false, da, fmt.Sprintf("dish contains %s allergen", da)
		}
	}

	// (b) veg_type == "egg" vs egg allergen
	if _, hasEgg := userSet["egg"]; hasEgg && NormalizeVegType(vegType) == "egg" {
		return false, "egg", "dish veg_type is egg and user is allergic to egg"
	}

	// (c) Word-boundary keyword scan on dish name
	for _, ua := range normUser {
		if re, ok := dishNameAllergenPatterns[ua]; ok {
			if match := re.FindString(dishName); match != "" {
				return false, ua, fmt.Sprintf("dish name %q matches %s allergen keyword %q", dishName, ua, match)
			}
		}
	}

	return true, "", ""
}

// CheckDishSafety runs both the diet hierarchy check and the 7-allergen firewall.
// Returns (safe, code, reason) where code is "", "DIET_VIOLATION", or "ALLERGEN_VIOLATION".
func CheckDishSafety(userDiet string, userAllergens []string, vegType string, jainFriendly bool, dishAllergens []string, dishName string) (bool, string, string) {
	if ok, reason := CheckDietAllowed(userDiet, vegType, jainFriendly); !ok {
		return false, "DIET_VIOLATION", reason
	}
	if ok, _, reason := CheckAllergenSafety(userAllergens, dishAllergens, vegType, dishName); !ok {
		return false, "ALLERGEN_VIOLATION", reason
	}
	return true, "", ""
}
