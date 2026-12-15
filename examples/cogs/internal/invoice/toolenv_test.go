package invoice

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadToolEnvExportsTrue2pdfKeysOnly(t *testing.T) {
	path := filepath.Join(t.TempDir(), ".env")
	body := "# comment\nCOGS_LISTEN=127.0.0.1:1\nTRUE2PDF_EXECUTABLE=\"/opt/chrome\"\nTRUE2PDF_BIN=/already/set\n"
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("TRUE2PDF_BIN", "/from/env")
	t.Setenv("TRUE2PDF_EXECUTABLE", "")
	os.Unsetenv("TRUE2PDF_EXECUTABLE")
	t.Setenv("COGS_LISTEN", "")
	os.Unsetenv("COGS_LISTEN")

	if err := LoadToolEnv(path); err != nil {
		t.Fatal(err)
	}
	if got := os.Getenv("TRUE2PDF_EXECUTABLE"); got != "/opt/chrome" {
		t.Fatalf("TRUE2PDF_EXECUTABLE = %q", got)
	}
	if got := os.Getenv("TRUE2PDF_BIN"); got != "/from/env" {
		t.Fatalf("existing TRUE2PDF_BIN overwritten: %q", got)
	}
	if _, set := os.LookupEnv("COGS_LISTEN"); set {
		t.Fatal("non-TRUE2PDF key exported")
	}
}

func TestLoadToolEnvMissingFile(t *testing.T) {
	if err := LoadToolEnv(filepath.Join(t.TempDir(), "nope")); err != nil {
		t.Fatal(err)
	}
}
