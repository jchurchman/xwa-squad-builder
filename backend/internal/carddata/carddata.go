// Package carddata reads card definitions from a copy of the xwing-data2 fork.
package carddata

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io/fs"
)

const (
	manifestPath = "data/manifest.json"
	attackStat   = "attack"
)

// Action is a ship action, e.g. a white Focus.
type Action struct {
	Type       string `json:"type"`
	Difficulty string `json:"difficulty,omitempty"`
}

// Ship is a ship chassis. The same ship can be flown by several factions.
type Ship struct {
	XWS     string
	Name    string
	Size    string
	Actions []Action
	// Arcs the ship has a primary attack in.
	Arcs []string
	// Dial lists the base maneuvers as speed, bearing code and difficulty code, e.g. "1TW".
	// Empty if the ship has none.
	Dial []string
}

// Pilot is a pilot card. Each pilot belongs to exactly one ship and one faction.
type Pilot struct {
	XWS             string
	Name            string
	Initiative      int
	Limited         int
	ShipXWS         string
	FactionXWS      string
	Slots           []string
	StandardLoadout []string
	Keywords        []string
	Ability         string
	// Text is flavour text, or the rules text of a pilot with no ability.
	Text            string
	ShipAbility     string
	ShipAbilityText string
	// ShipActions replaces the ship's actions for this pilot when not empty.
	ShipActions []Action
	ForceSides  []string
	// Dial replaces the ship's dial for this pilot when not empty, in the same format.
	Dial []string
}

// Upgrade is an upgrade card. Slots and Grants come from its first side; Sides has the text of
// every side.
type Upgrade struct {
	XWS                 string
	Name                string
	Slots               []string
	Limited             int
	StandardLoadoutOnly bool
	Restrictions        []RestrictionGroup
	Grants              Grants
	Sides               []UpgradeSide
}

// UpgradeSide is the text printed on one side of an upgrade card.
type UpgradeSide struct {
	Title   string `json:"title,omitempty"`
	Ability string `json:"ability,omitempty"`
	Text    string `json:"text,omitempty"`
}

// Grants is what an upgrade gives the ship that equips it.
type Grants struct {
	Actions    []Action    `json:"actions,omitempty"`
	Arcs       []string    `json:"arcs,omitempty"`
	ForceSides []string    `json:"forceSides,omitempty"`
	Slots      []SlotGrant `json:"slots,omitempty"`
	Stats      []StatGrant `json:"stats,omitempty"`
	// Maneuvers change the difficulty of some of the ship's dial maneuvers.
	Maneuvers []ManeuverGrant `json:"maneuvers,omitempty"`
}

// ManeuverGrant changes the difficulty of the dial maneuvers it matches by Amount steps: -1
// decreases it and +1 increases it. Blue can't go lower and red can't go higher. An empty Speeds
// or Bearings matches every speed or bearing. Bearings use the dial's own codes.
type ManeuverGrant struct {
	Speeds   []int    `json:"speeds,omitempty"`
	Bearings []string `json:"bearings,omitempty"`
	Amount   int      `json:"amount"`
}

// StatGrant changes one of the ship's stats by Amount, e.g. Hull Upgrade's hull +1. Force a Force
// grant gives is recorded as the "force" stat.
type StatGrant struct {
	Stat   string `json:"stat"`
	Amount int    `json:"amount"`
	// Arc names the attack an "attack" change applies to, e.g. "Front Arc".
	Arc string `json:"arc,omitempty"`
}

// SlotGrant adds Amount slots of a type to a ship, or removes them when Amount is negative.
type SlotGrant struct {
	Slot   string `json:"slot"`
	Amount int    `json:"amount"`
}

// RestrictionGroup is met when at least one of its conditions is met. An upgrade's groups must
// all be met.
type RestrictionGroup struct {
	Factions      []string `json:"factions,omitempty"`
	Ships         []string `json:"ships,omitempty"`
	Sizes         []string `json:"sizes,omitempty"`
	Actions       []Action `json:"actions,omitempty"`
	Keywords      []string `json:"keywords,omitempty"`
	ShipAbilities []string `json:"shipAbilities,omitempty"`
	Names         []string `json:"names,omitempty"`
	Equipped      []string `json:"equipped,omitempty"`
	Arcs          []string `json:"arcs,omitempty"`
	ForceSides    []string `json:"forceSides,omitempty"`
	Solitary      bool     `json:"solitary,omitempty"`
	Standardized  bool     `json:"standardized,omitempty"`
	NonLimited    *bool    `json:"nonLimited,omitempty"`
}

