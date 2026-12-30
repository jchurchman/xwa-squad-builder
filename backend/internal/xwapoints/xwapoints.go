// Package xwapoints reads the current release of X-Wing Alliance's points from a copy of XWA's
// points repository (github.com/eirikmun/xwing-points).
package xwapoints

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"maps"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/jchurchman/xwa-squad-builder/backend/internal/carddata"
)

// DataDir is the directory of XWA's points repository that Load reads.
const DataDir = "XWA"

const (
	revisionsPath     = DataDir + "/points-revisions.json"
	upgradesFile      = "upgrades"
	effectiveDateForm = "January 2, 2006"
	// releaseSeparator ends the release name in a revision's format, e.g. "50P2.1.1_20261011".
	releaseSeparator = "_"
	// sideSeparator joins the sides of a two-sided card in XWA's names and slots, e.g.
	// "Pivot Wing (Open) / + \nPivot Wing (Closed)" or "Crew / Configuration".
	sideSeparator = " / "
	formatYes     = "Yes"
	formatNo      = "No"
)

// slotNames maps XWA's slot names to the card data's.
var slotNames = map[string]string{"Payload": "Device"}

// releasePattern splits a release such as "50P2.1.1" into its list size and version.
var releasePattern = regexp.MustCompile(`^(\d+P)(\d.*)$`)

// Points is XWA's current points release.
type Points struct {
	// Release names the release as XWA's points documents do, e.g. "50P 2.1.1".
	Release       string
	EffectiveDate time.Time
	Pilots        []carddata.PilotCost
	Upgrades      []carddata.UpgradeCost
	// Renamed lists the upgrades XWA gives a different XWS ID from the card data's.
	Renamed []Rename
	// Unpriced lists the upgrades XWA does not price. They are legal in no format.
	Unpriced []string
	// Restricted is XWA's restricted list, named as XWA names the cards.
	Restricted []carddata.RestrictedEntry
	// Restrictions are the upgrade restrictions that replace the cards'.
	Restrictions     []carddata.UpgradeRestrictions
	RestrictionStats RestrictionStats
}

// Rename pairs XWA's ID for an upgrade with the card data's.
type Rename struct {
	XWAID   string
	CardXWS string
}

type revisions struct {
	CurrentRevision string `json:"current_revision"`
}

type revision struct {
	EffectiveDate string            `json:"effective_date"`
	Format        string            `json:"format"`
	Files         map[string]string `json:"files"`
}

// pilotEntry is one pilot in a faction file, which maps ship names to pilots by XWS ID.
type pilotEntry struct {
	Name     string   `json:"name"`
	Cost     int      `json:"cost"`
	Loadout  int      `json:"loadout"`
	Slots    []string `json:"slots"`
	Standard string   `json:"standard"`
	Extended string   `json:"extended"`
	Epic     string   `json:"epic"`
	// Restricted is the most copies a list may hold, or 0 for no limit.
	Restricted int `json:"restricted"`
}

// upgradeEntry is one upgrade in the upgrades file, which maps XWA's IDs to upgrades.
type upgradeEntry struct {
	Name         string            `json:"name"`
	Cost         int               `json:"cost"`
	Slots        []string          `json:"slots"`
	Standard     bool              `json:"standard"`
	Extended     bool              `json:"extended"`
	Epic         bool              `json:"epic"`
	Restrictions []json.RawMessage `json:"restrictions"`
	// Restricted is the most copies a list may hold, or 0 for no limit.
	Restricted int `json:"restricted"`
}

