package store

import (
	"context"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/jchurchman/xwa-squad-builder/backend/internal/carddata"
)

var (
	testXWing = carddata.Ship{
		XWS: "t65xwing", Name: "T-65 X-wing", Size: "Small",
		Actions: []carddata.Action{{Type: "Focus", Difficulty: "White"}},
		Arcs:    []string{"Front Arc"},
		Dial:    []string{"1TW", "2BB"},
	}
	testTIE = carddata.Ship{XWS: "tielnfighter", Name: "TIE/ln Fighter", Size: "Small"}

	testLuke = carddata.Pilot{
		XWS: "lukeskywalker", Name: "Luke Skywalker", Initiative: 5, Limited: 1,
		ShipXWS: "t65xwing", FactionXWS: "rebelalliance",
		Slots: []string{"Force Power", "Astromech"}, Keywords: []string{"X-wing"},
		ForceSides: []string{"light"},
		Ability:    "After you [Focus], gain 1 force.", Text: "A farm boy.",
		Dial: []string{"1TW", "2FB"},
	}
	testEscort = carddata.Pilot{
		XWS: "bluesquadronescort", Name: "Blue Squadron Escort", Initiative: 2,
		ShipXWS: "t65xwing", FactionXWS: "rebelalliance", Slots: []string{"Astromech"},
	}
	testSabine = carddata.Pilot{
		XWS: "sabinewren-tielnfighter", Name: "Sabine Wren", Initiative: 3,
		ShipXWS: "tielnfighter", FactionXWS: "rebelalliance",
		StandardLoadout: []string{"r2d2"}, ShipAbility: "Autothrusters",
		ShipAbilityText: "After you perform an action, you may perform a red [Boost].",
		ShipActions:     []carddata.Action{{Type: "Evade", Difficulty: "White"}},
	}
	testBlackAce = carddata.Pilot{
		XWS: "blacksquadronace", Name: "Black Squadron Ace", Initiative: 3,
		ShipXWS: "tielnfighter", FactionXWS: "galacticempire",
	}

	testZeroZeroZero = carddata.Upgrade{
		XWS: "000", Name: "0-0-0", Slots: []string{"Crew"}, Limited: 1,
		Restrictions: []carddata.RestrictionGroup{
			{Factions: []string{"scumandvillainy"}, Names: []string{"Darth Vader"}},
		},
		Grants: carddata.Grants{
			Actions:    []carddata.Action{{Type: "Calculate", Difficulty: "White"}},
			Arcs:       []string{"Single Turret Arc"},
			ForceSides: []string{"dark"},
			Slots:      []carddata.SlotGrant{{Slot: "Crew", Amount: -1}},
			Stats:      []carddata.StatGrant{{Stat: "attack", Amount: 1, Arc: "Front Arc"}, {Stat: "hull", Amount: 1}},
			Maneuvers:  []carddata.ManeuverGrant{{Speeds: []int{3}, Bearings: []string{"T", "B"}, Amount: -1}},
		},
		Sides: []carddata.UpgradeSide{
			{Title: "0-0-0", Ability: "Front.", Text: "A droid."},
			{Title: "0-0-0 (Back)", Ability: "Back."},
		},
	}
	testOzzel = carddata.Upgrade{
		XWS: "admiralozzel", Name: "Admiral Ozzel", Slots: []string{"Command", "Crew"},
		Limited: 1, StandardLoadoutOnly: true,
	}

	testCards = &carddata.Cards{
		Ships:    []carddata.Ship{testTIE, testXWing},
		Pilots:   []carddata.Pilot{testLuke, testEscort, testSabine, testBlackAce},
		Upgrades: []carddata.Upgrade{testOzzel, testZeroZeroZero},
	}
)

func openTestStore(t *testing.T) *Store {
	t.Helper()
	st, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Close() })
	return st
}

