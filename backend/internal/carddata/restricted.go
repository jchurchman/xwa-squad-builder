package carddata

// RestrictedKind says whether a restricted list entry names a pilot or an upgrade.
type RestrictedKind string

// Kinds of restricted list entry.
const (
	RestrictedPilot   RestrictedKind = "Pilot"
	RestrictedUpgrade RestrictedKind = "Upgrade"
)

// RestrictedGeneric is the faction of a restricted list entry that applies to every faction.
const RestrictedGeneric = "Generic"

// RestrictedEntry is one row of a points version's restricted list (docs/architecture.md, D4). It
// works by card name, not XWS ID.
type RestrictedEntry struct {
	// Faction is a faction XWS ID, or RestrictedGeneric.
	Faction string
	Kind    RestrictedKind
	// ShipOrType is the pilot's ship or the upgrade's type.
	ShipOrType string
	Name       string
	// MaxCopies is the most cards with Name a list may hold, pilots and upgrades together.
	MaxCopies int
}

// UpgradeRestrictions replaces an upgrade's card restrictions in one points version
// (docs/architecture.md, D4). No groups means the upgrade has no restrictions.
type UpgradeRestrictions struct {
	UpgradeXWS string
	Groups     []RestrictionGroup
}