// Load reads the current release. XWA's pilot IDs are the card data's; its upgrade IDs sometimes
// differ (e.g. XWA's "r2d2" is the card data's "r2d2-crew"), so upgrades are matched to cards by
// name, slot, and faction instead.
func Load(fsys fs.FS, cards []carddata.Upgrade) (*Points, error) {
	revPath, rev, err := currentRevision(fsys)
	if err != nil {
		return nil, err
	}

	effectiveDate, err := time.Parse(effectiveDateForm, strings.TrimSpace(rev.EffectiveDate))
	if err != nil {
		return nil, fmt.Errorf("%s: effective date: %w", revPath, err)
	}
	points := &Points{Release: formatToRelease(rev.Format), EffectiveDate: effectiveDate}

	for _, faction := range slices.Sorted(maps.Keys(rev.Files)) {
		if faction == upgradesFile {
			continue
		}
		pilots, err := loadPilotCosts(fsys, rev.Files[faction])
		if err != nil {
			return nil, err
		}
		points.Pilots = append(points.Pilots, pilots...)
	}

	upgradesPath, ok := rev.Files[upgradesFile]
	if !ok {
		return nil, fmt.Errorf("%s names no %s file", revPath, upgradesFile)
	}
	if err := loadUpgradeCosts(fsys, upgradesPath, cards, points); err != nil {
		return nil, err
	}
	if points.Restricted, err = loadRestricted(fsys, rev); err != nil {
		return nil, err
	}
	return points, nil
}

// currentRevision reads the revision XWA marks current, and returns it with its path.
func currentRevision(fsys fs.FS) (string, revision, error) {
	var revs revisions
	if err := readJSON(fsys, revisionsPath, &revs); err != nil {
		return "", revision{}, err
	}
	var rev revision
	if err := readJSON(fsys, revs.CurrentRevision, &rev); err != nil {
		return "", revision{}, err
	}
	return revs.CurrentRevision, rev, nil
}

// loadRestricted reads XWA's restricted list from the pilots' and upgrades' restricted counts.
// Pilots are restricted in their faction. Upgrades are restricted in every faction, which their
// own faction restrictions narrow anyway. An upgrade's name and type are its front side's.
func loadRestricted(fsys fs.FS, rev revision) ([]carddata.RestrictedEntry, error) {
	var entries []carddata.RestrictedEntry
	for _, faction := range slices.Sorted(maps.Keys(rev.Files)) {
		if faction == upgradesFile {
			continue
		}
		var ships map[string]map[string]pilotEntry
		if err := readJSON(fsys, rev.Files[faction], &ships); err != nil {
			return nil, err
		}
		for _, ship := range slices.Sorted(maps.Keys(ships)) {
			for _, xws := range slices.Sorted(maps.Keys(ships[ship])) {
				p := ships[ship][xws]
				if p.Restricted == 0 {
					continue
				}
				entries = append(entries, carddata.RestrictedEntry{
					Faction:    faction,
					Kind:       carddata.RestrictedPilot,
					ShipOrType: ship,
					Name:       p.Name,
					MaxCopies:  p.Restricted,
				})
			}
		}
	}

	var upgrades map[string]upgradeEntry
	if err := readJSON(fsys, rev.Files[upgradesFile], &upgrades); err != nil {
		return nil, err
	}
	for _, xwaID := range slices.Sorted(maps.Keys(upgrades)) {
		u := upgrades[xwaID]
		if u.Restricted == 0 {
			continue
		}
		if len(u.Slots) == 0 {
			return nil, fmt.Errorf("restricted upgrade %q has no slots", xwaID)
		}
		entries = append(entries, carddata.RestrictedEntry{
			Faction:    carddata.RestrictedGeneric,
			Kind:       carddata.RestrictedUpgrade,
			ShipOrType: slotToCardSlot(frontSide(u.Slots[0])),
			Name:       frontSide(u.Name),
			MaxCopies:  u.Restricted,
		})
	}
	return entries, nil
}

// formatToRelease turns a revision's format, e.g. "50P2.1.1_20261011 ", into the release name
// XWA's documents use, e.g. "50P 2.1.1".
func formatToRelease(format string) string {
	release, _, _ := strings.Cut(strings.TrimSpace(format), releaseSeparator)
	if m := releasePattern.FindStringSubmatch(release); m != nil {
		return m[1] + " " + m[2]
	}
	return release
}

