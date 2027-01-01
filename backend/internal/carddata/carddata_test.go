package carddata

import (
	"reflect"
	"strings"
	"testing"
	"testing/fstest"
)

const testManifest = `{
	"version": "3.9.1",
	"pilots": [
		{"faction": "rebelalliance", "ships": ["data/pilots/rebel/tie.json", "data/pilots/rebel/xwing.json"]},
		{"faction": "galacticempire", "ships": ["data/pilots/empire/tie.json"]}
	],
	"upgrades": ["data/upgrades/crew.json"]
}`

const testXWing = `{
	"xws": "t65xwing", "name": "T-65 X-wing", "size": "Small",
	"actions": [{"type": "Focus", "difficulty": "White"}, {"type": "Barrel Roll", "difficulty": "White", "linked": {"type": "Focus", "difficulty": "Red"}}],
	"dial": ["1TW", "2BB", "0SR"],
	"stats": [{"type": "attack", "arc": "Front Arc", "value": 3}, {"type": "agility", "value": 2}],
	"pilots": [{
		"xws": "lukeskywalker", "name": "Luke Skywalker", "initiative": 5, "limited": 1,
		"cost": 6, "loadout": 10, "standard": true, "extended": true, "epic": true,
		"slots": ["Force Power", "Astromech"], "keywords": ["X-wing"],
		"ability": "After you [Focus], gain 1 force.", "text": "A farm boy.",
		"force": {"value": 2, "side": ["light"]},
		"dial": ["1TW", "2FB"]
	}]
}`

const testUpgrades = `[
	{
		"xws": "000", "name": "0-0-0", "limited": 1, "cost": {"value": 3}, "extended": true, "epic": true,
		"sides": [{"title": "0-0-0", "type": "Crew", "slots": ["Crew"], "ability": "At the start of the Engagement Phase, you may choose 1 enemy ship.", "text": "A droid."}],
		"restrictions": [{"factions": ["scumandvillainy"], "names": ["Darth Vader"]}, {"action": {"type": "Calculate"}}]
	},
	{
		"xws": "admiralozzel", "name": "Admiral Ozzel", "limited": 1, "standardLoadoutOnly": true,
		"sides": [{"type": "Command", "slots": ["Command", "Crew"]}]
	},
	{
		"xws": "combatboardingtube", "name": "Combat Boarding Tube", "cost": {"value": "?"}, "epic": true,
		"sides": [{"type": "Command", "slots": ["Command"]}]
	},
	{
		"xws": "tiedefenderelite", "name": "TIE Defender Elite",
		"sides": [{"title": "TIE Defender Elite", "type": "Title", "slots": ["Title"], "grants": [
			{"type": "maneuver", "value": {"bearings": ["T", "Y"]}, "amount": -1},
			{"type": "maneuver", "value": {"speeds": [3, 4], "bearings": ["K"]}, "amount": 1}
		]}]
	},
	{
		"xws": "delta7b", "name": "Delta-7B",
		"sides": [
			{"title": "Delta-7B", "type": "Configuration", "slots": ["Configuration"], "ability": "Front side.", "grants": [
				{"type": "stat", "value": "attack", "arc": "Front Arc", "amount": 1},
				{"type": "action", "value": {"type": "Boost", "difficulty": "White", "linked": {"type": "Lock", "difficulty": "Red"}}},
				{"type": "arc", "value": "Single Turret Arc"},
				{"type": "force", "value": {"side": ["dark"]}, "amount": 1},
				{"type": "slot", "value": "astromech", "amount": 2},
				{"type": "slot", "value": "Crew", "amount": -1}
			]},
			{"title": "Delta-7B (Back)", "type": "Configuration", "ability": "Back side.", "grants": [{"type": "action", "value": {"type": "Evade"}}]}
		]
	}
]`

func testFS() fstest.MapFS {
	return fstest.MapFS{
		manifestPath:                   {Data: []byte(testManifest)},
		"data/pilots/rebel/tie.json":   {Data: []byte(`{"xws": "tielnfighter", "name": "TIE/ln Fighter", "size": "Small", "pilots": [{"xws": "sabinewren-tielnfighter", "name": "Sabine Wren", "initiative": 3, "cost": 4, "loadout": 8, "epic": true}]}`)},
		"data/pilots/rebel/xwing.json": {Data: []byte(testXWing)},
		"data/pilots/empire/tie.json":  {Data: []byte(`{"xws": "tielnfighter", "name": "TIE/ln Fighter", "size": "Small", "pilots": [{"xws": "blacksquadronace", "name": "Black Squadron Ace", "initiative": 3, "cost": 3, "standardLoadout": ["admiralozzel"], "shipAbility": {"name": "Autothrusters", "text": "After you perform an action, you may perform a red [Boost]."}}]}`)},
		"data/upgrades/crew.json":      {Data: []byte(testUpgrades)},
	}
}

