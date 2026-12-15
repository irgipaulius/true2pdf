# true2pdf

Programmers hate cache invalidation, naming things, and fucking PDF templates.

I built this because the invoice was already a web page, and I was not about to draw it a second time. Every other templating library makes you learn its custom tags, write that template from scratch, and then it falls short anyway.

true2pdf is large, slow, and inefficient. It is accurate and easy, because headless Chrome prints the real DOM, the same V8 runtime and renderer that already run the page, so your React, Vue, or even jQuery is the template. Text stays selectable. Links stay links.

The invoice is [`fixtures/invoice.html`](https://github.com/irgipaulius/true2pdf/blob/main/fixtures/invoice.html). The file it produced is [`docs/invoice.pdf`](https://github.com/irgipaulius/true2pdf/blob/main/docs/invoice.pdf).

```ts
import { writeFile } from "node:fs/promises";
import { print } from "true2pdf";

const pdf = await print({
  url: "http://127.0.0.1:3000/invoice/2041",
  waitFor: "ready",
});
await writeFile("invoice.pdf", pdf);
```

Set `window.__TRUE2PDF_READY__ = true` when the page has actually painted. Node only: a route or a script calls `print()`, and the visitor’s browser just displays the file.

| Cover | Map | three.js knot |
|---|---|---|
| ![Northbound cover](https://github.com/irgipaulius/true2pdf/raw/main/docs/cover.png) | ![Lyon to Chamonix driving map](https://github.com/irgipaulius/true2pdf/raw/main/docs/map.png) | ![Copper three.js knot](https://github.com/irgipaulius/true2pdf/raw/main/docs/knot.png) |

Eight A4 pages from the real React dossier: about 8,000 selectable characters, five real URLs, a live map, and a WebGL knot. [`demo/`](demo/).

| | Template | Selectable text | What you get |
|---|---|---:|---|
| **true2pdf** | the page you have | ~8,000 | that page |
| Puppeteer / Playwright | the same page | the same | the same print |
| Paged.js | the same page, reflowed | yes | map torn, driving line gone |
| html2canvas | a second, simpler page | 0 | a JPEG |
| @react-pdf/renderer | a second document | ~5,000 | flat cover, stitched map, SVG knot |

Paged.js is the one to use for books with footnotes and running heads. A page break here is `break-before: page`.

## Install

Chrome is a separate download, about 205 MB, cached in `~/.cache/puppeteer`. It is required.

```bash
npm install true2pdf
npx true2pdf install
```

Node 20+. Full Chrome for Testing: `npx true2pdf install --chrome`, then `{ browser: "chrome" }`.

Hold one browser open when you print all day. Two jobs run at a time.

```ts
import { launch } from "true2pdf";

const browser = await launch();
try {
  await browser.print({ url: "http://127.0.0.1:3000/invoice/1" });
  await browser.print({ url: "http://127.0.0.1:3000/invoice/2" });
} finally {
  await browser.close();
}
```

`print` takes exactly one of `url`, `html`, or `file`.

| Option | Default | |
|---|---|---|
| `waitFor` | `"load"` | `"ready"`, or `{ selector, timeout }` |
| `format` | `"A4"` | `@page { size }` wins (`preferCSSPageSize`) |
| `printBackground` | `true` | |
| `media` | `"print"` | |
| `browser` | `"shell"` | `"chrome"` for full Chrome |
| `deviceScaleFactor` | `1` | |
| `stripUnsafeLinks` | `true` | keeps `http`, `https`, `mailto` |
| `timeout` | `30000` | |
| `wsEndpoint` / `executablePath` | | a Chrome you already run, or a binary you already have |

```bash
npx true2pdf print http://127.0.0.1:3000/invoice -o invoice.pdf --ready
```

Page script runs in the print browser, then it is gone. It is not a PDF action. `javascript:`, `file:`, and `data:` links are stripped. The sandbox stays on.

## Speed and memory

A plain invoice on this Mac, 15 Dec 2026. true2pdf needs headless Chrome, so it is slower and uses more RAM. jsPDF and react-pdf never open your page.

![Time: true2pdf cold 219 ms, warm 162 ms, react-pdf 2 ms, jsPDF 1 ms. Memory: true2pdf 431 MB, react-pdf 107 MB, jsPDF 57 MB.](https://github.com/irgipaulius/true2pdf/raw/main/docs/invoice-bench.png)

| | Time | Peak RAM |
|---|---:|---:|
| true2pdf, cold | 219 ms | 423 MB |
| true2pdf, warm Chrome | 162 ms | 431 MB |
| @react-pdf/renderer | 2 ms | 107 MB |
| jsPDF | 1 ms | 57 MB |

The eight-page dossier was about 1.3 s and 740 MB on a warm shell. `node scripts/invoice-bench.mjs run` repeats the invoice chart.

## License

MIT.