func loadPilotCosts(fsys fs.FS, path string) ([]carddata.PilotCost, error) {
	var ships map[string]map[string]pilotEntry
	if err := readJSON(fsys, path, &ships); err != nil {
		return nil, err
	}
	var costs []carddata.PilotCost
	for _, ship := range slices.Sorted(maps.Keys(ships)) {
		for _, xws := range slices.Sorted(maps.Keys(ships[ship])) {
			p := ships[ship][xws]
			formats, err := pilotFormats(p)
			if err != nil {
				return nil, fmt.Errorf("pilot %q in %s: %w", xws, path, err)
			}
			slots := slotsToCardSlots(p.Slots)
			if err := carddata.CheckSlots(slots); err != nil {
				return nil, fmt.Errorf("pilot %q in %s: %w", xws, path, err)
			}
			costs = append(costs, carddata.PilotCost{
				PilotXWS: xws,
				Cost:     p.Cost,
				Loadout:  p.Loadout,
				Slots:    slots,
				Formats:  formats,
			})
		}
	}
	return costs, nil
}

// pilotFormats reads a pilot's format flags, which XWA writes as "Yes" or "No".
func pilotFormats(p pilotEntry) ([]carddata.Format, error) {
	flags := []struct {
		value  string
		format carddata.Format
	}{
		{p.Standard, carddata.FormatStandard},
		{p.Extended, carddata.FormatExtended},
		{p.Epic, carddata.FormatEpic},
	}
	var formats []carddata.Format
	for _, f := range flags {
		switch f.value {
		case formatYes:
			formats = append(formats, f.format)
		case formatNo:
		default:
			return nil, fmt.Errorf("%s is %q, want %q or %q", f.format, f.value, formatYes, formatNo)
		}
	}
	return formats, nil
}

func loadUpgradeCosts(fsys fs.FS, path string, cards []carddata.Upgrade, points *Points) error {
	var entries map[string]upgradeEntry
	if err := readJSON(fsys, path, &entries); err != nil {
		return err
	}

	xwaIDByCardXWS := map[string]string{}
	for _, xwaID := range slices.Sorted(maps.Keys(entries)) {
		u := entries[xwaID]
		card, err := matchUpgrade(xwaID, u, cards)
		if err != nil {
			return fmt.Errorf("upgrade %q in %s: %w", xwaID, path, err)
		}
		if other, ok := xwaIDByCardXWS[card.XWS]; ok {
			return fmt.Errorf("upgrades %q and %q in %s both match card %q", other, xwaID, path, card.XWS)
		}
		xwaIDByCardXWS[card.XWS] = xwaID
		if card.XWS != xwaID {
			points.Renamed = append(points.Renamed, Rename{XWAID: xwaID, CardXWS: card.XWS})
		}
		override, err := upgradeRestrictions(xwaID, u, card, &points.RestrictionStats)
		if err != nil {
			return err
		}
		if override != nil {
			points.Restrictions = append(points.Restrictions, *override)
		}
		cost := u.Cost
		points.Upgrades = append(points.Upgrades, carddata.UpgradeCost{
			UpgradeXWS: card.XWS,
			Cost:       &cost,
			Formats:    upgradeFormats(u),
		})
	}

	for _, card := range cards {
		if _, ok := xwaIDByCardXWS[card.XWS]; ok || card.StandardLoadoutOnly {
			continue
		}
		points.Unpriced = append(points.Unpriced, card.XWS)
		points.Upgrades = append(points.Upgrades, carddata.UpgradeCost{UpgradeXWS: card.XWS})
	}
	return nil
}

func upgradeFormats(u upgradeEntry) []carddata.Format {
	var formats []carddata.Format
	if u.Standard {
		formats = append(formats, carddata.FormatStandard)
	}
	if u.Extended {
		formats = append(formats, carddata.FormatExtended)
	}
	if u.Epic {
		formats = append(formats, carddata.FormatEpic)
	}
	return formats
}

