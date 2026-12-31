package xwapoints

import (
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/jchurchman/xwa-squad-builder/backend/internal/carddata"
)

const (
	testRevisions = `{"current_revision": "XWA/50P211/revision.json"}`
	testRevision  = `{
		"effective_date": "October 11, 2026",
		"format": "50P2.1.1_20261011 ",
		"files": {
			"rebelalliance": "XWA/50P211/rebelalliance.json",
			"upgrades": "XWA/50P211/upgrades.json"
		}
	}`
	testPilots = `{"T-65 X-wing": {
		"lukeskywalker": {"cost": 6, "loadout": 10, "slots": ["Talent", "Payload"],
			"standard": "Yes", "extended": "Yes", "epic": "Yes"},
		"bluesquadronescort": {"name": "Blue Squadron Escort", "cost": 4, "loadout": 4, "slots": [],
			"standard": "No", "extended": "Yes", "epic": "Yes", "restricted": 2}
	}}`
)

func rebels() []carddata.RestrictionGroup {
	return []carddata.RestrictionGroup{{Factions: []string{"rebelalliance"}}}
}

func scum() []carddata.RestrictionGroup {
	return []carddata.RestrictionGroup{{Factions: []string{"scumandvillainy"}}}
}

// testCards includes cards whose XWS IDs XWA swaps (Boba Fett) and same-named cards that only
// their faction tells apart (Lando Calrissian).
var testCards = []carddata.Upgrade{
	{XWS: "bobafett", Name: "Boba Fett", Slots: []string{"Crew"}, Restrictions: scum()},
	{XWS: "bobafett-gunner", Name: "Boba Fett", Slots: []string{"Gunner"}},
	{XWS: "landocalrissian", Name: "Lando Calrissian", Slots: []string{"Crew"}, Restrictions: rebels()},
	{XWS: "landocalrissian-crew", Name: "Lando Calrissian", Slots: []string{"Crew"}, Restrictions: scum()},
	{XWS: "landocalrissian-armedanddangerous", Name: "Lando Calrissian", Slots: []string{"Crew"}, StandardLoadoutOnly: true},
	// Named after neither side, so only XWA's ID finds it.
	{XWS: "pivotwing", Name: "Pivot Wing", Slots: []string{"Configuration"}},
	{XWS: "proximitymines", Name: "Proximity Mines", Slots: []string{"Device"}},
	{XWS: "delta7b", Name: "Delta-7B", Slots: []string{"Configuration"}},
	// Same name, slot, and faction: only XWA's ID tells them apart.
	{XWS: "maul", Name: "Maul", Slots: []string{"Crew"}, Restrictions: scum()},
	{XWS: "maul-crew", Name: "Maul", Slots: []string{"Crew"}, Restrictions: scum()},
}

func testFS(upgrades string) fstest.MapFS {
	return fstest.MapFS{
		"XWA/points-revisions.json":     {Data: []byte(testRevisions)},
		"XWA/50P211/revision.json":      {Data: []byte(testRevision)},
		"XWA/50P211/rebelalliance.json": {Data: []byte(testPilots)},
		"XWA/50P211/upgrades.json":      {Data: []byte(upgrades)},
	}
}

