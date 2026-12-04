package carddata

import (
	"fmt"
	"slices"
	"strings"
)

// Slots lists every upgrade slot name the import accepts, spelled as the card data spells them.
var Slots = []string{
	"Talent",
	"Force Power",
	"Tactical Relay",
	"Turret",
	"Tech",
	"Sensor",
	"Cannon",
	"Torpedo",
	"Missile",
	"Weapon Hardpoint",
	"Versatile Frame",
	"Crew",
	"Gunner",
	"Astromech",
	"Device",
	"Illicit",
	"Modification",
	"Configuration",
	"Title",
	"Command",
	"Hardpoint",
	"Cargo",
	"Team",
	"Hyperdrive",
}

// CheckSlots returns an error naming the first of slots that is not in Slots.
func CheckSlots(slots []string) error {
	for _, slot := range slots {
		if !slices.Contains(Slots, slot) {
			return fmt.Errorf("unknown slot %q", slot)
		}
	}
	return nil
}

// canonicalSlot returns the entry of Slots that matches slot ignoring case, since the data
// sometimes writes granted slots in lower case (e.g. "cannon").
func canonicalSlot(slot string) (string, bool) {
	i := slices.IndexFunc(Slots, func(known string) bool { return strings.EqualFold(known, slot) })
	if i == -1 {
		return "", false
	}
	return Slots[i], true
}
