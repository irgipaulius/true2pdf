package invoice

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"
)

const fieldLimit = 200

// Register serves GET and POST /api/pdf.
func Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/pdf", servePDF)
	mux.HandleFunc("POST /api/pdf", servePDF)
}

func servePDF(w http.ResponseWriter, r *http.Request) {
	who := r.URL.Query().Get("who")
	item := r.URL.Query().Get("item")
	amount := r.URL.Query().Get("amount")
	if r.Method == http.MethodPost && who == "" && item == "" && amount == "" {
		var body struct {
			Who    string `json:"who"`
			Item   string `json:"item"`
			Amount string `json:"amount"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&body); err == nil {
			who, item, amount = body.Who, body.Item, body.Amount
		}
	}
	who, item, amount = clip(who), clip(item), clip(amount)

	ctx, cancel := context.WithTimeout(r.Context(), 45*time.Second)
	defer cancel()
	pdf, err := Print(ctx, HTML(who, item, amount))
	if err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Disposition", `inline; filename="invoice.pdf"`)
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(pdf)
}

func clip(value string) string {
	value = strings.TrimSpace(value)
	if utf8.RuneCountInString(value) <= fieldLimit {
		return value
	}
	return string([]rune(value)[:fieldLimit])
}