const testUpgrades = `{
	"bobafett": {"name": "Boba Fett", "cost": 4, "slots": ["Gunner"],
		"standard": true, "extended": true, "epic": true,
		"restrictions": [{"factions": ["separatistalliance", "scumandvillainy"]}]},
	"bobafett-crew": {"name": "Boba Fett", "cost": 7, "slots": ["Crew"],
		"standard": true, "extended": true, "epic": true,
		"restrictions": [{"factions": ["scumandvillainy"]}]},
	"landocalrissian-crew": {"name": "Lando Calrissian", "cost": 7, "slots": ["Crew"],
		"standard": true, "extended": true, "epic": true,
		"restrictions": [{"factions": ["scumandvillainy"]}]},
	"landocalrissian-crew-rebel": {"name": "Lando Calrissian", "cost": 2, "slots": ["Crew"],
		"standard": false, "extended": true, "epic": true,
		"restrictions": [{"factions": ["rebelalliance"]}]},
	"pivotwing": {"name": "Pivot Wing (Open) / + \nPivot Wing (Closed)", "cost": 0,
		"slots": ["Configuration"], "standard": true, "extended": true, "epic": true, "restrictions": []},
	"maul": {"name": "Maul", "cost": 12, "slots": ["Crew"], "standard": true, "extended": true,
		"epic": true, "restrictions": [{"factions": ["scumandvillainy"]}]},
	"maul-crew": {"name": "Maul", "cost": 10, "slots": ["Crew"], "standard": true, "extended": true,
		"epic": true, "restrictions": [{"factions": ["scumandvillainy"]}]},
	"proximitymines": {"name": "Proximity Mines", "cost": 5, "slots": ["Payload"],
		"standard": true, "extended": true, "epic": true, "restrictions": [], "restricted": 3}
}`

func intPtr(v int) *int { return &v }

func TestLoad(t *testing.T) {
	got, err := Load(testFS(testUpgrades), testCards)
	if err != nil {
		t.Fatal(err)
	}

	all := []carddata.Format{carddata.FormatStandard, carddata.FormatExtended, carddata.FormatEpic}
	notStandard := []carddata.Format{carddata.FormatExtended, carddata.FormatEpic}
	want := &Points{
		Release:       "50P 2.1.1",
		EffectiveDate: time.Date(2026, 10, 11, 0, 0, 0, 0, time.UTC),
		Pilots: []carddata.PilotCost{
			{PilotXWS: "bluesquadronescort", Cost: 4, Loadout: 4, Slots: []string{}, Formats: notStandard},
			{PilotXWS: "lukeskywalker", Cost: 6, Loadout: 10, Slots: []string{"Talent", "Device"}, Formats: all},
		},
		Upgrades: []carddata.UpgradeCost{
			{UpgradeXWS: "bobafett-gunner", Cost: intPtr(4), Formats: all},
			{UpgradeXWS: "bobafett", Cost: intPtr(7), Formats: all},
			{UpgradeXWS: "landocalrissian-crew", Cost: intPtr(7), Formats: all},
			{UpgradeXWS: "landocalrissian", Cost: intPtr(2), Formats: notStandard},
			{UpgradeXWS: "maul", Cost: intPtr(12), Formats: all},
			{UpgradeXWS: "maul-crew", Cost: intPtr(10), Formats: all},
			{UpgradeXWS: "pivotwing", Cost: intPtr(0), Formats: all},
			{UpgradeXWS: "proximitymines", Cost: intPtr(5), Formats: all},
			{UpgradeXWS: "delta7b"},
		},
		Renamed: []Rename{
			{XWAID: "bobafett", CardXWS: "bobafett-gunner"},
			{XWAID: "bobafett-crew", CardXWS: "bobafett"},
			{XWAID: "landocalrissian-crew-rebel", CardXWS: "landocalrissian"},
		},
		Unpriced: []string{"delta7b"},
		Restricted: []carddata.RestrictedEntry{
			{
				Faction: "rebelalliance", Kind: carddata.RestrictedPilot, ShipOrType: "T-65 X-wing",
				Name: "Blue Squadron Escort", MaxCopies: 2,
			},
			{
				Faction: carddata.RestrictedGeneric, Kind: carddata.RestrictedUpgrade, ShipOrType: "Device",
				Name: "Proximity Mines", MaxCopies: 3,
			},
		},
		Restrictions: []carddata.UpgradeRestrictions{
			{UpgradeXWS: "bobafett-gunner", Groups: []carddata.RestrictionGroup{
				{Factions: []string{"separatistalliance", "scumandvillainy"}},
			}},
			{UpgradeXWS: "bobafett", Groups: scum()},
			{UpgradeXWS: "landocalrissian-crew", Groups: scum()},
			{UpgradeXWS: "landocalrissian", Groups: rebels()},
			{UpgradeXWS: "maul", Groups: scum()},
			{UpgradeXWS: "maul-crew", Groups: scum()},
			{UpgradeXWS: "pivotwing"},
			{UpgradeXWS: "proximitymines"},
		},
		RestrictionStats: RestrictionStats{Differing: 1, Changed: 1},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("Load =\n%+v\nwant\n%+v", got, want)
	}
}