// Cards is everything loaded from the card data.
type Cards struct {
	Ships     []Ship
	Pilots    []Pilot
	Upgrades  []Upgrade
	AMGPoints AMGPoints
}

type manifest struct {
	Version string `json:"version"`
	Pilots  []struct {
		Faction string   `json:"faction"`
		Ships   []string `json:"ships"`
	} `json:"pilots"`
	Upgrades []string `json:"upgrades"`
}

type shipFile struct {
	XWS     string   `json:"xws"`
	Name    string   `json:"name"`
	Size    string   `json:"size"`
	Actions []Action `json:"actions"`
	Dial    []string `json:"dial"`
	Stats   []struct {
		Type string `json:"type"`
		Arc  string `json:"arc"`
	} `json:"stats"`
	Pilots []pilotEntry `json:"pilots"`
}

// pilotEntry is one pilot in a ship file.
type pilotEntry struct {
	XWS             string   `json:"xws"`
	Name            string   `json:"name"`
	Initiative      int      `json:"initiative"`
	Limited         int      `json:"limited"`
	Slots           []string `json:"slots"`
	StandardLoadout []string `json:"standardLoadout"`
	Keywords        []string `json:"keywords"`
	Ability         string   `json:"ability"`
	Text            string   `json:"text"`
	ShipAbility     *struct {
		Name string `json:"name"`
		Text string `json:"text"`
	} `json:"shipAbility"`
	ShipActions []Action `json:"shipActions"`
	Dial        []string `json:"dial"`
	Force       *struct {
		Side []string `json:"side"`
	} `json:"force"`
}

// upgradeEntry is one upgrade in an upgrade file.
type upgradeEntry struct {
	XWS                 string `json:"xws"`
	Name                string `json:"name"`
	Limited             int    `json:"limited"`
	StandardLoadoutOnly bool   `json:"standardLoadoutOnly"`
	Sides               []struct {
		UpgradeSide
		Type   string            `json:"type"`
		Slots  []string          `json:"slots"`
		Grants []json.RawMessage `json:"grants"`
	} `json:"sides"`
	Restrictions []json.RawMessage `json:"restrictions"`
}

// rawRestriction mirrors xwing-data2's restriction format. Unknown keys are rejected so that a
// new kind of restriction in the data fails the import instead of being silently ignored.
type rawRestriction struct {
	Factions    []string `json:"factions"`
	Ships       []string `json:"ships"`
	Sizes       []string `json:"sizes"`
	Action      *Action  `json:"action"`
	Keywords    []string `json:"keywords"`
	ShipAbility []string `json:"shipAbility"`
	Names       []string `json:"names"`
	Equipped    []string `json:"equipped"`
	Arcs        []string `json:"arcs"`
	ForceSide   []string `json:"force_side"`
	Solitary    bool     `json:"solitary"`
	Standard    bool     `json:"standardized"`
	NonLimited  *bool    `json:"non-limited"`
}

// Grant types in xwing-data2's grants.
const (
	grantAction   = "action"
	grantArc      = "arc"
	grantForce    = "force"
	grantManeuver = "maneuver"
	grantSlot     = "slot"
	grantStat     = "stat"

	// forceStat is the stat a Force grant's amount changes.
	forceStat = "force"
)

// rawGrant mirrors xwing-data2's grant format. Unknown keys are rejected, as for restrictions.
type rawGrant struct {
	Type   string          `json:"type"`
	Value  json.RawMessage `json:"value"`
	Amount int             `json:"amount"`
	// Arc is the arc of a stat grant that changes an attack.
	Arc string `json:"arc"`
}

// Load reads the manifest and every ship and upgrade file it lists. fsys must be rooted at the
// top of the xwing-data2 repository (the directory containing data/).
func Load(fsys fs.FS) (*Cards, error) {
	var m manifest
	if err := readJSON(fsys, manifestPath, &m); err != nil {
		return nil, err
	}

	ships, pilots, err := loadShipsAndPilots(fsys, m)
	if err != nil {
		return nil, err
	}
	upgrades, err := loadUpgrades(fsys, m)
	if err != nil {
		return nil, err
	}
	amgPoints, err := loadAMGPoints(fsys, m)
	if err != nil {
		return nil, err
	}
	if err := checkStandardLoadouts(pilots, upgrades); err != nil {
		return nil, err
	}
	return &Cards{Ships: ships, Pilots: pilots, Upgrades: upgrades, AMGPoints: amgPoints}, nil
}

