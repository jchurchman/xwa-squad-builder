// Command importcards loads card definitions from the pinned xwing-data2 fork into the database,
// records the fork's AMG points as a published points version, and records the current release of
// XWA's pinned points repository as a published XWA points version.
//
// By default it downloads the commits named in cards.version and points.version. Set
// CARD_DATA_PATH or XWA_POINTS_PATH to a local checkout to import from it instead. A published
// version must come from known commits, so a local card import skips both points versions, and a
// local XWA points import only checks the points against the cards.
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/jchurchman/xwa-squad-builder/backend/internal/carddata"
	"github.com/jchurchman/xwa-squad-builder/backend/internal/store"
	"github.com/jchurchman/xwa-squad-builder/backend/internal/xwapoints"
)

const (
	cardDataPathEnv  = "CARD_DATA_PATH"
	xwaPointsPathEnv = "XWA_POINTS_PATH"
	downloadTimeout  = 2 * time.Minute
	shortCommitLen   = 7
)

// source is one pinned repository to import from.
type source struct {
	// pathEnv names the environment variable that points at a local checkout instead.
	pathEnv string
	pinPath string
	// dir is the top-level directory to download.
	dir string
}

func main() {
	dbPath := flag.String("db", "xwa.db", "SQLite database file")
	cardsPin := flag.String("pin", "cards.version", "file naming the card data commit to import")
	pointsPin := flag.String("points-pin", "points.version", "file naming the XWA points commit to import")
	flag.Parse()

	cards := source{pathEnv: cardDataPathEnv, pinPath: *cardsPin, dir: carddata.DataDir}
	points := source{pathEnv: xwaPointsPathEnv, pinPath: *pointsPin, dir: xwapoints.DataDir}
	if err := run(context.Background(), *dbPath, cards, points); err != nil {
		log.Fatal(err)
	}
}

func run(ctx context.Context, dbPath string, cardsSource, pointsSource source) error {
	tmp, err := os.MkdirTemp("", "importcards-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(tmp)

	cardsRoot, cardsPin, err := fetch(ctx, cardsSource, tmp)
	if err != nil {
		return err
	}
	cards, err := carddata.Load(os.DirFS(cardsRoot))
	if err != nil {
		return err
	}

	pointsRoot, pointsPin, err := fetch(ctx, pointsSource, tmp)
	if err != nil {
		return err
	}
	xwa, err := xwapoints.Load(os.DirFS(pointsRoot), cards.Upgrades)
	if err != nil {
		return err
	}
	logXWAMatches(xwa)

	st, err := store.Open(dbPath)
	if err != nil {
		return err
	}
	defer st.Close()

	if err := st.ReplaceCards(ctx, cards); err != nil {
		return err
	}
	log.Printf("imported %d ships, %d pilots, and %d upgrades into %s",
		len(cards.Ships), len(cards.Pilots), len(cards.Upgrades), dbPath)

	if cardsPin == nil {
		log.Printf("skipping AMG and XWA points: local card data has no pinned commit")
		return nil
	}
	if err := importAMGPoints(ctx, st, cards.AMGPoints, *cardsPin); err != nil {
		return err
	}
	if pointsPin == nil {
		log.Printf("skipping XWA points: local XWA points have no pinned commit")
		return nil
	}
	return importXWAPoints(ctx, st, xwa, *pointsPin)
}

// fetch returns the root of a source's local checkout, or downloads its pinned commit into tmp.
// The pin is nil for a local checkout.
func fetch(ctx context.Context, src source, tmp string) (string, *carddata.Pin, error) {
	if root := os.Getenv(src.pathEnv); root != "" {
		log.Printf("using local %s at %s", src.pathEnv, root)
		return root, nil, nil
	}

	pinText, err := os.ReadFile(src.pinPath)
	if err != nil {
		return "", nil, err
	}
	pin, err := carddata.ParsePin(string(pinText))
	if err != nil {
		return "", nil, err
	}

	dest, err := os.MkdirTemp(tmp, "download-")
	if err != nil {
		return "", nil, err
	}
	log.Printf("downloading %s@%s", pin.Repo, pin.Commit)
	client := &http.Client{Timeout: downloadTimeout}
	root, err := carddata.Download(ctx, client, pin, src.dir, dest)
	if err != nil {
		return "", nil, err
	}
	return root, &pin, nil
}

// logXWAMatches reports the upgrades XWA names differently from the card data, and those it does
// not price, so a reviewer can check the matches.
func logXWAMatches(xwa *xwapoints.Points) {
	for _, r := range xwa.Renamed {
		log.Printf("XWA upgrade %q is card %q", r.XWAID, r.CardXWS)
	}
	for _, xws := range xwa.Unpriced {
		log.Printf("XWA does not price upgrade %q; it is legal in no format", xws)
	}
	stats := xwa.RestrictionStats
	for _, xws := range stats.Skipped {
		log.Printf("XWA restricts upgrade %q by stats; recording the card's restrictions", xws)
	}
	log.Printf("XWA restrictions differ from the cards' for %d of %d upgrades; %d change the rules, %d are skipped",
		stats.Differing, len(xwa.Restrictions), stats.Changed, len(stats.Skipped))
}

func importAMGPoints(ctx context.Context, st *store.Store, points carddata.AMGPoints, pin carddata.Pin) error {
	label := amgPointsLabel(points.DataVersion, pin.Commit)
	created, err := st.ImportAMGPoints(ctx, label, points, time.Now())
	if err != nil {
		return err
	}
	if !created {
		log.Printf("AMG points version %q already exists", label)
		return nil
	}
	log.Printf("recorded AMG points version %q: %d pilot and %d upgrade costs",
		label, len(points.Pilots), len(points.Upgrades))
	return nil
}

func importXWAPoints(ctx context.Context, st *store.Store, points *xwapoints.Points, pin carddata.Pin) error {
	label := xwaPointsLabel(points.Release, pin.Commit)
	created, err := st.ImportXWAPoints(
		ctx, label, points.EffectiveDate, points.Pilots, points.Upgrades, points.Restricted, points.Restrictions, time.Now(),
	)
	if err != nil {
		return err
	}
	if !created {
		log.Printf("XWA points version %q already exists", label)
		return nil
	}
	log.Printf("recorded XWA points version %q: %d pilot and %d upgrade costs, %d restricted entries",
		label, len(points.Pilots), len(points.Upgrades), len(points.Restricted))
	return nil
}

// amgPointsLabel names an AMG points version after the card data it came from.
func amgPointsLabel(dataVersion, commit string) string {
	return fmt.Sprintf("xwing-data2 %s @%s", dataVersion, shortCommit(commit))
}

// xwaPointsLabel names an XWA points version after its release and the commit it came from, so a
// fix XWA makes to a release in place is recorded as a new version.
func xwaPointsLabel(release, commit string) string {
	return fmt.Sprintf("%s @%s", release, shortCommit(commit))
}

func shortCommit(commit string) string {
	if len(commit) > shortCommitLen {
		return commit[:shortCommitLen]
	}
	return commit
}