func TestLoadShipsAndPilots(t *testing.T) {
	cards, err := Load(testFS())
	if err != nil {
		t.Fatal(err)
	}

	wantShips := []Ship{
		{XWS: "tielnfighter", Name: "TIE/ln Fighter", Size: "Small"},
		{
			XWS: "t65xwing", Name: "T-65 X-wing", Size: "Small",
			Actions: []Action{{Type: "Focus", Difficulty: "White"}, {Type: "Barrel Roll", Difficulty: "White"}},
			Arcs:    []string{"Front Arc"},
			Dial:    []string{"1TW", "2BB", "0SR"},
		},
	}
	if !reflect.DeepEqual(cards.Ships, wantShips) {
		t.Errorf("ships = %+v, want %+v", cards.Ships, wantShips)
	}

	wantPilots := []Pilot{
		{XWS: "sabinewren-tielnfighter", Name: "Sabine Wren", Initiative: 3, ShipXWS: "tielnfighter", FactionXWS: "rebelalliance"},
		{
			XWS: "lukeskywalker", Name: "Luke Skywalker", Initiative: 5, Limited: 1, ShipXWS: "t65xwing", FactionXWS: "rebelalliance",
			Slots: []string{"Force Power", "Astromech"}, Keywords: []string{"X-wing"}, ForceSides: []string{"light"},
			Ability: "After you [Focus], gain 1 force.", Text: "A farm boy.", Dial: []string{"1TW", "2FB"},
		},
		{
			XWS: "blacksquadronace", Name: "Black Squadron Ace", Initiative: 3, ShipXWS: "tielnfighter", FactionXWS: "galacticempire",
			StandardLoadout: []string{"admiralozzel"}, ShipAbility: "Autothrusters",
			ShipAbilityText: "After you perform an action, you may perform a red [Boost].",
		},
	}
	if !reflect.DeepEqual(cards.Pilots, wantPilots) {
		t.Errorf("pilots = %+v, want %+v", cards.Pilots, wantPilots)
	}
}

func TestLoadUpgrades(t *testing.T) {
	cards, err := Load(testFS())
	if err != nil {
		t.Fatal(err)
	}

	want := []Upgrade{
		{
			XWS: "000", Name: "0-0-0", Slots: []string{"Crew"}, Limited: 1,
			Restrictions: []RestrictionGroup{
				{Factions: []string{"scumandvillainy"}, Names: []string{"Darth Vader"}},
				{Actions: []Action{{Type: "Calculate"}}},
			},
			Sides: []UpgradeSide{{
				Title: "0-0-0", Ability: "At the start of the Engagement Phase, you may choose 1 enemy ship.", Text: "A droid.",
			}},
		},
		{
			XWS: "admiralozzel", Name: "Admiral Ozzel", Slots: []string{"Command", "Crew"}, Limited: 1, StandardLoadoutOnly: true,
			Sides: []UpgradeSide{{}},
		},
		{XWS: "combatboardingtube", Name: "Combat Boarding Tube", Slots: []string{"Command"}, Sides: []UpgradeSide{{}}},
		{
			XWS: "tiedefenderelite", Name: "TIE Defender Elite", Slots: []string{"Title"},
			Grants: Grants{
				Maneuvers: []ManeuverGrant{
					{Bearings: []string{"T", "Y"}, Amount: -1},
					{Speeds: []int{3, 4}, Bearings: []string{"K"}, Amount: 1},
				},
			},
			Sides: []UpgradeSide{{Title: "TIE Defender Elite"}},
		},
		{
			XWS: "delta7b", Name: "Delta-7B", Slots: []string{"Configuration"},
			Grants: Grants{
				Actions:    []Action{{Type: "Boost", Difficulty: "White"}},
				Arcs:       []string{"Single Turret Arc"},
				ForceSides: []string{"dark"},
				Slots:      []SlotGrant{{Slot: "Astromech", Amount: 2}, {Slot: "Crew", Amount: -1}},
				Stats:      []StatGrant{{Stat: "attack", Amount: 1, Arc: "Front Arc"}, {Stat: "force", Amount: 1}},
			},
			Sides: []UpgradeSide{{Title: "Delta-7B", Ability: "Front side."}, {Title: "Delta-7B (Back)", Ability: "Back side."}},
		},
	}
	if !reflect.DeepEqual(cards.Upgrades, want) {
		t.Errorf("upgrades = %+v, want %+v", cards.Upgrades, want)
	}
}