func TestListShipsFiltersByFactionAndSorts(t *testing.T) {
	ctx := context.Background()
	st := openTestStore(t)
	if err := st.ReplaceCards(ctx, testCards); err != nil {
		t.Fatal(err)
	}

	got, err := st.ListShips(ctx, "rebelalliance")
	if err != nil {
		t.Fatal(err)
	}

	want := []FactionShip{
		{Ship: testXWing, Pilots: []carddata.Pilot{testEscort, testLuke}},
		{Ship: testTIE, Pilots: []carddata.Pilot{testSabine}},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("ListShips = %+v, want %+v", got, want)
	}
}

func TestListShipsKeepsSameNamedShipsSeparate(t *testing.T) {
	ctx := context.Background()
	st := openTestStore(t)
	cards := &carddata.Cards{
		Ships: []carddata.Ship{
			{XWS: "shipa", Name: "Same Name"},
			{XWS: "shipb", Name: "Same Name"},
		},
		Pilots: []carddata.Pilot{
			{XWS: "a1", Name: "A", Initiative: 1, ShipXWS: "shipa", FactionXWS: "rebelalliance"},
			{XWS: "b2", Name: "B", Initiative: 2, ShipXWS: "shipb", FactionXWS: "rebelalliance"},
			{XWS: "a3", Name: "C", Initiative: 3, ShipXWS: "shipa", FactionXWS: "rebelalliance"},
		},
	}
	if err := st.ReplaceCards(ctx, cards); err != nil {
		t.Fatal(err)
	}

	got, err := st.ListShips(ctx, "rebelalliance")
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || len(got[0].Pilots) != 2 || len(got[1].Pilots) != 1 {
		t.Errorf("ListShips = %+v, want shipa with 2 pilots then shipb with 1", got)
	}
}

func TestHasCards(t *testing.T) {
	ctx := context.Background()
	st := openTestStore(t)

	has, err := st.HasCards(ctx)
	if err != nil || has {
		t.Fatalf("before import: HasCards = %v, %v; want false, nil", has, err)
	}

	if err := st.ReplaceCards(ctx, testCards); err != nil {
		t.Fatal(err)
	}
	has, err = st.HasCards(ctx)
	if err != nil || !has {
		t.Fatalf("after import: HasCards = %v, %v; want true, nil", has, err)
	}
}

func TestReplaceCardsCanRunTwice(t *testing.T) {
	ctx := context.Background()
	st := openTestStore(t)
	for i := 0; i < 2; i++ {
		if err := st.ReplaceCards(ctx, testCards); err != nil {
			t.Fatalf("import %d: %v", i+1, err)
		}
	}

	got, err := st.ListShips(ctx, "galacticempire")
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || len(got[0].Pilots) != 1 {
		t.Errorf("after re-import got %+v, want one ship with one pilot", got)
	}
}

func TestReplaceCardsRecreatesOutdatedTables(t *testing.T) {
	ctx := context.Background()
	st := openTestStore(t)
	if _, err := st.db.ExecContext(ctx, "CREATE TABLE ships (xws TEXT PRIMARY KEY)"); err != nil {
		t.Fatal(err)
	}

	if err := st.ReplaceCards(ctx, testCards); err != nil {
		t.Fatalf("import over outdated tables: %v", err)
	}

	got, err := st.ListShips(ctx, "galacticempire")
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].Name != "TIE/ln Fighter" {
		t.Errorf("ListShips = %+v, want the TIE/ln Fighter", got)
	}
}

func TestListUpgradesSortsByName(t *testing.T) {
	ctx := context.Background()
	st := openTestStore(t)
	if err := st.ReplaceCards(ctx, testCards); err != nil {
		t.Fatal(err)
	}

	got, err := st.ListUpgrades(ctx)
	if err != nil {
		t.Fatal(err)
	}

	want := []carddata.Upgrade{testZeroZeroZero, testOzzel}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("ListUpgrades = %+v, want %+v", got, want)
	}
}
