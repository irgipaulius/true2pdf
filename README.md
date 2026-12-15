# true2pdf

Programmers hate cache invalidation, naming things, and fucking PDF templates.

Open Chrome. File → Print → Save as PDF. true2pdf does that for you, on the React, Vue, or jQuery page you already have.

I built this because the invoice was already a web page, and I was not about to draw it a second time. Every other templating library makes you learn its custom tags, write that template from scratch, and then it falls short anyway.

true2pdf is large, slow, and inefficient. It is accurate and easy, because headless Chrome prints the real DOM, the same V8 runtime and renderer that already run the page, so your React, Vue, or even jQuery is the template. Text stays selectable. Links stay links.

The invoice is [`fixtures/invoice.html`](https://github.com/irgipaulius/true2pdf/blob/main/fixtures/invoice.html). The file it produced is [`docs/invoice.pdf`](https://github.com/irgipaulius/true2pdf/blob/main/docs/invoice.pdf).

Node only. A route or a script prints. The visitor’s browser displays the file that comes back.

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

Node 20+. Chrome is a separate download, about 205 MB, cached in `~/.cache/puppeteer`. It does not come with `npm install`.

Run it once against a dev server, without adding the package:

```bash
npx true2pdf install
npx true2pdf print http://127.0.0.1:3000/invoice -o invoice.pdf --ready
```

`--ready` waits until the page sets `window.__TRUE2PDF_READY__ = true`. That is the flag for React, Vue, or anything that paints after the empty document loads. `npx true2pdf --help` lists every flag.

Or install it and keep the browser open in your own process:

```bash
npm install true2pdf
npx true2pdf install
```

Full Chrome for Testing, for a page that is already heavy: `npx true2pdf install --chrome`.

## JavaScript

`print()` launches Chrome, prints, and closes it. Pass exactly one of `url`, `html`, or `file`.

```ts
import { writeFile } from "node:fs/promises";
import { print } from "true2pdf";

const pdf = await print(
  { url: "http://127.0.0.1:3000/invoice/2041" },
  { waitFor: "ready" },
);
await writeFile("invoice.pdf", pdf);
```

`html` is a string of markup. `file` is a path. The descriptions below are the same text your editor shows on each option.

```ts
interface PrintOptions {
  /** "load" | "ready" | { selector, timeout }. Default "load". */
  waitFor?: "load" | "ready" | { selector: string; timeout?: number };
  /** "A4", "Letter", "Legal", "A3", … Default "A4". @page { size } wins unless preferCSSPageSize is false. */
  format?: string;
  /** Rotate the paper. Default false. */
  landscape?: boolean;
  /** PDF scale. 1 is 100%. Default 1. */
  scale?: number;
  /** Pages to keep, such as "1-3". Default: all. */
  pageRanges?: string;
  /** HTML for the top of every page. Turns the header and footer on. */
  headerTemplate?: string;
  /** HTML for the bottom of every page. Leave margin.bottom or Chrome clips it. */
  footerTemplate?: string;
  /** Default false. */
  displayHeaderFooter?: boolean;
  /** Paint backgrounds. Default true. */
  printBackground?: boolean;
  /** @page { size } wins over format. Default true. */
  preferCSSPageSize?: boolean;
  /** Default 0. A number is inches. */
  margin?: { top?: string | number; right?: string | number; bottom?: string | number; left?: string | number };
  /** "print" | "screen". Default "print". */
  media?: "print" | "screen";
  /** "shell" | "chrome". Default "shell". */
  browser?: "shell" | "chrome";
  /** A Chrome binary you already have. */
  executablePath?: string;
  /** Sharper canvas and images. Text stays vectors. Default 1. */
  deviceScaleFactor?: number;
  /** Drop hrefs that are not http, https, or mailto. Default true. */
  stripUnsafeLinks?: boolean;
  /** Milliseconds for navigation and waitFor. Default 30000. */
  timeout?: number;
  /** After layout, before the PDF. JavaScript only. The CLI cannot pass a function. */
  prepare?: (page: Page) => Promise<void>;
}
```

A process that prints all day should hold one browser. Two pages print at a time.

```ts
import { launch } from "true2pdf";

const browser = await launch({
  browser: "shell",
  executablePath: undefined, // a binary you already have
  wsEndpoint: undefined,     // a Chrome that is already running; close() does not shut it down
  cacheDir: undefined,       // default ~/.cache/puppeteer
  concurrency: 2,
});
try {
  await browser.print({ url: "http://127.0.0.1:3000/invoice/1" });
  await browser.print({ url: "http://127.0.0.1:3000/invoice/2" });
} finally {
  await browser.close();
}
```

## CLI

Same options, as flags. `prepare()` has no flag.

```bash
npx true2pdf install [--chrome] [--cache <dir>]
npx true2pdf print <url-or-file> -o invoice.pdf [flags]
npx true2pdf print --html ./invoice.html -o invoice.pdf --ready
```

```bash
npx true2pdf print http://127.0.0.1:3000/invoice -o invoice.pdf \
  --ready \
  --format A4 \
  --margin 0,0,12mm,0 \
  --footer '<div style="font-size:8px;width:100%;text-align:center;"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'
```

| Flag | `print()` option |
|---|---|
| `--ready` | `waitFor: "ready"` |
| `--selector <css>` | `waitFor: { selector }` |
| `--chrome` | `browser: "chrome"` |
| `--format <paper>` | `format` |
| `--landscape` | `landscape: true` |
| `--scale <number>` | `scale` |
| `--page-ranges <ranges>` | `pageRanges` |
| `--header <html>` / `--footer <html>` | `headerTemplate` / `footerTemplate` |
| `--margin <box>` | `margin`. `12mm`, or `top,right,bottom,left` |
| `--media print\|screen` | `media` |
| `--device-scale-factor <n>` | `deviceScaleFactor` |
| `--timeout <ms>` | `timeout` |
| `--no-background` | `printBackground: false` |
| `--no-css-page-size` | `preferCSSPageSize: false` |
| `--keep-unsafe-links` | `stripUnsafeLinks: false` |
| `--executable <path>` | `executablePath` |
| `--ws <endpoint>` | `launch({ wsEndpoint })` |
| `--cache <dir>` | `launch({ cacheDir })` |

`--html` is a file path. A string of HTML is `print({ html })` in JavaScript.

Page script runs in the print browser, then it is gone. It is not a PDF action. `javascript:`, `file:`, and `data:` links are stripped unless you pass `--keep-unsafe-links`. The sandbox stays on.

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
