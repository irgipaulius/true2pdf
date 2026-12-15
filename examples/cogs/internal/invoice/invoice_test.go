package invoice

import (
	"strings"
	"testing"
)

func TestHTMLEscapesFields(t *testing.T) {
	page := HTML(`ACME <Corp>`, `Cable & survey`, `€1`)
	if !strings.Contains(page, "ACME &lt;Corp&gt;") {
		t.Fatal("client name was not escaped")
	}
	if !strings.Contains(page, "Cable &amp; survey") {
		t.Fatal("line was not escaped")
	}
	if strings.Contains(page, "<Corp>") {
		t.Fatal("raw client markup leaked into the page")
	}
	if !strings.Contains(page, `const amount = "€1";`) {
		t.Fatal("amount script was not written")
	}
}