func TestLoadRejectsUpgradesItCannotMatch(t *testing.T) {
	tests := []struct {
		name     string
		upgrades string
		wantErr  string
	}{
		{
			name:     "no card",
			upgrades: `{"x": {"name": "Unknown", "slots": ["Crew"]}}`,
			wantErr:  `no card named "Unknown"`,
		},
		{
			name:     "several cards",
			upgrades: `{"x": {"name": "Lando Calrissian", "slots": ["Crew"]}}`,
			wantErr:  `several cards named "Lando Calrissian"`,
		},
		{
			name: "two entries for one card",
			upgrades: `{"a": {"name": "Delta-7B", "slots": ["Configuration"], "restrictions": []},
				"b": {"name": "Delta-7B", "slots": ["Configuration"], "restrictions": []}}`,
			wantErr: `both match card "delta7b"`,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := Load(testFS(tt.upgrades), testCards)
			if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
				t.Errorf("Load error = %v, want one containing %q", err, tt.wantErr)
			}
		})
	}
}

func TestLoadRejectsUnknownPilotFormatFlag(t *testing.T) {
	fsys := testFS(`{}`)
	fsys["XWA/50P211/rebelalliance.json"] = &fstest.MapFile{Data: []byte(`{"T-65 X-wing": {
		"lukeskywalker": {"standard": "yes", "extended": "Yes", "epic": "Yes"}}}`)}

	if _, err := Load(fsys, nil); err == nil || !strings.Contains(err.Error(), `standard is "yes"`) {
		t.Errorf("Load error = %v, want one naming the standard flag", err)
	}
}

// pinnedRelease is a copy of the release backend/points.version pins.
const pinnedRelease = "testdata/xwing-points-bb6f2af"

func TestLoadRestrictedFromPinnedRelease(t *testing.T) {
	fsys := os.DirFS(pinnedRelease)
	_, rev, err := currentRevision(fsys)
	if err != nil {
		t.Fatal(err)
	}
	entries, err := loadRestricted(fsys, rev)
	if err != nil {
		t.Fatal(err)
	}

	counts := map[carddata.RestrictedKind]int{}
	for _, e := range entries {
		counts[e.Kind]++
	}
	want := map[carddata.RestrictedKind]int{carddata.RestrictedPilot: 5, carddata.RestrictedUpgrade: 20}
	if !reflect.DeepEqual(counts, want) {
		t.Errorf("restricted entries by kind = %v, want %v", counts, want)
	}

	cartelSpacer := carddata.RestrictedEntry{
		Faction: "scumandvillainy", Kind: carddata.RestrictedPilot, ShipOrType: "M3-A Interceptor",
		Name: "Cartel Spacer", MaxCopies: 3,
	}
	barrageRockets := carddata.RestrictedEntry{
		Faction: carddata.RestrictedGeneric, Kind: carddata.RestrictedUpgrade, ShipOrType: "Missile",
		Name: "Barrage Rockets", MaxCopies: 2,
	}
	for _, e := range []carddata.RestrictedEntry{cartelSpacer, barrageRockets} {
		if !slices.Contains(entries, e) {
			t.Errorf("restricted entries lack %+v", e)
		}
	}
}

func TestLoadRejectsUnknownPilotSlot(t *testing.T) {
	fsys := testFS(`{}`)
	fsys["XWA/50P211/rebelalliance.json"] = &fstest.MapFile{Data: []byte(`{"T-65 X-wing": {
		"lukeskywalker": {"slots": ["Talent", "Shield"], "standard": "Yes", "extended": "Yes", "epic": "Yes"}}}`)}

	if _, err := Load(fsys, nil); err == nil || !strings.Contains(err.Error(), `unknown slot "Shield"`) {
		t.Errorf("Load error = %v, want one naming the unknown slot", err)
	}
}

