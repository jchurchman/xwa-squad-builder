package spa_test

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/jchurchman/xwa-squad-builder/backend/internal/spa"
)

func TestHandler(t *testing.T) {
	dir := t.TempDir()
	write := func(name, body string) {
		path := filepath.Join(dir, name)
		if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	write("index.html", "INDEX")
	write("assets/app.js", "JS")

	tests := []struct {
		name       string
		path       string
		wantStatus int
		wantBody   string
	}{
		{"root", "/", http.StatusOK, "INDEX"},
		{"asset", "/assets/app.js", http.StatusOK, "JS"},
		{"client route", "/en/rebel-alliance", http.StatusOK, "INDEX"},
		{"missing asset", "/assets/missing.js", http.StatusNotFound, ""},
		{"directory", "/assets", http.StatusOK, "INDEX"},
		{"traversal", "/../../etc/passwd", http.StatusBadRequest, ""},
	}
	h := spa.Handler(dir)
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tt.path, nil))
			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tt.wantStatus)
			}
			if tt.wantBody != "" && rec.Body.String() != tt.wantBody {
				t.Fatalf("body = %q, want %q", rec.Body.String(), tt.wantBody)
			}
		})
	}
}
