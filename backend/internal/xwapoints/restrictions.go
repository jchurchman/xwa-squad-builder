package xwapoints

import (
	"encoding/json"
	"fmt"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/jchurchman/xwa-squad-builder/backend/internal/carddata"
)

// restrictedTag matches the keywords and sizes XWA uses to mirror the restricted list, e.g.
// "Restricted-2". They are not card properties, so they are stripped.
var restrictedTag = regexp.MustCompile(`^Restricted-(\d+)$`)

// statKeys are the keys of XWA's restrictions on a pilot's or ship's stats, which have free-text
// values (e.g. "initiative 3 or lower") and no typed rule in D8.
var statKeys = []string{"pilotStat", "shipStat"}

// RestrictionStats counts the upgrades whose XWA restrictions differ from their cards'.
type RestrictionStats struct {
	// Differing counts the upgrades whose restrictions as XWA records them differ from the
	// card's, ignoring the order of groups and of values.
	Differing int
	// Changed counts those whose recorded restrictions differ from the card's. It is lower than
	// Differing by the skipped upgrades and by those that match the card once Restricted-N tags
	// are stripped.
	Changed int
	// Skipped lists the XWS IDs of upgrades with stat restrictions, recorded with the card's.
	Skipped []string
}

// upgradeRestrictions returns the restrictions to record for an XWA upgrade, even when they match
// its card's, so that a later card import cannot change them. Restricted-N tags are stripped after
// checking that the upgrade is on the restricted list with that count. An upgrade with a stat
// restriction gets its card's restrictions.
func upgradeRestrictions(xwaID string, u upgradeEntry, card carddata.Upgrade, stats *RestrictionStats) (carddata.UpgradeRestrictions, error) {
	groups, hasStat, err := parseXWARestrictions(xwaID, u)
	if err != nil {
		return carddata.UpgradeRestrictions{}, err
	}
	if hasStat {
		stats.Differing++
		stats.Skipped = append(stats.Skipped, card.XWS)
		return carddata.UpgradeRestrictions{UpgradeXWS: card.XWS, Groups: card.Restrictions}, nil
	}
	if !sameGroups(groups, card.Restrictions) {
		stats.Differing++
	}
	groups = stripRestrictedTags(groups)
	if !sameGroups(groups, card.Restrictions) {
		stats.Changed++
	}
	return carddata.UpgradeRestrictions{UpgradeXWS: card.XWS, Groups: groups}, nil
}

// parseXWARestrictions reads an upgrade's restrictions, leaving out groups with stat keys and
// reporting that it saw them. A missing list is an error, since it does not say whether the
// upgrade is unrestricted, as an empty list does.
func parseXWARestrictions(xwaID string, u upgradeEntry) ([]carddata.RestrictionGroup, bool, error) {
	if u.Restrictions == nil {
		return nil, false, fmt.Errorf("upgrade %q has no restrictions list", xwaID)
	}
	var groups []carddata.RestrictionGroup
	var hasStat bool
	for _, raw := range u.Restrictions {
		var keys map[string]json.RawMessage
		if err := json.Unmarshal(raw, &keys); err != nil {
			return nil, false, fmt.Errorf("upgrade %q: restriction %s: %w", xwaID, raw, err)
		}
		if slices.ContainsFunc(statKeys, func(k string) bool { _, ok := keys[k]; return ok }) {
			hasStat = true
			continue
		}
		group, err := carddata.ParseRestriction(raw)
		if err != nil {
			return nil, false, fmt.Errorf("upgrade %q: %w", xwaID, err)
		}
		for _, tag := range append(slices.Clone(group.Keywords), group.Sizes...) {
			m := restrictedTag.FindStringSubmatch(tag)
			if m == nil {
				continue
			}
			if n, _ := strconv.Atoi(m[1]); n != u.Restricted {
				return nil, false, fmt.Errorf("upgrade %q: restriction %q but restricted count %d", xwaID, tag, u.Restricted)
			}
		}
		groups = append(groups, group)
	}
	return groups, hasStat, nil
}

// stripRestrictedTags removes Restricted-N tags from groups' keywords and sizes, and the groups
// left with no conditions.
func stripRestrictedTags(groups []carddata.RestrictionGroup) []carddata.RestrictionGroup {
	var out []carddata.RestrictionGroup
	isUntagged := func(s string) bool { return !restrictedTag.MatchString(s) }
	for _, g := range groups {
		g.Keywords = keepIf(g.Keywords, isUntagged)
		g.Sizes = keepIf(g.Sizes, isUntagged)
		if !reflect.DeepEqual(g, carddata.RestrictionGroup{}) {
			out = append(out, g)
		}
	}
	return out
}

// keepIf returns the values that pass keep, or nil if none do.
func keepIf(values []string, keep func(string) bool) []string {
	var out []string
	for _, v := range values {
		if keep(v) {
			out = append(out, v)
		}
	}
	return out
}

// sameGroups reports whether two restrictions are equal, ignoring the order of groups and of the
// values within a condition.
func sameGroups(a, b []carddata.RestrictionGroup) bool {
	return slices.Equal(canonicalGroups(a), canonicalGroups(b))
}

func canonicalGroups(groups []carddata.RestrictionGroup) []string {
	out := make([]string, len(groups))
	for i, g := range groups {
		data, _ := json.Marshal(g)
		var fields map[string]any
		_ = json.Unmarshal(data, &fields)
		for _, v := range fields {
			if list, ok := v.([]any); ok {
				slices.SortFunc(list, func(x, y any) int { return strings.Compare(fmt.Sprint(x), fmt.Sprint(y)) })
			}
		}
		canonical, _ := json.Marshal(fields)
		out[i] = string(canonical)
	}
	slices.Sort(out)
	return out
}
