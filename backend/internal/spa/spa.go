// Package spa serves a built single-page client from a directory.
package spa

import (
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
)

// Handler serves files from dir. A path that is not a file and has no extension is a client
// route, so it gets index.html. A missing file with a dot in its name is a 404 unless the
// request asks for HTML (a browser loading a route such as /en/pilot/dr.evazan). Only GET and
// HEAD are served.
func Handler(dir string) http.Handler {
	files := http.Dir(dir)
	index := filepath.Join(dir, "index.html")
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		name := path.Clean("/" + r.URL.Path)
		if info, err := os.Stat(filepath.Join(dir, filepath.FromSlash(name))); err == nil && info.Mode().IsRegular() {
			http.FileServer(files).ServeHTTP(w, r)
			return
		}
		if strings.Contains(path.Base(name), ".") && !strings.Contains(r.Header.Get("Accept"), "text/html") {
			http.NotFound(w, r)
			return
		}
		http.ServeFile(w, r, index)
	})
}