// checkStandardLoadouts fails on a loadout upgrade no card has, since the restricted list counts a
// standard loadout pilot by its loadout's names and could not count it (docs/architecture.md, D8).
func checkStandardLoadouts(pilots []Pilot, upgrades []Upgrade) error {
	known := make(map[string]bool, len(upgrades))
	for _, u := range upgrades {
		known[u.XWS] = true
	}
	for _, p := range pilots {
		for _, xws := range p.StandardLoadout {
			if !known[xws] {
				return fmt.Errorf("pilot %q has standard loadout upgrade %q that no card has", p.XWS, xws)
			}
		}
	}
	return nil
}

func loadShipsAndPilots(fsys fs.FS, m manifest) ([]Ship, []Pilot, error) {
	var ships []Ship
	var pilots []Pilot
	seenShips := map[string]bool{}
	seenPilots := map[string]string{}

	for _, faction := range m.Pilots {
		for _, path := range faction.Ships {
			var sf shipFile
			if err := readJSON(fsys, path, &sf); err != nil {
				return nil, nil, err
			}

			if !seenShips[sf.XWS] {
				seenShips[sf.XWS] = true
				ships = append(ships, shipFileToShip(sf))
			}

			for _, p := range sf.Pilots {
				if previous, ok := seenPilots[p.XWS]; ok {
					return nil, nil, fmt.Errorf("duplicate pilot xws %q in %s (first seen in %s)", p.XWS, path, previous)
				}
				seenPilots[p.XWS] = path
				if err := CheckSlots(p.Slots); err != nil {
					return nil, nil, fmt.Errorf("pilot %q in %s: %w", p.XWS, path, err)
				}

				pilots = append(pilots, pilotEntryToPilot(p, sf.XWS, faction.Faction))
			}
		}
	}
	return ships, pilots, nil
}

func shipFileToShip(sf shipFile) Ship {
	ship := Ship{XWS: sf.XWS, Name: sf.Name, Size: sf.Size, Actions: sf.Actions, Dial: sf.Dial}
	for _, stat := range sf.Stats {
		if stat.Type == attackStat {
			ship.Arcs = append(ship.Arcs, stat.Arc)
		}
	}
	return ship
}

func pilotEntryToPilot(p pilotEntry, shipXWS, factionXWS string) Pilot {
	pilot := Pilot{
		XWS:             p.XWS,
		Name:            p.Name,
		Initiative:      p.Initiative,
		Limited:         p.Limited,
		ShipXWS:         shipXWS,
		FactionXWS:      factionXWS,
		Slots:           p.Slots,
		StandardLoadout: p.StandardLoadout,
		Keywords:        p.Keywords,
		Ability:         p.Ability,
		Text:            p.Text,
		ShipActions:     p.ShipActions,
		Dial:            p.Dial,
	}
	if p.ShipAbility != nil {
		pilot.ShipAbility = p.ShipAbility.Name
		pilot.ShipAbilityText = p.ShipAbility.Text
	}
	if p.Force != nil {
		pilot.ForceSides = p.Force.Side
	}
	return pilot
}

func loadUpgrades(fsys fs.FS, m manifest) ([]Upgrade, error) {
	var upgrades []Upgrade
	seen := map[string]string{}

	for _, path := range m.Upgrades {
		var entries []upgradeEntry
		if err := readJSON(fsys, path, &entries); err != nil {
			return nil, err
		}

		for _, u := range entries {
			if previous, ok := seen[u.XWS]; ok {
				return nil, fmt.Errorf("duplicate upgrade xws %q in %s (first seen in %s)", u.XWS, path, previous)
			}
			seen[u.XWS] = path

			upgrade, err := upgradeEntryToUpgrade(u)
			if err != nil {
				return nil, fmt.Errorf("upgrade %q in %s: %w", u.XWS, path, err)
			}
			upgrades = append(upgrades, upgrade)
		}
	}
	return upgrades, nil
}

