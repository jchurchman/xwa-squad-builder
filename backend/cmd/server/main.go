// Command server runs the XWA Squad Builder API.
package main

import (
	"context"
	"flag"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	"github.com/jchurchman/xwa-squad-builder/backend/gen/xwa/cards/v1/cardsv1connect"
	"github.com/jchurchman/xwa-squad-builder/backend/gen/xwa/points/v1/pointsv1connect"
	"github.com/jchurchman/xwa-squad-builder/backend/internal/cardservice"
	"github.com/jchurchman/xwa-squad-builder/backend/internal/pointsservice"
	"github.com/jchurchman/xwa-squad-builder/backend/internal/spa"
	"github.com/jchurchman/xwa-squad-builder/backend/internal/store"
)

const (
	apiPrefix         = "/api"
	defaultClientDir  = "../client/dist"
	defaultPort       = "3001"
	readHeaderTimeout = 10 * time.Second
)

func main() {
	dbPath := flag.String("db", "xwa.db", "SQLite database file")
	flag.Parse()

	port := os.Getenv("PORT")
	if port == "" {
		port = defaultPort
	}

	st, err := store.Open(*dbPath)
	if err != nil {
		log.Fatal(err)
	}
	defer st.Close()

	hasCards, err := st.HasCards(context.Background())
	if err != nil {
		log.Fatal(err)
	}
	if !hasCards {
		log.Fatalf("no card data in %s: run `make import` first", *dbPath)
	}

	rpcServer := connect.NewServer()
	cardsv1connect.RegisterCardServiceHandler(rpcServer, cardservice.New(st))
	pointsv1connect.RegisterPointsServiceHandler(rpcServer, pointsservice.New(st))

	rpcMux := http.NewServeMux()
	connecthttp.Mount(rpcMux, rpcServer)

	mux := http.NewServeMux()
	mux.Handle(apiPrefix+"/", http.StripPrefix(apiPrefix, rpcMux))

	mountClient(mux)

	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           mux,
		ReadHeaderTimeout: readHeaderTimeout,
	}
	log.Printf("listening on %s", srv.Addr)
	log.Fatal(srv.ListenAndServe())
}

// mountClient serves the built client at /. CLIENT_DIR must hold a build when set; the default
// location may be missing (as in `make dev`), which leaves the server API-only.
func mountClient(mux *http.ServeMux) {
	dir := os.Getenv("CLIENT_DIR")
	explicit := dir != ""
	if !explicit {
		dir = defaultClientDir
	}
	if _, err := os.Stat(filepath.Join(dir, "index.html")); err != nil {
		if explicit {
			log.Fatalf("CLIENT_DIR %s has no index.html", dir)
		}
		log.Printf("no built client in %s: serving the API only (run `make build`)", dir)
		return
	}
	mux.Handle("/", spa.Handler(dir))
}
