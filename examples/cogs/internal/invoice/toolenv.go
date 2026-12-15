package invoice

import (
	"bufio"
	"os"
	"strings"
)

// LoadToolEnv copies TRUE2PDF_* settings from the app's env file into the
// process environment, so the true2pdf child process sees them. A variable
// that is already set wins. A missing file is not an error.
func LoadToolEnv(path string) error {
	f, err := os.Open(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, value, ok := strings.Cut(line, "=")
		key = strings.TrimSpace(key)
		if !ok || !strings.HasPrefix(key, "TRUE2PDF_") {
			continue
		}
		if _, set := os.LookupEnv(key); set {
			continue
		}
		if err := os.Setenv(key, strings.Trim(strings.TrimSpace(value), "\"'")); err != nil {
			return err
		}
	}
	return sc.Err()
}
