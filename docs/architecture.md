# Architecture decisions

Living record of how the XWA Squad Builder is put together. Each decision has a status:

- **Accepted:** agreed; build on it.
- **Proposed:** a recommendation awaiting sign-off; build on it only if the task requires it, and
  flag that you did.
- **Open:** undecided; do not build on it.

Questions that only XWA can answer are tracked in [xwa-questions.md](xwa-questions.md). Some
decisions rest on working assumptions recorded there; they are marked "(working assumption)".

## Goals

1. Card data and points live outside UI code, so updating points or adding cards never requires
   a code change.
2. Three audiences:
   - **Public:** build lists against the current or a recent published points version.
   - **Testers:** build lists against the current playtest points.
   - **Points team:** edit points and move versions through their lifecycle.
3. Users can share lists by link without an account, and save lists to an account with Discord
   login.
4. Contribute improvements back to community projects (xwing-data2, XWS) where they apply.

## Roadmap

Milestones, in order. Each is tracked as a GitHub milestone holding its issues. Work only on the
current milestone unless an issue says otherwise.

1. **M1: Basic parity** with [YASB](https://yasb.app/), for public players, running locally:
   list building and validation (including the restricted list and XWA's own upgrade
   restrictions), ship dials, card text, sharing by URL, XWS import and export, and text export.
2. **M2: Enhanced parity**, locally: print view (handed off to Infinite Arenas if possible),
   card and rules browsers, obstacles, and Reddit and TTS exports.
3. **M3: Roles and points team**, built and tested locally: Discord login (D6) with a test
   helper that sets the user directly, roles, the points admin UI and CSV (D5), the version
   lifecycle, testing points served only to testers, saved lists, and backend list validation
   (D8).
4. **Hosting**: scoped after M3 (D10).
5. **Extras**: list-building controls meant to help an LLM build lists, ending in AI-assisted
   squad building. Scoped after hosting.

The client offers XWA points only. AMG points stay in the backend as imported data.

Not planned: Quickbuild, collections, the randomizer, and translations. For translations,
borrow from existing squad builders if they are ever needed.

## Decisions

### D1. Go backend replaces the Node server — Accepted

The Go server lives in `backend/`. It replaced a Node/Express server in `server/`, which was
removed once nothing depended on it. The React client in `client/` is kept.

### D2. Card definitions come from a fork of xwing-data2 — Accepted

[xwing-data2](https://github.com/xwingtmg/xwing-data2) is MIT-licensed JSON for every ship, pilot,
and upgrade, split by faction and card type, with card text and image URLs. Its last commit was in
January 2025 and it has no XWA content. So we fork it
([jchurchman/xwing-data2](https://github.com/jchurchman/xwing-data2)) and:

- add XWA cards and XWA card changes to the fork;
- extend its restriction format for XWA-only card restrictions;
- ignore the pilot `cost`, `loadout`, and `slots` fields and the upgrade `cost` field embedded in
  card files, since XWA changes those in its points versions (see D4). **Temporary:** until
  points versions exist, the import reads pilot `slots` from the card files as a stand-in;
- propose changes upstream where they are useful beyond this project.

How the backend gets the card data:

- `backend/cards.version` pins the fork commit to use, as `owner/repo@commit`.
- The import command (`backend/cmd/importcards`) downloads that exact commit from GitHub and
  loads it into SQLite.
- For local card editing, `CARD_DATA_PATH` points the import at a local checkout of the fork
  instead of downloading.
- Updating cards means changing the pinned commit and re-running the import.

A git submodule was considered and rejected: it pins just as well, but every clone, pull, and
card change needs extra submodule steps that are easy to forget.

**Card text, images, and attribution** (working assumption, Q2 and Q3):

- Card text is shown from the data. Images are linked by URL, as YASB does, not stored.
  - The import keeps each pilot's ability, text and ship ability text, and the title, ability and
    text of every upgrade side ([carddata.go](../backend/internal/carddata/carddata.go)).
  - The client shows it under the chosen pilot and each chosen upgrade, a two-sided upgrade's
    sides each starting with their title
    ([cardParagraphs.ts](../client/src/components/ListForm/ShipForm/cardParagraphs.ts)). Markers
    such as `[Focus]` are shown as written; icons come later.
  - The import also keeps each ship's `dial`, its base maneuvers as printed (speed, bearing and
    difficulty codes, e.g. `1TW`). The client shows it as a grid once a pilot is chosen
    ([dialRules.ts](../client/src/rules/dialRules.ts)). A pilot with its own `dial` (Stomeroni
    Starck) replaces the ship's. Upgrades that change maneuver difficulty carry `maneuvers`
    grants (speeds, bearing codes and an amount of -1 or +1). The client applies both: each grant moves the
    difficulty of the maneuvers it names one step (blue, white, red; purple never changes), and a
    maneuver that differs from the ship's printed dial is outlined.
- Every page carries an attribution footer, matching the one on xwing.life:

  > A volunteer, not-for-profit fan community. Not affiliated with Lucasfilm, Disney, Atomic
  > Mass Games, Asmodee, or FFG. Star Wars © Lucasfilm Ltd. X-Wing© Atomic Mass Games. All
  > trademarks belong to their respective owners.

### D3. Cards are identified by type + XWS ID — Accepted

XWS IDs are unique per card type, not globally. Each card type gets its own table (`ships`,
`pilots`, `upgrades`) with the XWS ID as that table's key, so uniqueness is per table and
collisions between types never matter. Anything that refers to a specific card from outside its
table (such as a points CSV row) must also say which type it is.

The restricted list is the exception: it works by card name, not card ID (see D4).

Database auto-increment IDs are never exposed outside the backend. Saved lists, URLs, and CSVs
use XWS IDs, so they survive a re-import.

### D4. Points are versioned in the database — Accepted

A points version holds everything a points release changes: the list size, squad points,
loadout values, pilot upgrade slots, format legality, upgrade costs, and the restricted list.
"Points version" and "points seed" always include pilot slots.

```text
points_versions
  id, source (xwa | amg), label, effective_date, max_list_points,
  status (draft | testing | published), based_on_version_id, created_at, status_changed_at

pilot_costs        (version_id, pilot_xws, cost, loadout, slots, formats)
upgrade_costs      (version_id, upgrade_xws, faction, cost, formats)
restricted_entries (version_id, faction, kind, ship_or_type, name, max_copies)
upgrade_restrictions (version_id, upgrade_xws, restrictions)
```

- **Labels** follow XWA's naming, e.g. `50P 2.1.1`. The effective date comes from the points
  release document. An AMG version's label names the xwing-data2 version and commit it was
  imported from, e.g. `xwing-data2 3.9.1 @0dc446f`.
- **List size** (`max_list_points`) is the most a list's pilots may cost together: 20 for AMG,
  50 for XWA. Upgrade costs do not count toward it; they only count against a pilot's loadout.
  It is stored per version so a release can change it.
- **Pilot slots** are the list of upgrade slots a pilot has, duplicates included (e.g. two
  Torpedo slots). They live in the points version because XWA can change them during the points
  and playtesting cycle.
- **Upgrade costs** are one cost per upgrade. A row with an empty `faction` applies to every
  faction; a row with a faction overrides it for that faction, for cross-faction upgrades priced
  differently per faction. XWA does not currently vary costs by ship size, initiative, or agility.
  A cost is empty when the source never priced the upgrade (AMG's `?`, or no cost and no legal
  format); such an upgrade is legal in no format.
- **Choosable upgrades:** a player can choose an upgrade only if the points version gives it a
  cost for the list's faction and lists the list's format. Upgrades with no cost row can still
  appear in a standard loadout pilot's fixed loadout. The card data's `standard_loadout_only`
  flag is not used for this: XWA may price an upgrade AMG kept standard-loadout-only.
- **Restricted entries** mirror the columns of XWA's restricted list (see D5). AMG versions have
  none: AMG named a restricted list but never defined how it works or put a card on it. `faction` is one of
  the seven factions or `Generic`; `kind` is `Pilot` or `Upgrade`; `ship_or_type` is the pilot's
  ship or the upgrade's type. The rule itself counts same-named ships and upgrades together (see
  D8).
- Every version holds a full copy of all of the above (roughly 1,300 rows plus the restricted
  list), not a diff. Copies are
  cheap at this size and make reading any version trivial.
- **Formats:** AMG has Standard, Extended, and Epic; XWA has Standard and Epic. Every format
  uses the same points and restricted list, so there are no per-format costs. Formats only decide
  which cards are legal: `formats` on each pilot and upgrade row lists the formats it may be used
  in (`standard`, `extended`, `epic`).
  - AMG rows take `formats` from xwing-data2's `standard`, `extended`, and `epic` flags.
  - XWA rows take `formats` from the `standard`, `extended`, and `epic` flags in XWA's points
    repository, as XWA sets them. The client offers only Standard and Epic for XWA lists.

**Lifecycle:** draft → testing → draft → testing → … → published.

- Each source has one draft at a time, shared by the whole points team. Only drafts are editable.
- Sending a draft to testers locks it as a `testing` version. A new draft is created immediately
  as a copy of that testing version, and the team edits that while waiting for feedback.
- Each tester round is fixed: a testing version never changes. Every round is kept, so there is a
  history of exactly what testers saw.
- Publishing promotes the newest `testing` version to `published`, since that is what testers
  validated. The next draft is a copy of it.
- Testers see one version at a time: the newest `testing` version.
- The public sees the current published version plus the two before it.
- AMG's official points are imported as `source = amg` versions from xwing-data2's `cost`,
  `loadout`, `slots`, and format flags, with `max_list_points` 20. They are read-only and
  imported as `published`. `make import` records one per pinned commit; importing from
  a local checkout (`CARD_DATA_PATH`) skips it, since a published version must come from a known
  commit. Standard-loadout-only upgrades have no cost row. Cards AMG never released, such as
  XWA-only cards in the fork, have no AMG cost and no AMG format flag; they get a row that is legal
  in no format.
- XWA's points are imported as `source = xwa` versions from the current release of XWA's points
  repository ([eirikmun/xwing-points](https://github.com/eirikmun/xwing-points)), pinned by
  `backend/points.version`, with `max_list_points` 50. **Temporary:** they are published as-is
  until XWA's points team edits drafts here. `make import` records one per pinned commit,
  labeled with XWA's release and the commit, e.g. `50P 2.1.1 @bb6f2af`, so a fix XWA makes to a
  release in place becomes a new version. A local import (`XWA_POINTS_PATH`, or
  `CARD_DATA_PATH`) only checks the points against the cards.
  - Pilots match cards by XWS ID. Upgrades match by name, because XWA's upgrade IDs sometimes
    name a different card (XWA's `r2d2` is the card data's `r2d2-crew`). Code:
    `backend/internal/xwapoints/xwapoints.go:329`.
    - The candidates are the cards with the upgrade's front-side name and front-side primary
      slot. With none, the candidate is the card with XWA's ID and that primary slot, since the
      card data names some two-sided cards after neither side (e.g. "Pivot Wing").
    - Among several candidates, the import prefers cards that are not standard-loadout-only,
      then cards with the same faction restriction, then the card with XWA's ID. A step that
      would leave none is skipped. Still several, or none, fails the import.
    - Two XWA upgrades matching the same card also fail the import
      (`backend/internal/xwapoints/xwapoints.go:281`).
  - The import logs every upgrade whose XWA ID differs from its card's, and every card upgrade XWA
    does not price (`backend/cmd/importcards/main.go:138`). An unpriced card gets a row legal in
    no format; a standard-loadout-only card XWA does not price gets no row and is not logged
    (`backend/internal/xwapoints/xwapoints.go:304`). XWA's `Payload` slot is the card data's
    `Device`.
  - XWA's restricted list is read from the non-zero `restricted` counts on its pilots and
    upgrades (`backend/internal/xwapoints/xwapoints.go:154`), with XWA's names.
    - A pilot's entry has its faction file's faction and XWA's ship name.
    - An upgrade's entry is `Generic`, since the upgrade's own faction restriction already limits
      who can take it. Its name and type are its front side's, with `Payload` as `Device`.
    - An entry whose name no card of its kind has fails the import
      (`backend/internal/store/points.go:58`). A `Pilot` entry may also name a pilot's ship ability.
  - XWA gives each of its upgrades a `restrictions` array, in xwing-data2's format; it is empty
    for an upgrade with none. The importer stores all of them in `upgrade_restrictions`, including
    those that match the card's (`backend/internal/xwapoints/restrictions.go:40`), so a later card
    import cannot change a version's rules. AMG versions have none.
    - An upgrade with no array fails the import, since that does not say whether it is
      unrestricted.
    - The importer compares each with its matched card's, ignoring the order of groups and of
      values. It logs how many differ, how many change the rules and which it skipped; for the
      pinned release (bb6f2af, against cards 8dd49ab) that is 140, 120 and 3.
    - `Restricted-N` keywords and sizes mirror the restricted list, so they are stripped
      (`restrictions.go:98`), after checking that N is the upgrade's `restricted` count. A group
      left with no conditions is dropped, and 17 upgrades match their card once stripped.
    - An upgrade with a `pilotStat` or `shipStat` group (Angled Deflectors, Automated Target
      Priority, Precision Ion Engines) is skipped: the version records the card's restrictions as
      they are at import. The stat values are free text, and D8 has no typed rule for them.
    - Any other key the card import does not recognize fails the import, as for cards.
- Points tables are never dropped by the card import. Changing them needs a migration
  (`backend/internal/store/points_schema.sql`).

### D5. Points admin UI and CSV round-trip — Accepted

We define the points format (working assumption, Q4). The points team edits the shared draft in
two ways:

- **In the admin UI**, directly.
- **By CSV:** download the draft as a CSV in our format, edit it in a spreadsheet, and upload it
  back.

There are two CSV files, each downloaded from and uploaded to the draft.

**Points CSV**

- Columns: `card_type, xws, name, faction, cost, loadout, slots`.
  - `name` is for readability and is ignored on upload.
  - `faction` is only used for per-faction upgrade costs; otherwise empty.
  - `loadout` and `slots` are only used for pilots.
  - `slots` is a semicolon-separated list, repeats allowed, e.g.
    `Talent;Torpedo;Torpedo;Modification`. Uploads accept slots in any order and sort them into
    a fixed slot order, borrowed from YASB (the current client already has this order as
    `SLOT_ORDER` in `client/src/constants.ts`). Downloads always use the sorted order.
- Rows whose values match the draft are ignored, so uploading a whole file with a few changes
  only changes those few. Rows missing from the file are left unchanged.

**Restricted list CSV**

- Columns match XWA's existing restricted list: `Faction, Kind, Ship/Type, Name, Restricted`.
  - `Faction`: one of the seven factions, or `Generic`.
  - `Kind`: `Pilot` or `Upgrade`.
  - `Ship/Type`: the pilot's ship, or the upgrade's type.
  - `Name`: the pilot or upgrade name, or for `Pilot` a ship ability name. Must match a card of
    that kind, which catches typos. Ship/type is not checked.
  - `Restricted`: the maximum number of copies allowed in a list.
- An upload replaces the whole restricted list, unlike the points CSV. The list is
  short and sparse, so "rows missing from the file are left unchanged" would leave no way to
  remove an entry by CSV. The preview shows added, removed, and changed entries.

**Rules for both**

- An upload whose columns do not exactly match the format is rejected.
- Invalid rows reject the whole upload, with a list of the bad rows. Nothing is partially
  applied.
- The uploader sees a preview of the changes (old → new) and confirms before they are applied.
- Uploads only ever touch the draft. Testing and published versions are not edited.

### D6. Roles and Discord login — Accepted

Login uses Discord OAuth. Roles are cumulative; each includes everything above it:

| Role        | Adds                                                                         |
| ----------- | ---------------------------------------------------------------------------- |
| anonymous   | build, share, and export lists against published versions                    |
| user        | save lists to their account                                                  |
| tester      | build and export lists against the version in testing                        |
| points team | edit the draft (UI or CSV), send it to testers, grant and revoke tester role |
| points lead | publish a version                                                            |
| admin       | grant and revoke any role                                                    |

- Points team members manage tester roles (working assumption, Q9).
- Any points team member can send a draft to testers. Only points team leads publish (Q8).
- How the first admin is set (config or a CLI command) is an implementation detail.

### D7. Lists — Accepted

- **Shared without login:** the whole list is encoded in the URL, as YASB does. No server storage,
  no spam risk, no cleanup.
  - The faction is in the path, the format is the `format` parameter, and the ships are the `list`
    parameter: a format version (`v1`), then the ships, separated by `_`. Each ship is its pilot's
    XWS ID followed by its upgrades' XWS IDs, separated by `.`
    ([listUrl.ts](../client/src/components/ListForm/listUrl.ts)). The platform is the pilot's ship.
    Ships without a pilot are not written.
  - The URL holds only XWS IDs, which are public and stable, not the client's slot IDs. Opening a
    link places each upgrade in the first free slot that takes it, after the slots other upgrades
    grant (`placeUpgrades` in `client/src/rules/upgradeRules.ts`), so links survive changes to how
    the client names slots.
  - The version lets a later format, e.g. a compressed one, be added without breaking `v1` links. A
    link in a format the client cannot read opens an empty list with a warning.
  - The URL names no points version: a link is priced with the points the viewer is served.
  - Every change to the list replaces the `list` parameter, without adding a history entry, so the
    address bar is always a shareable link and a reload keeps the list.
  - Any other navigation rebuilds the list from the URL, even within one faction: a faction link
    (including the current faction's), Back and Forward, and New list, which navigates to the page
    without a `list` parameter. So clicking the current faction or New list starts an empty list,
    and Back returns to the previous one ([useListUrl.ts](../client/src/components/ListForm/useListUrl.ts)).
  - A pilot the faction does not have, or an upgrade with no card or no slot to go in, is left out,
    and the player is told which XWS IDs were dropped. A dropped pilot takes its upgrades with it.
  - A heavy list (8 ships with 4 upgrades each, at the card data's mean XWS ID lengths) is about
    700 characters, well under the 2,000 that browsers and chat apps reliably accept.
- **Saved to an account:** stored in the database as XWS JSON plus the points version ID it was
  built against. When a newer version is published, the app can show how the list changed
  (e.g. "now 4 points over").
- **XWS export** is available to everyone, including testers building against the testing
  version, so lists can be loaded into Tabletop Simulator's X-Wing mod
  ([listXws.ts](../client/src/components/ListForm/listXws.ts)); the player can copy it or download
  it as a file.
  - Each upgrade is keyed by its own first slot, not the pilot slot it sits in, spelled as the XWS
    README and YASB do (`force-power`, `tactical-relay`, though the spec's `schema.json` allows no
    hyphen). Standard loadout pilots have no `upgrades`. Each pilot has `ship` as well as `id`, as
    YASB writes it, and `version` is `2.0.0`.
  - A pilot's `points` is its cost plus its upgrades' costs, and the list's `points` is their sum.
    This differs from the list total shown in the app, which counts pilot costs only.
- **Plain-text copy**, like YASB's simple copy, is also available to everyone
  ([listText.ts](../client/src/components/ListForm/listText.ts)): the faction and format, one line
  per ship (pilot and cost, then each upgrade and its cost in slot display order), then
  "Total: points/maximum". A standard loadout's upgrades are written without a cost, since the
  pilot's cost includes them.
- **Draft points confidentiality:** testing points are only served to logged-in testers. This is
  a login wall, not leak prevention (testers can export lists, and XWA accepts that). A shared
  link opened by someone who is not a tester shows the list priced with published points.
- XWS has no field for a points version. If one is needed in exported lists, that is a candidate
  contribution to xws-spec.
- **A list belongs to one faction.** The client replaces the list whenever the faction in the URL
  changes, including through the browser's Back and Forward buttons. The new list is the one the
  URL's `list` parameter holds, or an empty one: the faction selector's links drop the parameter,
  and Back returns to the previous faction's URL with its list.

### D8. Rules are declarative data, evaluated in both client and backend — Accepted

YASB expresses some rules as arbitrary functions. We will not. Every restriction is a typed
entry in the data:

- **Card restrictions** live in the card JSON (e.g. "requires faction", "max per squad",
  "requires slot equipped").
  - An upgrade's `restrictions` is a list of groups. Every group must be met; a group is met when
    **any one** of its conditions is. This matches the cards: 0-0-0's single group
    `{factions: [Scum], names: [Darth Vader]}` reads "Scum, or a squad including Darth Vader".
  - The import rejects any restriction key it does not recognize, so a new kind of restriction
    in the fork fails loudly instead of being ignored.
  - Enforced in the client today: factions, ships, sizes, actions (difficulty too, when given),
    keywords, ship abilities, names in the squad, equipped slot types, arcs, Force side,
    solitary, the `limited` copy count by name across pilots and upgrades, and room for
    upgrades that occupy more than one slot. Code: `client/src/rules/upgradeRules.ts`.
  - **XWA's replacements:** the client checks an upgrade against its points version's
    restrictions when the version has its own, else the card's (`getUpgradeRestrictions`,
    `client/src/rules/pointsRules.ts:41`). The Go evaluator will do the same.
  - Actions, arcs, and Force sides include what the ship's other equipped upgrades grant (their
    `grants`), but not what the upgrade being checked grants itself.
  - **Grants** are read from an upgrade's front side only
    (`backend/internal/carddata/carddata.go:342`). A granted action's linked action is not
    granted, as with ship actions (`backend/internal/carddata/carddata.go:350`). An unknown grant
    type fails the import.
  - A Force grant gives its Force sides and changes the `force` stat by its amount
    (`backend/internal/carddata/carddata.go:370`).
  - A maneuver grant's `speeds` and `bearings` are read as written; a missing list means all.
    Unknown keys fail the import.
  - A slot grant's slot name is matched case-insensitively against `Slots`
    (`backend/internal/carddata/slots.go`) and stored with its spelling, because the cards are
    inconsistent (the upstream Corsair Refit grants `cannon`). Any other name fails the import.
  - A ship's slots are its pilot's slots plus or minus what its equipped upgrades grant (e.g.
    Havoc adds a Sensor slot and removes a Crew slot). A removed slot is the last of its type, and
    a type cannot go below none (`client/src/rules/upgradeRules.ts:99`). An upgrade left without
    its slot is dropped from the list and its cost (`client/src/rules/upgradeRules.ts:132`), and
    from the saved choices, so the slot is empty if it returns (`client/src/rules/upgradeRules.ts:151`).
  - Every change to the squad rechecks every equipped upgrade against these restrictions, the
    `limited` count, and room for extra slots. One that no longer qualifies is removed from the
    list, as YASB does: e.g. removing Darth Vader from a Rebel list removes 0-0-0, and removing an
    upgrade removes the upgrades that needed what it granted, or sat in a slot it granted. When
    copies are over their limit, upgrades are removed from the end of the list until the rest fit,
    so the earliest copies are kept. Standard loadout upgrades and pilots are never removed, so an
    upgrade that clashes with one of those is removed even when it comes first
    (`client/src/rules/upgradeRules.ts:481`). Applied by
    `client/src/components/ListForm/useRemoveDisallowedUpgrades.ts`.
  - Not enforced yet: `standardized` and `non-limited`. Both are about the whole list rather than
    one ship, and belong with list validation.
- **Points-version rules** use data from the points version:
  - **List size:** the total cost of the list's pilots cannot exceed the version's
    `max_list_points`. Upgrade costs do not count toward it; they only count against each pilot's
    loadout (below).
  - **Format:** a list is built for one format, and every pilot and upgrade in it must list that
    format in its `formats`.
  - **Slots:** every upgrade needs a free slot of its type on the pilot. A pilot with one
    Modification slot can equip only one Modification, however cheap.
  - **Loadout:** the total point cost of a ship's upgrades cannot exceed its loadout value. Slots
    and loadout apply together: a pilot with one Talent slot, one Modification slot, and 17
    loadout who equips a 12-point Talent can only add a Modification costing 5 or less.
  - **Restricted list:** for each entry, the number of pilots and upgrades in the squad with that
    name cannot exceed `max_copies`.
    - An entry applies only to lists of its faction; a `Generic` entry applies to every faction.
    - Counting is by name only, across pilots and upgrades, like the `unique` rule: a `Pilot`
      entry for "Han Solo" also counts a "Han Solo" crew upgrade. Unlike `unique`, the limit
      can be more than 1. `Kind` and `Ship/Type` identify the card for validation and display;
      they do not narrow what is counted.
    - A standard loadout pilot counts under each of these names: its own, its ship ability's
      (`Pilot.ship_ability`, e.g. "Merciless"), and each upgrade in its loadout. A regular pilot
      with the same ship ability does not count (Q13 in `docs/xwa-questions.md`). Ship abilities
      count for the restricted list only, never for `limited`.
    - An entry of kind `Pilot` may name a pilot or a ship ability; the import fails when it names
      neither. The card import fails when a pilot's standard loadout names an upgrade no card has,
      and the client offers no pilot whose loadout upgrade it cannot find, rather than skip it.
    - The client does not offer a pilot or upgrade whose name the list already holds
      `max_copies` of in other slots, counting a standard loadout pilot's ship ability and upgrades
      (`fitsRestrictedList`, `client/src/rules/upgradeRules.ts:370`), the same way as for
      `limited`. Copies already over the limit, e.g. after the faction or points version changes,
      are not removed; they stay, marked "(not allowed)".

Evaluation:

- The client evaluates rules for instant feedback while building.
- The backend evaluates them again when a list is saved to an account.
- Two implementations (TypeScript and Go) can drift apart. To prevent that, rule test cases live
  as shared JSON fixtures that both test suites run.
- A new XWA rule type means adding it to the data format and to both evaluators. This is
  acceptable because rule changes are rare.
- Today only the client evaluates rules, since lists cannot be saved yet. The Go evaluator and
  the shared fixtures come with saving lists. The client's cases are in
  `client/src/rules/__tests__/upgradeRules.test.ts` and are the starting point for those fixtures.
- The client reads the newest published AMG points version (the only source with one so far). It
  shows pilot and upgrade costs and the list's pilot points against `max_list_points`, and takes
  pilot slots and choosable upgrades from the version (see D4). The list's format is the
  `format` query parameter (Standard when missing); only pilots, ships with a legal pilot, and
  upgrades legal in it are offered. Upgrades must also fit what is left of the ship's loadout, and
  each ship shows its loadout used. A pilot, ship, or upgrade that the format, points version, or loadout makes illegal stays, marked "(not allowed)"; an upgrade whose card restrictions stop being met is removed (above).
  List size is shown but not enforced. Standard loadout pilots show their fixed upgrades from the
  card data's `standardLoadout`.
- The import accepts only the slot names in `Slots` (`backend/internal/carddata/slots.go`), which
  are the card data's names. Any other name fails the import: in a pilot's or upgrade's slots, in
  a slot grant (matched ignoring case, since the data writes some in lower case), or in an XWA
  pilot's slots after `Payload` is mapped to `Device`. The client has the same names as `SLOT`
  (`client/src/constants.ts`) and its `Slot` type, narrows slot names from the API with `isSlot`
  (`client/src/utils/isSlot.ts`) where they come in, and leaves out any it does not know. The
  client shows upgrade slots in YASB's order.

Open within D8:

- **Solitary.** The client allows a solitary upgrade only if no other ship in the squad has an
  upgrade of the same type. This follows the previous YASB-based code; confirm against the
  current rules text.

### D9. Connect RPC is the API contract — Accepted

Protobuf files define every request and response. Code generated from them replaced the hand-written `shared/` types:

- Go: `connect-go` handlers and message types.
- TypeScript: `protoc-gen-es` generates message types and service definitions. The client calls
  the backend through `@connectrpc/connect-web`.

Setup:

- `.proto` files live in a top-level `proto/` directory.
- The Buf CLI runs code generation for both languages from one config, `buf.gen.yaml`. Its
  plugins run locally, not from buf.build: the Go plugins are tools in `backend/go.mod`, and
  `protoc-gen-es` is a dev dependency in `client/package.json`.
- The client keeps RTK Query for caching. Its endpoints call the generated Connect client from a
  `queryFn` instead of using `fetchBaseQuery`.

### D10. Local-only development; hosting deferred — Accepted

Everything runs locally with SQLite until there is something to share. Choices that keep cheap
hosting possible later:

- one Go binary that also serves the built client;
- SQLite through a pure-Go driver (e.g. `modernc.org/sqlite`), so builds need no C toolchain;
- configuration through environment variables only.

In development, the Vite dev server proxies `/api` to the Go backend, which serves the API under
that prefix.

## Not yet addressed

- Card changes over time: if XWA changes a card's text or removes a card, do older points
  versions need the older card definition?
- Translations (the client routes include a language segment, `/:lang/:faction`).