func TestLoadAMGPoints(t *testing.T) {
	cards, err := Load(testFS())
	if err != nil {
		t.Fatal(err)
	}

	want := AMGPoints{
		DataVersion: "3.9.1",
		Pilots: []PilotCost{
			{PilotXWS: "sabinewren-tielnfighter", Cost: 4, Loadout: 8, Formats: []Format{FormatEpic}},
			{
				PilotXWS: "lukeskywalker", Cost: 6, Loadout: 10, Slots: []string{"Force Power", "Astromech"},
				Formats: []Format{FormatStandard, FormatExtended, FormatEpic},
			},
			{PilotXWS: "blacksquadronace", Cost: 3},
		},
		Upgrades: []UpgradeCost{
			{UpgradeXWS: "000", Cost: intPtr(3), Formats: []Format{FormatExtended, FormatEpic}},
			{UpgradeXWS: "combatboardingtube"},
			{UpgradeXWS: "tiedefenderelite"},
			{UpgradeXWS: "delta7b"},
		},
	}
	if !reflect.DeepEqual(cards.AMGPoints, want) {
		t.Errorf("AMGPoints = %+v, want %+v", cards.AMGPoints, want)
	}
}

func TestLoadAMGPointsRecordsNonAMGPilotAsIllegal(t *testing.T) {
	fsys := testFS()
	fsys["data/pilots/empire/tie.json"] = &fstest.MapFile{Data: []byte(
		`{"xws": "tielnfighter", "name": "TIE/ln Fighter", "pilots": [{"xws": "zeta5-evacuationofdqar", "name": "Zeta 5", "initiative": 2, "loadout": 6, "slots": ["Talent"], "standard": false, "extended": false, "epic": false}]}`,
	)}

	cards, err := Load(fsys)
	if err != nil {
		t.Fatal(err)
	}
	got := cards.AMGPoints.Pilots[len(cards.AMGPoints.Pilots)-1]
	if want := (PilotCost{PilotXWS: "zeta5-evacuationofdqar"}); !reflect.DeepEqual(got, want) {
		t.Errorf("pilot cost = %+v, want %+v", got, want)
	}
}

func TestLoadRejectsMissingCosts(t *testing.T) {
	tests := map[string]struct {
		path, data, wantErr string
	}{
		"pilot legal in a format": {
			path:    "data/pilots/empire/tie.json",
			data:    `{"xws": "tielnfighter", "name": "TIE/ln Fighter", "pilots": [{"xws": "blacksquadronace", "name": "Black Squadron Ace", "initiative": 3, "epic": true}]}`,
			wantErr: `pilot "blacksquadronace" in data/pilots/empire/tie.json has no cost`,
		},
		"upgrade cost that is neither a number nor ?": {
			path:    "data/upgrades/crew.json",
			data:    `[{"xws": "000", "name": "0-0-0", "cost": {"value": "free"}, "sides": [{"type": "Crew"}]}]`,
			wantErr: `upgrade "000" in data/upgrades/crew.json: cost "free" is neither a number nor "?"`,
		},
		"upgrade that is not standard-loadout-only": {
			path:    "data/upgrades/crew.json",
			data:    `[{"xws": "000", "name": "0-0-0", "epic": true, "sides": [{"type": "Crew"}]}]`,
			wantErr: `upgrade "000" in data/upgrades/crew.json has no cost`,
		},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			fsys := testFS()
			fsys[tt.path] = &fstest.MapFile{Data: []byte(tt.data)}

			_, err := Load(fsys)
			if err == nil || err.Error() != tt.wantErr {
				t.Fatalf("err = %v, want %q", err, tt.wantErr)
			}
		})
	}
}

func TestLoadRejectsUnknownRestrictions(t *testing.T) {
	fsys := testFS()
	fsys["data/upgrades/crew.json"] = &fstest.MapFile{Data: []byte(
		`[{"xws": "x", "name": "X", "sides": [{"type": "Crew"}], "restrictions": [{"pointsBelow": 5}]}]`,
	)}

	_, err := Load(fsys)
	if err == nil || !strings.Contains(err.Error(), "pointsBelow") {
		t.Fatalf("err = %v, want an error naming the unknown restriction", err)
	}
}

