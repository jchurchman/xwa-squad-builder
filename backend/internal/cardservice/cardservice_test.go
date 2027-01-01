package cardservice

import (
	"context"
	"errors"
	"testing"

	"connectrpc.com/connect/v2"

	cardsv1 "github.com/jchurchman/xwa-squad-builder/backend/gen/xwa/cards/v1"
	"github.com/jchurchman/xwa-squad-builder/backend/internal/carddata"
	"github.com/jchurchman/xwa-squad-builder/backend/internal/store"
)

type fakeCards struct {
	ships    []store.FactionShip
	upgrades []carddata.Upgrade
	err      error
}

func (f fakeCards) ListShips(context.Context, string) ([]store.FactionShip, error) {
	return f.ships, f.err
}

func (f fakeCards) ListUpgrades(context.Context) ([]carddata.Upgrade, error) {
	return f.upgrades, f.err
}

func TestListShipsRequiresFaction(t *testing.T) {
	_, err := New(fakeCards{}).ListShips(context.Background(), &cardsv1.ListShipsRequest{})
	if connect.CodeOf(err) != connect.CodeInvalidArgument {
		t.Fatalf("code = %v, want InvalidArgument", connect.CodeOf(err))
	}
}

func TestStoreErrorsAreHidden(t *testing.T) {
	svc := New(fakeCards{err: errors.New("disk on fire")})

	_, err := svc.ListShips(context.Background(), &cardsv1.ListShipsRequest{FactionXws: "rebelalliance"})
	if connect.CodeOf(err) != connect.CodeInternal {
		t.Errorf("ListShips code = %v, want Internal", connect.CodeOf(err))
	}

	_, err = svc.ListUpgrades(context.Background(), &cardsv1.ListUpgradesRequest{})
	if connect.CodeOf(err) != connect.CodeInternal {
		t.Errorf("ListUpgrades code = %v, want Internal", connect.CodeOf(err))
	}
}

func TestListShipsConvertsShips(t *testing.T) {
	svc := New(fakeCards{ships: []store.FactionShip{{
		Ship: carddata.Ship{
			XWS: "t65xwing", Name: "T-65 X-wing", Size: "Small",
			Actions: []carddata.Action{{Type: "Focus", Difficulty: "White"}},
			Dial:    []string{"1TW", "2BB"},
		},
		Pilots: []carddata.Pilot{{
			XWS: "lukeskywalker", Name: "Luke Skywalker", Initiative: 5, Limited: 1,
			Slots: []string{"Force Power"}, ForceSides: []string{"light"},
			Ability: "After you [Focus], gain 1 force.", Text: "A farm boy.", Dial: []string{"1TW"},
			ShipAbility: "Autothrusters", ShipAbilityText: "After you perform an action, you may perform a red [Boost].",
		}},
	}}})

	res, err := svc.ListShips(context.Background(), &cardsv1.ListShipsRequest{FactionXws: "rebelalliance"})
	if err != nil {
		t.Fatal(err)
	}
	if len(res.GetShips()) != 1 {
		t.Fatalf("got %d ships, want 1", len(res.GetShips()))
	}
	ship := res.GetShips()[0]
	if ship.GetSize() != "Small" || ship.GetActions()[0].GetType() != "Focus" {
		t.Errorf("unexpected ship %v", ship)
	}
	if got := ship.GetDial(); len(got) != 2 || got[0] != "1TW" || got[1] != "2BB" {
		t.Errorf("dial = %v, want [1TW 2BB]", got)
	}
	pilot := ship.GetPilots()[0]
	if got := pilot.GetDial(); len(got) != 1 || got[0] != "1TW" {
		t.Errorf("pilot dial = %v, want [1TW]", got)
	}
	if pilot.GetLimited() != 1 || pilot.GetSlots()[0] != "Force Power" || pilot.GetForceSides()[0] != "light" {
		t.Errorf("unexpected pilot %v", pilot)
	}
	if pilot.GetAbility() != "After you [Focus], gain 1 force." || pilot.GetText() != "A farm boy." ||
		pilot.GetShipAbilityText() != "After you perform an action, you may perform a red [Boost]." {
		t.Errorf("pilot text = %q, %q, %q", pilot.GetAbility(), pilot.GetText(), pilot.GetShipAbilityText())
	}
}