func upgradeEntryToUpgrade(u upgradeEntry) (Upgrade, error) {
	if len(u.Sides) == 0 {
		return Upgrade{}, fmt.Errorf("no sides")
	}
	slots := u.Sides[0].Slots
	if len(slots) == 0 {
		slots = []string{u.Sides[0].Type}
	}
	if err := CheckSlots(slots); err != nil {
		return Upgrade{}, err
	}

	upgrade := Upgrade{
		XWS:                 u.XWS,
		Name:                u.Name,
		Slots:               slots,
		Limited:             u.Limited,
		StandardLoadoutOnly: u.StandardLoadoutOnly,
	}
	for _, side := range u.Sides {
		upgrade.Sides = append(upgrade.Sides, side.UpgradeSide)
	}
	for _, raw := range u.Restrictions {
		group, err := ParseRestriction(raw)
		if err != nil {
			return Upgrade{}, err
		}
		upgrade.Restrictions = append(upgrade.Restrictions, group)
	}
	for _, raw := range u.Sides[0].Grants {
		if err := addGrant(&upgrade.Grants, raw); err != nil {
			return Upgrade{}, err
		}
	}
	return upgrade, nil
}

// addGrant adds one grant to grants. A linked action is not granted on its own, as ship actions
// are read the same way.
func addGrant(grants *Grants, raw json.RawMessage) error {
	var g rawGrant
	if err := decodeStrict(raw, &g); err != nil {
		return fmt.Errorf("parsing grant %s: %w", raw, err)
	}

	var err error
	switch g.Type {
	case grantAction:
		var action Action
		if err = json.Unmarshal(g.Value, &action); err == nil {
			grants.Actions = append(grants.Actions, action)
		}
	case grantArc:
		var arc string
		if err = json.Unmarshal(g.Value, &arc); err == nil {
			grants.Arcs = append(grants.Arcs, arc)
		}
	case grantForce:
		var force struct {
			Side []string `json:"side"`
		}
		if err = json.Unmarshal(g.Value, &force); err == nil {
			grants.ForceSides = append(grants.ForceSides, force.Side...)
			grants.Stats = append(grants.Stats, StatGrant{Stat: forceStat, Amount: g.Amount})
		}
	case grantManeuver:
		var maneuver struct {
			Speeds   []int    `json:"speeds"`
			Bearings []string `json:"bearings"`
		}
		if err = decodeStrict(g.Value, &maneuver); err == nil {
			if g.Amount != -1 && g.Amount != 1 {
				return fmt.Errorf("maneuver grant %s has amount %d, want -1 or 1", raw, g.Amount)
			}
			grants.Maneuvers = append(grants.Maneuvers, ManeuverGrant{
				Speeds: maneuver.Speeds, Bearings: maneuver.Bearings, Amount: g.Amount,
			})
		}
	case grantSlot:
		var slot string
		if err = json.Unmarshal(g.Value, &slot); err == nil {
			known, ok := canonicalSlot(slot)
			if !ok {
				return fmt.Errorf("grants unknown slot %q", slot)
			}
			grants.Slots = append(grants.Slots, SlotGrant{Slot: known, Amount: g.Amount})
		}
	case grantStat:
		var stat string
		if err = json.Unmarshal(g.Value, &stat); err == nil {
			grants.Stats = append(grants.Stats, StatGrant{Stat: stat, Amount: g.Amount, Arc: g.Arc})
		}
	default:
		return fmt.Errorf("unknown grant type %q", g.Type)
	}
	if err != nil {
		return fmt.Errorf("parsing %s grant %s: %w", g.Type, raw, err)
	}
	return nil
}

// decodeStrict decodes raw into v, rejecting keys v does not have.
func decodeStrict(raw json.RawMessage, v any) error {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	return dec.Decode(v)
}

// ParseRestriction reads one restriction group in xwing-data2's format, rejecting unknown keys.
func ParseRestriction(raw json.RawMessage) (RestrictionGroup, error) {
	var r rawRestriction
	if err := decodeStrict(raw, &r); err != nil {
		return RestrictionGroup{}, fmt.Errorf("parsing restriction %s: %w", raw, err)
	}

	group := RestrictionGroup{
		Factions:      r.Factions,
		Ships:         r.Ships,
		Sizes:         r.Sizes,
		Keywords:      r.Keywords,
		ShipAbilities: r.ShipAbility,
		Names:         r.Names,
		Equipped:      r.Equipped,
		Arcs:          r.Arcs,
		ForceSides:    r.ForceSide,
		Solitary:      r.Solitary,
		Standardized:  r.Standard,
		NonLimited:    r.NonLimited,
	}
	if r.Action != nil {
		group.Actions = []Action{*r.Action}
	}
	return group, nil
}

func readJSON(fsys fs.FS, path string, v any) error {
	data, err := fs.ReadFile(fsys, path)
	if err != nil {
		return fmt.Errorf("reading %s: %w", path, err)
	}
	if err := json.Unmarshal(data, v); err != nil {
		return fmt.Errorf("parsing %s: %w", path, err)
	}
	return nil
}
