package pointsservice

import (
	"context"
	"errors"
	"slices"
	"testing"

	"connectrpc.com/connect/v2"

	pointsv1 "github.com/jchurchman/xwa-squad-builder/backend/gen/xwa/points/v1"
	"github.com/jchurchman/xwa-squad-builder/backend/internal/carddata"
	"github.com/jchurchman/xwa-squad-builder/backend/internal/store"
)

type fakeVersions struct {
	version *store.PointsVersion
	err     error
}

func (f fakeVersions) LatestPublishedPointsVersion(context.Context, string) (*store.PointsVersion, error) {
	return f.version, f.err
}

func TestGetPointsVersionErrors(t *testing.T) {
	tests := map[string]struct {
		source   string
		versions fakeVersions
		want     connect.Code
	}{
		"unknown source":  {source: "fantasy", want: connect.CodeInvalidArgument},
		"no version yet":  {source: "xwa", versions: fakeVersions{err: store.ErrNoPointsVersion}, want: connect.CodeNotFound},
		"store error":     {source: "amg", versions: fakeVersions{err: errors.New("disk on fire")}, want: connect.CodeInternal},
		"source required": {source: "", want: connect.CodeInvalidArgument},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			_, err := New(tt.versions).GetPointsVersion(context.Background(), &pointsv1.GetPointsVersionRequest{Source: tt.source})
			if got := connect.CodeOf(err); got != tt.want {
				t.Errorf("code = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestGetPointsVersionConvertsCosts(t *testing.T) {
	three := 3
	svc := New(fakeVersions{version: &store.PointsVersion{
		Source: "amg", Label: "xwing-data2 3.9.1 @0dc446f", MaxListPoints: 20,
		Pilots: []carddata.PilotCost{{PilotXWS: "lukeskywalker", Cost: 6, Loadout: 10, Slots: []string{"Talent"}, Formats: []carddata.Format{carddata.FormatEpic}}},
		Upgrades: []carddata.UpgradeCost{
			{UpgradeXWS: "000", Cost: &three, Formats: []carddata.Format{carddata.FormatEpic}},
			{UpgradeXWS: "combatboardingtube"},
		},
	}})

	res, err := svc.GetPointsVersion(context.Background(), &pointsv1.GetPointsVersionRequest{Source: "amg"})
	if err != nil {
		t.Fatal(err)
	}
	v := res.GetVersion()
	if v.GetLabel() != "xwing-data2 3.9.1 @0dc446f" || v.GetMaxListPoints() != 20 {
		t.Errorf("version = %v", v)
	}
	if p := v.GetPilotCosts()[0]; p.GetCost() != 6 || p.GetLoadout() != 10 || p.GetSlots()[0] != "Talent" ||
		!slices.Equal(p.GetFormats(), []string{"epic"}) {
		t.Errorf("pilot cost = %v", p)
	}
	priced, unpriced := v.GetUpgradeCosts()[0], v.GetUpgradeCosts()[1]
	if priced.Cost == nil || priced.GetCost() != 3 || !slices.Equal(priced.GetFormats(), []string{"epic"}) {
		t.Errorf("priced upgrade = %v, want cost 3 in epic", priced)
	}
	if unpriced.Cost != nil {
		t.Errorf("unpriced upgrade = %v, want no cost", unpriced)
	}
}

func TestGetPointsVersionConvertsRestrictedEntries(t *testing.T) {
	svc := New(fakeVersions{version: &store.PointsVersion{
		Source: "xwa", Label: "50P 2.1.1 @bb6f2af", MaxListPoints: 50,
		Restricted: []carddata.RestrictedEntry{{
			Faction: "scumandvillainy", Kind: carddata.RestrictedPilot, ShipOrType: "M3-A Interceptor",
			Name: "Cartel Spacer", MaxCopies: 3,
		}},
	}})

	res, err := svc.GetPointsVersion(context.Background(), &pointsv1.GetPointsVersionRequest{Source: "xwa"})
	if err != nil {
		t.Fatal(err)
	}
	entries := res.GetVersion().GetRestrictedEntries()
	if len(entries) != 1 {
		t.Fatalf("restricted entries = %v, want one", entries)
	}
	e := entries[0]
	if e.GetFaction() != "scumandvillainy" || e.GetKind() != "Pilot" || e.GetShipOrType() != "M3-A Interceptor" ||
		e.GetName() != "Cartel Spacer" || e.GetMaxCopies() != 3 {
		t.Errorf("restricted entry = %v, want Cartel Spacer limited to 3 in Scum", e)
	}
}

func TestGetPointsVersionConvertsUpgradeRestrictions(t *testing.T) {
	svc := New(fakeVersions{version: &store.PointsVersion{
		Source: "xwa", Label: "50P 2.1.1 @bb6f2af", MaxListPoints: 50,
		Restrictions: []carddata.UpgradeRestrictions{
			{UpgradeXWS: "bobafett-gunner", Groups: []carddata.RestrictionGroup{{Factions: []string{"scumandvillainy"}}}},
			{UpgradeXWS: "sense"},
		},
	}})

	res, err := svc.GetPointsVersion(context.Background(), &pointsv1.GetPointsVersionRequest{Source: "xwa"})
	if err != nil {
		t.Fatal(err)
	}
	got := res.GetVersion().GetUpgradeRestrictions()
	if len(got) != 2 || got[0].GetUpgradeXws() != "bobafett-gunner" ||
		!slices.Equal(got[0].GetGroups()[0].GetFactions(), []string{"scumandvillainy"}) || len(got[1].GetGroups()) != 0 {
		t.Errorf("upgrade restrictions = %v, want Boba Fett's Scum group, then none for Sense", got)
	}
}
