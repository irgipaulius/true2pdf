# true2pdf

Print a page you already render. Chrome’s print is the PDF engine. true2pdf is a warm headless Chrome, a short wait, and `page.pdf()`.

The template is your HTML. React, a static file, PHP, Rails, Spring: if it shows up in a browser, pass the URL. Text stays selectable. Links stay links. Page breaks are CSS.

true2pdf runs in Node. `print()` starts a headless Chrome beside your server or script and returns the PDF bytes. A page in the browser cannot import this package. A route handler, a script, or any other Node process can. The browser’s job is to display the file that comes back.

```ts
import { writeFile } from "node:fs/promises";
import { print } from "true2pdf";

const pdf = await print({
  url: "http://127.0.0.1:3000/invoice/2041",
  waitFor: "ready",
});
await writeFile("invoice.pdf", pdf);
```

On the page, set `window.__TRUE2PDF_READY__ = true` when the invoice is actually painted (fonts, data, images).

## Install

The npm package is the driver. Chrome is a separate executable, cached outside `node_modules`.

```bash
npm install true2pdf
npx true2pdf install
```

`true2pdf install` downloads one pinned [chrome-headless-shell](https://developer.chrome.com/blog/chrome-headless-shell) build (about 205 MB) into `~/.cache/puppeteer`. It does not run on `npm install`. A host that already has that build, including one installed by Puppeteer, reuses it.

Full Chrome for Testing, for a page that is already doing heavy painting:

```bash
npx true2pdf install --chrome
```

```ts
await print({ url }, { browser: "chrome" });
```

Node 20 or newer. The first release is `0.1.0`. `npm publish` runs the tests before it packs.

## Keep a browser open

Launch is the slow part. A process that prints all day should hold one shell.

```ts
import { launch } from "true2pdf";

const browser = await launch();
try {
  const first = await browser.print({ url: "http://127.0.0.1:3000/invoice/1" });
  const second = await browser.print({ url: "http://127.0.0.1:3000/invoice/2" });
} finally {
  await browser.close();
}
```

Two pages print at a time. The shell stays up until `close()`.

Pass `wsEndpoint` to drive a Chrome that is already running (a sidecar, Browserless, or a browser you launched yourself). true2pdf disconnects from it on `close()` and does not shut that process down.

Pass `executablePath` to use a binary you already have.

## Page breaks

```css
@page { size: A4; margin: 0; }

.sheet {
  width: 210mm;
  height: 297mm;
  overflow: hidden;
  break-after: page;
}

.sheet:last-child { break-after: auto; }
```

A single flowing document can also skip the fixed sheets. Chrome splits ordinary blocks across pages on its own. `break-before: page` is the whole page-break component:

```tsx
export function PageBreak() {
  return <div style={{ breakBefore: "page" }} />;
}
```

true2pdf does not paginate books. Footnotes, running heads, and widow control are a different product.

Chrome can also stamp a header and footer during print:

```ts
await print(
  { url },
  {
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate:
      '<div style="font-size:8px; width:100%; text-align:center;">page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
    margin: { top: "0", right: "0", bottom: "12mm", left: "0" },
  },
);
```

## What you can print

`print` takes exactly one of `url`, `html`, or `file`.

| Option | Default | |
|---|---|---|
| `waitFor` | `"load"` | `"ready"` waits until `window.__TRUE2PDF_READY__ === true`. `{ selector, timeout }` waits for a node. |
| `format` | `"A4"` | Any format Chrome’s `page.pdf` accepts. |
| `preferCSSPageSize` | `true` | `@page { size }` wins over `format`. |
| `printBackground` | `true` | Background colors and images are painted. |
| `media` | `"print"` | `"screen"` prints the screen stylesheet. |
| `browser` | `"shell"` | `"chrome"` uses full Chrome for Testing. |
| `deviceScaleFactor` | `1` | Raise it when a canvas needs to be sharp. Text is vectors either way. |
| `stripUnsafeLinks` | `true` | Drops `href`s that are not `http`, `https`, or `mailto`. |
| `timeout` | `30000` | Milliseconds for navigation and the ready flag. |
| `prepare` | | Async hook with the Puppeteer `Page`, after layout and before print. |

`file` is a path to an HTML file. The CLI treats a positional argument as a URL when it starts with `http`, and as a file otherwise.

```bash
npx true2pdf print http://127.0.0.1:3000/invoice -o invoice.pdf --ready
npx true2pdf print ./invoice.html -o invoice.pdf
```

## Security

Page JavaScript runs in the print browser, on the machine that is generating the PDF, and then it is gone. It is not copied into the file as a script. A string such as `exec("rm -rf /")` or a fake `/Launch` dictionary becomes a paragraph of text. Chrome writes the PDF objects itself. There is no open action, so opening the file in Preview or Chrome’s viewer does not run that text.

What does travel:

- Selectable text, vectors, images, and subsetted fonts.
- Link annotations for `http`, `https`, and `mailto`. A click can still open a phishing URL if you printed a page you do not trust.
- `javascript:`, `file:`, and `data:` links are removed before print, because Chrome will otherwise copy them into the PDF as link targets. Set `stripUnsafeLinks: false` to keep them.

Untrusted HTML is code running inside the browser sandbox, and any URL that page fetches is fetched from your server. The sandbox stays on. true2pdf does not pass `--no-sandbox`.

## The website is a PDF

[`examples/site`](examples/site) is a second project. It installs this package with `file:../..` and serves a four-page brochure. The PDF is that HTML, printed.

```bash
cd examples/site
npm install
npm test
```

The PDF is written to `examples/site/out/true2pdf.pdf`.

## What this is not

A custom component language. A bitmap of the page. A book typesetter. The bake-off that led here, including the heavy React dossier and the other PDF libraries, is in [`demo/`](demo/).

## Measured on one machine

27 Nov 2026, Apple silicon, median of 3 warm prints, A4 viewport at device scale 2.

| | Warm invoice | Resident memory | On disk |
|---|---:|---:|---:|
| Headless shell | about 80 ms | about 300 MB | 205 MB |
| Full Chrome | about 130 ms | about 700 MB | 377 MB |

The invoice pixels matched. The shell is the default. Full Chrome got a heavy WebGL page ready sooner and used less CPU. Device scale 1, the default, uses less memory than that table.

The pinned browser build is Chrome 158.0.8127.88. `TRUE2PDF_CACHE` moves the download. `TRUE2PDF_EXECUTABLE` skips it.

## License

MIT.