// matchUpgrade finds the card an XWA upgrade prices: the card with its front side's name and
// primary slot. Among several, it prefers cards that are not standard-loadout-only, then cards
// with the same faction restriction, then the card with XWA's ID. The card data names some
// two-sided cards after neither side (e.g. "Pivot Wing", or "Palpatine/Sidious"), so with no card
// of that name it takes the card with XWA's ID and the same primary slot.
func matchUpgrade(xwaID string, u upgradeEntry, cards []carddata.Upgrade) (carddata.Upgrade, error) {
	if len(u.Slots) == 0 {
		return carddata.Upgrade{}, fmt.Errorf("no slots")
	}
	name := frontSide(u.Name)
	slot := slotToCardSlot(frontSide(u.Slots[0]))

	var candidates []carddata.Upgrade
	for _, card := range cards {
		if card.Name == name && len(card.Slots) > 0 && card.Slots[0] == slot {
			candidates = append(candidates, card)
		}
	}
	if len(candidates) == 0 {
		candidates = slices.DeleteFunc(slices.Clone(cards), func(c carddata.Upgrade) bool {
			return c.XWS != xwaID || len(c.Slots) == 0 || c.Slots[0] != slot
		})
	}
	candidates = narrow(candidates, func(c carddata.Upgrade) bool { return !c.StandardLoadoutOnly })
	factions := upgradeEntryFactions(u)
	candidates = narrow(candidates, func(c carddata.Upgrade) bool {
		return slices.Equal(cardFactions(c), factions)
	})
	candidates = narrow(candidates, func(c carddata.Upgrade) bool { return c.XWS == xwaID })

	switch len(candidates) {
	case 1:
		return candidates[0], nil
	case 0:
		return carddata.Upgrade{}, fmt.Errorf("no card named %q or with ID %q with slot %q", name, xwaID, slot)
	default:
		var ids []string
		for _, c := range candidates {
			ids = append(ids, c.XWS)
		}
		return carddata.Upgrade{}, fmt.Errorf("several cards named %q with slot %q: %v", name, slot, ids)
	}
}

// narrow keeps the candidates that pass keep, unless there is only one or none pass.
func narrow(candidates []carddata.Upgrade, keep func(carddata.Upgrade) bool) []carddata.Upgrade {
	if len(candidates) < 2 {
		return candidates
	}
	kept := slices.DeleteFunc(slices.Clone(candidates), func(c carddata.Upgrade) bool { return !keep(c) })
	if len(kept) == 0 {
		return candidates
	}
	return kept
}

func upgradeEntryFactions(u upgradeEntry) []string {
	var factions []string
	for _, raw := range u.Restrictions {
		var r struct {
			Factions []string `json:"factions"`
		}
		_ = json.Unmarshal(raw, &r)
		factions = append(factions, r.Factions...)
	}
	slices.Sort(factions)
	return factions
}

func cardFactions(c carddata.Upgrade) []string {
	var factions []string
	for _, r := range c.Restrictions {
		factions = append(factions, r.Factions...)
	}
	slices.Sort(factions)
	return factions
}

// frontSide returns the first side of a two-sided card's name or slot.
func frontSide(s string) string {
	front, _, _ := strings.Cut(s, sideSeparator)
	return strings.TrimSpace(front)
}

func slotToCardSlot(slot string) string {
	if name, ok := slotNames[slot]; ok {
		return name
	}
	return slot
}

func slotsToCardSlots(slots []string) []string {
	out := make([]string, len(slots))
	for i, slot := range slots {
		out[i] = slotToCardSlot(slot)
	}
	return out
}

func readJSON(fsys fs.FS, path string, v any) error {
	data, err := fs.ReadFile(fsys, path)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(data, v); err != nil {
		return fmt.Errorf("%s: %w", path, err)
	}
	return nil
}