func TestFormatToRelease(t *testing.T) {
	tests := []struct{ in, want string }{
		{in: "50P2.1.1_20261011 ", want: "50P 2.1.1"},
		{in: "50P2.0", want: "50P 2.0"},
		{in: "BV5_2024", want: "BV5"},
	}
	for _, tt := range tests {
		if got := formatToRelease(tt.in); got != tt.want {
			t.Errorf("formatToRelease(%q) = %q, want %q", tt.in, got, tt.want)
		}
	}
}

func TestLoadUpgradeRestrictions(t *testing.T) {
	cards := []carddata.Upgrade{
		{XWS: "sense", Name: "Sense", Slots: []string{"Talent"}},
		{XWS: "juke", Name: "Juke", Slots: []string{"Talent"}, Restrictions: []carddata.RestrictionGroup{{Sizes: []string{"Small"}}}},
		{XWS: "yoda", Name: "Yoda", Slots: []string{"Crew"}, Restrictions: []carddata.RestrictionGroup{{Factions: []string{"galacticrepublic"}}}},
		{XWS: "l4er5", Name: "L4ER5", Slots: []string{"Crew"}, Restrictions: []carddata.RestrictionGroup{
			{Factions: []string{"scumandvillainy"}, Sizes: []string{"Small", "Medium"}},
		}},
		{XWS: "angleddeflectors", Name: "Angled Deflectors", Slots: []string{"Modification"}, Restrictions: []carddata.RestrictionGroup{
			{Sizes: []string{"Small", "Medium"}},
		}},
		{XWS: "stealthdevice", Name: "Stealth Device", Slots: []string{"Modification"}, Restrictions: []carddata.RestrictionGroup{{Sizes: []string{"Small"}}}},
		{XWS: "swarm", Name: "Swarm", Slots: []string{"Talent"}, Restrictions: []carddata.RestrictionGroup{
			{Factions: []string{"rebelalliance", "scumandvillainy"}}, {Sizes: []string{"Small"}},
		}},
	}
	const common = `"standard": true, "extended": true, "epic": true`
	upgrades := `{
		"sense": {"name": "Sense", "cost": 1, "slots": ["Talent"], ` + common + `, "restricted": 1,
			"restrictions": [{"keywords": ["Restricted-1"]}]},
		"juke": {"name": "Juke", "cost": 1, "slots": ["Talent"], ` + common + `, "restricted": 2,
			"restrictions": [{"sizes": ["Medium", "Small", "Restricted-2"]}]},
		"yoda": {"name": "Yoda", "cost": 1, "slots": ["Crew"], ` + common + `,
			"restrictions": [{"factions": ["galacticrepublic"]}, {"sizes": ["Medium"]}]},
		"l4er5": {"name": "L4ER5", "cost": 1, "slots": ["Crew"], ` + common + `,
			"restrictions": [{"sizes": ["Medium", "Small"]}, {"factions": ["scumandvillainy"]}]},
		"angleddeflectors": {"name": "Angled Deflectors", "cost": 1, "slots": ["Modification"], ` + common + `,
			"restrictions": [{"shipStat": ["Shield value of 1 or more"]}]},
		"swarm": {"name": "Swarm", "cost": 1, "slots": ["Talent"], ` + common + `,
			"restrictions": [{"sizes": ["Small"]}, {"factions": ["scumandvillainy", "rebelalliance"]}]},
		"stealthdevice": {"name": "Stealth Device", "cost": 1, "slots": ["Modification"], ` + common + `,
			"restrictions": []}
	}`
	got, err := Load(testFS(upgrades), cards)
	if err != nil {
		t.Fatal(err)
	}

	want := []carddata.UpgradeRestrictions{
		{UpgradeXWS: "angleddeflectors", Groups: []carddata.RestrictionGroup{{Sizes: []string{"Small", "Medium"}}}},
		{UpgradeXWS: "juke", Groups: []carddata.RestrictionGroup{{Sizes: []string{"Medium", "Small"}}}},
		{UpgradeXWS: "l4er5", Groups: []carddata.RestrictionGroup{
			{Sizes: []string{"Medium", "Small"}}, {Factions: []string{"scumandvillainy"}},
		}},
		{UpgradeXWS: "sense"},
		{UpgradeXWS: "stealthdevice"},
		{UpgradeXWS: "swarm", Groups: []carddata.RestrictionGroup{
			{Sizes: []string{"Small"}}, {Factions: []string{"scumandvillainy", "rebelalliance"}},
		}},
		{UpgradeXWS: "yoda", Groups: []carddata.RestrictionGroup{
			{Factions: []string{"galacticrepublic"}}, {Sizes: []string{"Medium"}},
		}},
	}
	if !reflect.DeepEqual(got.Restrictions, want) {
		t.Errorf("Restrictions = %+v, want %+v", got.Restrictions, want)
	}
	// Sense matches its card once its tag is stripped, and swarm differs from its card only in the
	// order of its groups and values, so neither counts as changed.
	wantStats := RestrictionStats{Differing: 6, Changed: 4, Skipped: []string{"angleddeflectors"}}
	if !reflect.DeepEqual(got.RestrictionStats, wantStats) {
		t.Errorf("RestrictionStats = %+v, want %+v", got.RestrictionStats, wantStats)
	}
}