func TestListUpgradesConvertsRestrictions(t *testing.T) {
	nonLimited := false
	svc := New(fakeCards{upgrades: []carddata.Upgrade{{
		XWS: "000", Name: "0-0-0", Slots: []string{"Crew"}, Limited: 1,
		Restrictions: []carddata.RestrictionGroup{
			{Factions: []string{"scumandvillainy"}, Names: []string{"Darth Vader"}},
			{Actions: []carddata.Action{{Type: "Calculate"}}, NonLimited: &nonLimited},
		},
	}}})

	res, err := svc.ListUpgrades(context.Background(), &cardsv1.ListUpgradesRequest{})
	if err != nil {
		t.Fatal(err)
	}
	groups := res.GetUpgrades()[0].GetRestrictions()
	if len(groups) != 2 {
		t.Fatalf("got %d restriction groups, want 2", len(groups))
	}
	if groups[0].GetNames()[0] != "Darth Vader" || groups[1].GetActions()[0].GetType() != "Calculate" {
		t.Errorf("unexpected restrictions %v", groups)
	}
	if groups[1].NonLimited == nil || groups[1].GetNonLimited() {
		t.Errorf("non_limited = %v, want explicitly false", groups[1].NonLimited)
	}
}

func TestListUpgradesConvertsGrants(t *testing.T) {
	svc := New(fakeCards{upgrades: []carddata.Upgrade{{
		XWS: "havoc", Name: "Havoc", Slots: []string{"Title"},
		Grants: carddata.Grants{
			Actions:    []carddata.Action{{Type: "Boost", Difficulty: "White"}},
			Arcs:       []string{"Single Turret Arc"},
			ForceSides: []string{"dark"},
			Slots:      []carddata.SlotGrant{{Slot: "Sensor", Amount: 1}, {Slot: "Crew", Amount: -1}},
			Stats:      []carddata.StatGrant{{Stat: "attack", Amount: 1, Arc: "Front Arc"}},
			Maneuvers:  []carddata.ManeuverGrant{{Speeds: []int{3}, Bearings: []string{"T"}, Amount: -1}, {Amount: 1}},
		},
	}}})

	res, err := svc.ListUpgrades(context.Background(), &cardsv1.ListUpgradesRequest{})
	if err != nil {
		t.Fatal(err)
	}
	grants := res.GetUpgrades()[0].GetGrants()
	if grants.GetActions()[0].GetType() != "Boost" || grants.GetArcs()[0] != "Single Turret Arc" ||
		grants.GetForceSides()[0] != "dark" {
		t.Errorf("unexpected grants %v", grants)
	}
	slots := grants.GetSlots()
	if len(slots) != 2 || slots[0].GetSlot() != "Sensor" || slots[1].GetAmount() != -1 {
		t.Errorf("slot grants = %v, want Sensor +1 and Crew -1", slots)
	}
	stats := grants.GetStats()
	if len(stats) != 1 || stats[0].GetStat() != "attack" || stats[0].GetAmount() != 1 || stats[0].GetArc() != "Front Arc" {
		t.Errorf("stat grants = %v, want Front Arc attack +1", stats)
	}
	maneuvers := grants.GetManeuvers()
	if len(maneuvers) != 2 || maneuvers[0].GetSpeeds()[0] != 3 || maneuvers[0].GetBearings()[0] != "T" ||
		maneuvers[0].GetAmount() != -1 || maneuvers[1].GetAmount() != 1 {
		t.Errorf("maneuver grants = %v, want speed 3 turns -1 and all +1", maneuvers)
	}
}

func TestListUpgradesConvertsSides(t *testing.T) {
	svc := New(fakeCards{upgrades: []carddata.Upgrade{{
		XWS: "delta7b", Name: "Delta-7B", Slots: []string{"Configuration"},
		Sides: []carddata.UpgradeSide{
			{Title: "Delta-7B", Ability: "Front.", Text: "A Jedi starfighter."},
			{Title: "Delta-7B (Back)", Ability: "Back."},
		},
	}}})

	res, err := svc.ListUpgrades(context.Background(), &cardsv1.ListUpgradesRequest{})
	if err != nil {
		t.Fatal(err)
	}
	sides := res.GetUpgrades()[0].GetSides()
	if len(sides) != 2 || sides[0].GetTitle() != "Delta-7B" || sides[0].GetAbility() != "Front." ||
		sides[0].GetText() != "A Jedi starfighter." || sides[1].GetTitle() != "Delta-7B (Back)" || sides[1].GetAbility() != "Back." {
		t.Errorf("sides = %v, want both sides with their text", sides)
	}
}