func TestLoadRejectsGrantsItCannotRead(t *testing.T) {
	tests := []struct {
		name    string
		grant   string
		wantErr string
	}{
		{name: "unknown type", grant: `{"type": "dial", "value": "1"}`, wantErr: `unknown grant type "dial"`},
		{name: "unknown maneuver key", grant: `{"type": "maneuver", "value": {"speed": [1]}, "amount": -1}`, wantErr: "speed"},
		{name: "maneuver without amount", grant: `{"type": "maneuver", "value": {"speeds": [1]}}`, wantErr: "amount 0"},
		{name: "maneuver amount too large", grant: `{"type": "maneuver", "value": {}, "amount": 2}`, wantErr: "amount 2"},
		{name: "unknown key", grant: `{"type": "slot", "value": "Crew", "amount": 1, "faction": "x"}`, wantErr: "faction"},
		{name: "unknown slot", grant: `{"type": "slot", "value": "Shield", "amount": 1}`, wantErr: `unknown slot "Shield"`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			fsys := testFS()
			fsys["data/upgrades/crew.json"] = &fstest.MapFile{Data: []byte(
				`[{"xws": "x", "name": "X", "sides": [{"type": "Crew", "slots": ["Crew"], "grants": [` + tt.grant + `]}]}]`,
			)}

			_, err := Load(fsys)
			if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
				t.Fatalf("err = %v, want one containing %q", err, tt.wantErr)
			}
		})
	}
}

func TestLoadRejectsUnknownSlots(t *testing.T) {
	tests := []struct {
		name, path, data, wantErr string
	}{
		{
			name:    "pilot slot",
			path:    "data/pilots/rebel/tie.json",
			data:    `{"xws": "tielnfighter", "name": "TIE/ln Fighter", "pilots": [{"xws": "sabinewren-tielnfighter", "name": "Sabine Wren", "slots": ["Talent", "Shield"]}]}`,
			wantErr: `pilot "sabinewren-tielnfighter" in data/pilots/rebel/tie.json: unknown slot "Shield"`,
		},
		{
			name:    "upgrade slot",
			path:    "data/upgrades/crew.json",
			data:    `[{"xws": "x", "name": "X", "sides": [{"type": "Crew", "slots": ["Crew", "crew"]}]}]`,
			wantErr: `upgrade "x" in data/upgrades/crew.json: unknown slot "crew"`,
		},
		{
			name:    "upgrade type standing in for its slots",
			path:    "data/upgrades/crew.json",
			data:    `[{"xws": "x", "name": "X", "sides": [{"type": "Shield"}]}]`,
			wantErr: `upgrade "x" in data/upgrades/crew.json: unknown slot "Shield"`,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			fsys := testFS()
			fsys[tt.path] = &fstest.MapFile{Data: []byte(tt.data)}

			_, err := Load(fsys)
			if err == nil || err.Error() != tt.wantErr {
				t.Fatalf("err = %v, want %q", err, tt.wantErr)
			}
		})
	}
}

func TestLoadRejectsDuplicatePilots(t *testing.T) {
	ship := `{"xws": "t65xwing", "name": "T-65 X-wing", "pilots": [{"xws": "lukeskywalker", "name": "Luke Skywalker", "initiative": 5}]}`
	fsys := fstest.MapFS{
		manifestPath: {Data: []byte(`{"pilots": [{"faction": "rebelalliance", "ships": ["a.json", "b.json"]}]}`)},
		"a.json":     {Data: []byte(ship)},
		"b.json":     {Data: []byte(ship)},
	}

	_, err := Load(fsys)
	if err == nil || !strings.Contains(err.Error(), "duplicate pilot") {
		t.Fatalf("err = %v, want duplicate pilot error", err)
	}
}

func TestLoadRejectsUnknownStandardLoadoutUpgrades(t *testing.T) {
	fsys := testFS()
	fsys["data/pilots/empire/tie.json"] = &fstest.MapFile{Data: []byte(
		`{"xws": "tielnfighter", "name": "TIE/ln Fighter", "size": "Small", "pilots": [{"xws": "blacksquadronace", "name": "Black Squadron Ace", "initiative": 3, "cost": 3, "standardLoadout": ["nosuchupgrade"]}]}`)}

	_, err := Load(fsys)
	if err == nil || !strings.Contains(err.Error(), `standard loadout upgrade "nosuchupgrade"`) {
		t.Fatalf("err = %v, want unknown standard loadout upgrade error", err)
	}
}

func TestParsePin(t *testing.T) {
	tests := []struct {
		in      string
		want    Pin
		wantErr bool
	}{
		{in: "jchurchman/xwing-data2@abc123\n", want: Pin{Repo: "jchurchman/xwing-data2", Commit: "abc123"}},
		{in: "xwing-data2@abc123", wantErr: true},
		{in: "jchurchman/xwing-data2", wantErr: true},
		{in: "jchurchman/xwing-data2@", wantErr: true},
	}
	for _, tt := range tests {
		got, err := ParsePin(tt.in)
		if (err != nil) != tt.wantErr {
			t.Errorf("ParsePin(%q) err = %v, wantErr %v", tt.in, err, tt.wantErr)
			continue
		}
		if got != tt.want {
			t.Errorf("ParsePin(%q) = %+v, want %+v", tt.in, got, tt.want)
		}
	}
}

func intPtr(v int) *int { return &v }
