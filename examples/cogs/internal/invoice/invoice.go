package invoice

import (
	"bytes"
	"context"
	"fmt"
	"html"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
)

var printMu sync.Mutex

func HTML(who, item, amount string) string {
	client := html.EscapeString(blank(who))
	line := html.EscapeString(blank(item))
	due := html.EscapeString(blank(amount))
	return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Invoice</title>
    <style>
      @page { size: A4; margin: 0; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      html, body { margin: 0; }
      body { font-family: Georgia, "Iowan Old Style", serif; color: #1a1714; }
      .sheet {
        width: 210mm;
        height: 297mm;
        overflow: hidden;
        break-after: page;
        background: #f4f0e6;
        padding: 16mm;
        position: relative;
      }
      .sheet:last-child { break-after: auto; }
      h1 { font-weight: 500; font-size: 32px; letter-spacing: -0.04em; margin: 0 0 6mm; }
      h1 em { font-style: italic; background: #e2ff57; }
      p { margin: 0 0 3mm; }
      table { width: 100%; border-collapse: collapse; }
      th, td { text-align: left; padding: 2mm 0; border-bottom: 1px solid #ddd4c8; }
      td.num, th.num { text-align: right; }
      a { color: #8a3d16; }
      canvas { display: block; width: 100%; height: 28mm; margin-top: 8mm; background: #fffdf8; border: 1px solid #1a1714; }
      .foot {
        position: absolute;
        left: 16mm;
        right: 16mm;
        bottom: 10mm;
        font-family: "Avenir Next", sans-serif;
        font-size: 11px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }
    </style>
  </head>
  <body>
    <article class="sheet">
      <h1>Invoice for <em>` + client + `</em></h1>
      <p>This page was printed by Chrome. The viewer beside the form is reading the PDF file.</p>
      <table>
        <thead><tr><th>Description</th><th class="num">Amount</th></tr></thead>
        <tbody><tr><td>` + line + `</td><td class="num">` + due + `</td></tr></tbody>
      </table>
      <p>Pay at <a href="https://example.com/pay/INV-2041">the payment desk</a>.</p>
      <canvas id="spark" width="900" height="140"></canvas>
      <p class="foot">Printed PDF · page 1</p>
    </article>
    <article class="sheet">
      <h1>Same document, second sheet.</h1>
      <p>The amount on page one is ` + due + `. This sentence is here so a second page is real text, not a blank.</p>
      <p class="foot">Printed PDF · page 2</p>
    </article>
    <script>
      const amount = ` + jsonString(amount) + `;
      const canvas = document.querySelector("#spark");
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fffdf8";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const digits = (amount.match(/\d/g) || ["0"]).map((n) => Number(n));
      ctx.beginPath();
      digits.forEach((value, index) => {
        const x = 30 + index * ((canvas.width - 60) / Math.max(digits.length - 1, 1));
        const y = 120 - value * 9;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = "#1a1714";
      ctx.lineWidth = 4;
      ctx.stroke();
    </script>
  </body>
</html>`
}

func blank(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "—"
	}
	return value
}

func jsonString(value string) string {
	var buf bytes.Buffer
	buf.WriteByte('"')
	for _, r := range value {
		switch r {
		case '\\', '"':
			buf.WriteByte('\\')
			buf.WriteRune(r)
		case '\n':
			buf.WriteString(`\n`)
		case '\r':
			buf.WriteString(`\r`)
		default:
			buf.WriteRune(r)
		}
	}
	buf.WriteByte('"')
	return buf.String()
}

// Print runs true2pdf on the HTML. One Chrome at a time.
func Print(ctx context.Context, page string) ([]byte, error) {
	printMu.Lock()
	defer printMu.Unlock()

	dir, err := os.MkdirTemp("", "true2pdf-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)

	htmlPath := filepath.Join(dir, "invoice.html")
	pdfPath := filepath.Join(dir, "invoice.pdf")
	if err := os.WriteFile(htmlPath, []byte(page), 0o600); err != nil {
		return nil, err
	}

	bin := strings.TrimSpace(os.Getenv("TRUE2PDF_BIN"))
	if bin == "" {
		bin = "true2pdf"
	}
	cmd := exec.CommandContext(ctx, bin, "print", "--html", htmlPath, "-o", pdfPath, "--margin", "0")
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		msg := strings.TrimSpace(stderr.String())
		if msg == "" {
			msg = err.Error()
		}
		if len(msg) > 300 {
			msg = msg[:300]
		}
		return nil, fmt.Errorf("%s", msg)
	}
	return os.ReadFile(pdfPath)
}
