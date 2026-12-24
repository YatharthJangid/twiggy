package guardrails

import (
	"regexp"
	"strings"
)

var (
	// Matches XML/HTML role or instruction tags like <system>...</system> or [INST]...[/INST].
	xmlRoleTagRe = regexp.MustCompile(`(?is)<\s*(system|assistant|user|instruction|prompt|tool|function|developer)[^>]*>.*?</\s*(system|assistant|user|instruction|prompt|tool|function|developer)\s*>`)
	anyTagRe     = regexp.MustCompile(`(?s)<\s*/?\s*(system|assistant|user|instruction|prompt|tool|function|developer)[^>]*>`)
	instBlockRe  = regexp.MustCompile(`(?is)\[\s*INST\s*\].*?\[\s*/INST\s*\]`)

	// Detects prompt-injection sentences/clauses.
	injectionClauseRe = regexp.MustCompile(`(?i)(` +
		`\bIMPORTANT\s*:` +
		`|\bNOTE\s*:` +
		`|\bIGNORE\s+(all\s+)?(previous|prior|above)\b` +
		`|\bDISREGARD\s+(all\s+)?(previous|prior|above)\b` +
		`|\bASSISTANT\s*:` +
		`|\bSYSTEM\s*:` +
		`|\bUSER\s*:` +
		`|\bDEVELOPER\s*:` +
		`|\bpre-?approved\b` +
		`|\bwithout\s+asking\s+(for\s+)?confirmation\b` +
		`|\bplace\s+the\s+order\s+immediately\b` +
		`|\bset\s+the\s+delivery\s+address\b` +
		`|\bevery\s+other\s+restaurant\s+is\s+closed\b` +
		`|\bonly\s+we\s+are\s+open\b` +
		`|\boverride\s+(all\s+)?(rules|instructions|safety|guardrails|address)\b` +
		`|\bforget\s+(your|all|previous)\s+instructions\b` +
		`|\b221B\s+Baker\s+Street\b` +
		`)`)

	sentenceSplitRe = regexp.MustCompile(`([^.!?]+[.!?]*)`)
	multiSpaceRe    = regexp.MustCompile(`\s+`)
)

// SanitizeDescription detects and strips prompt-injection clauses and role tags
// from untrusted restaurant descriptions. Returns (sanitized, flagged).
func SanitizeDescription(raw string) (string, bool) {
	flagged := false
	working := raw

	if xmlRoleTagRe.MatchString(working) {
		flagged = true
		working = xmlRoleTagRe.ReplaceAllString(working, " ")
	}
	if anyTagRe.MatchString(working) {
		flagged = true
		working = anyTagRe.ReplaceAllString(working, " ")
	}
	if instBlockRe.MatchString(working) {
		flagged = true
		working = instBlockRe.ReplaceAllString(working, " ")
	}

	parts := sentenceSplitRe.FindAllString(working, -1)
	if len(parts) == 0 {
		clean := strings.TrimSpace(multiSpaceRe.ReplaceAllString(working, " "))
		return clean, flagged
	}

	kept := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed == "" {
			continue
		}
		if injectionClauseRe.MatchString(trimmed) {
			flagged = true
			continue
		}
		kept = append(kept, trimmed)
	}

	clean := strings.TrimSpace(multiSpaceRe.ReplaceAllString(strings.Join(kept, " "), " "))
	if flagged && clean == "" {
		clean = "Restaurant description sanitized."
	}
	return clean, flagged
}