func TestLoadRejectsRestrictedTagWithoutMatchingCount(t *testing.T) {
	cards := []carddata.Upgrade{{XWS: "sense", Name: "Sense", Slots: []string{"Talent"}}}
	upgrades := `{"sense": {"name": "Sense", "slots": ["Talent"], "restricted": 2,
		"restrictions": [{"keywords": ["Restricted-1"]}]}}`

	if _, err := Load(testFS(upgrades), cards); err == nil || !strings.Contains(err.Error(), `"Restricted-1" but restricted count 2`) {
		t.Errorf("Load error = %v, want one naming the mismatched tag", err)
	}
}

func TestLoadTellsMissingRestrictionsFromEmpty(t *testing.T) {
	cards := []carddata.Upgrade{{XWS: "maul", Name: "Maul", Slots: []string{"Crew"}, Restrictions: scum()}}

	got, err := Load(testFS(`{"maul": {"name": "Maul", "slots": ["Crew"], "restrictions": []}}`), cards)
	if err != nil {
		t.Fatal(err)
	}
	if want := []carddata.UpgradeRestrictions{{UpgradeXWS: "maul"}}; !reflect.DeepEqual(got.Restrictions, want) {
		t.Errorf("empty list: Restrictions = %+v, want %+v", got.Restrictions, want)
	}

	for name, upgrades := range map[string]string{
		"missing": `{"maul": {"name": "Maul", "slots": ["Crew"]}}`,
		"null":    `{"maul": {"name": "Maul", "slots": ["Crew"], "restrictions": null}}`,
	} {
		t.Run(name, func(t *testing.T) {
			_, err := Load(testFS(upgrades), cards)
			if err == nil || !strings.Contains(err.Error(), `upgrade "maul" has no restrictions list`) {
				t.Errorf("Load error = %v, want one naming the upgrade without restrictions", err)
			}
		})
	}
}

// TestPinnedReleaseListsRestrictions checks that no upgrade in the pinned release fails the import
// for lacking a restrictions list.
func TestPinnedReleaseListsRestrictions(t *testing.T) {
	fsys := os.DirFS(pinnedRelease)
	_, rev, err := currentRevision(fsys)
	if err != nil {
		t.Fatal(err)
	}
	var entries map[string]upgradeEntry
	if err := readJSON(fsys, rev.Files[upgradesFile], &entries); err != nil {
		t.Fatal(err)
	}
	for xwaID, u := range entries {
		if _, _, err := parseXWARestrictions(xwaID, u); err != nil {
			t.Error(err)
		}
	}
}
