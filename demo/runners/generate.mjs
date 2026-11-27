import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build, preview } from "vite";
import puppeteer from "puppeteer";
import { chromium } from "playwright";
import { OUT, PREVIEW, diagnostics, inspectPdf, pdfOptions, rasterize, renderPreviews, settle } from "./browser.mjs";

const root = path.resolve(import.meta.dirname, "..");

async function withPage(kind, run) {
  const browser =
    kind === "playwright" ? await chromium.launch({ headless: true }) : await puppeteer.launch({ headless: true });
  const page =
    kind === "playwright"
      ? await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 })
      : await browser.newPage();
  if (kind !== "playwright") await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 2 });
  const logs = [];
  page.on("pageerror", (error) => logs.push(String(error)));
  page.on("console", (msg) => {
    if (msg.type() === "error") logs.push(msg.text());
  });
  try {
    const notes = await run(page, logs);
    if (logs.length) notes.push(...logs.slice(0, 6).map((line) => `console: ${line}`));
    return notes;
  } finally {
    await page.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

async function printPdf(page, file, { harness, media }) {
  await page.goto(PREVIEW, { waitUntil: "load", timeout: 120_000 });
  await settle(page);
  const notes = harness ? await rasterize(page) : ["harness off: canvases and the map stay live for the print engine"];
  if (media === "puppeteer") await page.emulateMediaType("print");
  if (media === "playwright") await page.emulateMedia({ media: "print" });
  await page.pdf({ path: file, ...pdfOptions });
  return notes;
}

async function runPaged(page, file) {
  await page.goto(PREVIEW, { waitUntil: "load", timeout: 120_000 });
  await settle(page);
  const notes = await rasterize(page);
  const polyfill = path.join(root, "node_modules/pagedjs/dist/paged.polyfill.js");
  await page.evaluate(() => {
    window.PagedConfig = { auto: false };
  });
  await page.addScriptTag({ path: polyfill });
  const previewed = await Promise.race([
    page.evaluate(async () => {
      const ctor = window.Paged?.Previewer;
      if (!ctor) {
        return {
          ok: false,
          globals: Object.keys(window).filter((key) => /page/i.test(key)).slice(0, 20),
        };
      }
      const flow = await new ctor().preview();
      return { ok: true, pages: flow?.total ?? flow?.pages?.length ?? null };
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error("paged.js preview exceeded 45s")), 45_000)),
  ]).catch((error) => ({ ok: false, globals: [], message: error instanceof Error ? error.message : String(error) }));
  notes.push(
    previewed.ok
      ? `paged.js previewed ${previewed.pages ?? "?"} pages`
      : `paged.js did not preview (${previewed.message || previewed.globals?.join(", ") || "unknown"})`,
  );
  await page.emulateMediaType("print");
  await page.pdf({ path: file, ...pdfOptions });
  return notes;
}

async function runHtml2Canvas(file) {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });
  try {
  await page.goto(`${PREVIEW}/html2canvas.html`, { waitUntil: "load", timeout: 120_000 });
  await settle(page);
  const script = path.join(root, "node_modules/html2canvas/dist/html2canvas.js");
  await page.addScriptTag({ path: script });
  const shot = await page.evaluate(async () => {
    const target = document.querySelector("#dossier");
    const paint = async (ignore) => {
      const canvas = await window.html2canvas(target, {
        scale: 1,
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#efeae2",
        windowWidth: 794,
        ignoreElements: ignore,
      });
      return { dataUrl: canvas.toDataURL("image/jpeg", 0.72), width: canvas.width, height: canvas.height };
    };
    try {
      const full = await paint(() => false);
      return { ...full, attempt: "full" };
    } catch (error) {
      const skipped = await paint((el) => el.hasAttribute?.("data-print-raster") || el.tagName === "CANVAS" || el.tagName === "IMG");
      return { ...skipped, attempt: "skipped-foreign", error: String(error) };
    }
  });
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const pageWidth = 210;
  const pageHeight = 297;
  const imgHeight = (shot.height / shot.width) * pageWidth;
  const pages = Math.max(1, Math.ceil(imgHeight / pageHeight - 0.01));
  for (let index = 0; index < pages; index += 1) {
    if (index > 0) pdf.addPage();
    pdf.addImage(shot.dataUrl, "JPEG", 0, -index * pageHeight, pageWidth, imgHeight);
  }
  const buffer = Buffer.from(pdf.output("arraybuffer"));
  await writeFile(file, buffer);
  return [
    "template rewritten: no Tailwind, no oklab/oklch, no masks, no blend modes, no conic-gradient",
    "map tiles proxied same-origin; WebGL replaced by a 2D canvas; Recharts and KaTeX removed",
    `html2canvas attempt: ${shot.attempt}`,
    shot.error ? `first attempt failed: ${shot.error}` : "painted the safe DOM to a bitmap",
    `sliced ${pages} pages from a ${shot.width}×${shot.height} bitmap. Text is not selectable.`,
  ];
  } finally {
    await page.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

const engines = [
  {
    id: "puppeteer-raw",
    blurb: "Chrome print of the live DOM. No snapshots.",
    customComponents: "none — the React template is the template",
    run: () => withPage("puppeteer", (page) => printPdf(page, path.join(OUT, "puppeteer-raw.pdf"), { harness: false, media: "puppeteer" })),
  },
  {
    id: "puppeteer",
    blurb: "Chrome print after the harness snapshots map, sparkline, and WebGL.",
    customComponents: "none — the React template is the template",
    run: () => withPage("puppeteer", (page) => printPdf(page, path.join(OUT, "puppeteer.pdf"), { harness: true, media: "puppeteer" })),
  },
  {
    id: "playwright",
    blurb: "Same harness, Playwright’s Chromium.",
    customComponents: "none — the React template is the template",
    run: () => withPage("playwright", (page) => printPdf(page, path.join(OUT, "playwright.pdf"), { harness: true, media: "playwright" })),
  },
  {
    id: "pagedjs",
    blurb: "Same DOM, then Paged.js reflows it into CSS pages before Chrome prints.",
    customComponents: "none in the template. Paged.js is a pagination runtime, not a component kit.",
    run: () => withPage("puppeteer", (page) => runPaged(page, path.join(OUT, "pagedjs.pdf"))),
  },
  {
    id: "html2canvas",
    blurb: "A second template written to html2canvas’s CSS subset, then flattened to a bitmap.",
    customComponents: "none of theirs. A duplicate page, a tile proxy, and hand-drawn SVG/canvas instead of Recharts and three.js.",
    run: () => runHtml2Canvas(path.join(OUT, "html2canvas.pdf")),
  },
  {
    id: "react-pdf",
    blurb: "Second document in react-pdf primitives, with downloaded fonts, a stitched map, and an SVG stand-in for the knot.",
    customComponents: "Document, Page, View, Text, Link, Image, Svg, Path, Circle, plus a Node tile stitcher and a QR PNG.",
    run: async () => {
      const { execFile } = await import("node:child_process");
      const { promisify } = await import("node:util");
      await promisify(execFile)("npx", ["tsx", "runners/react-pdf.tsx"], { cwd: root });
      return [
        "did not print the React template",
        "shared: src/lib/dossier.ts and src/lib/slippy.ts",
        "extra: TTF fonts, jpeg tile stitch, qrcode PNG, hand-built chart and ticket",
      ];
    },
  },
];

await mkdir(OUT, { recursive: true });
console.log("building template…");
await build({ root, logLevel: "info" });
const server = await preview({ root, preview: { host: "127.0.0.1", port: 4173, strictPort: true } });
const report = [];

try {
  const only = new Set((process.env.ONLY ?? "").split(",").filter(Boolean));
  for (const engine of engines.filter((item) => only.size === 0 || only.has(item.id))) {
    const started = Date.now();
    console.log(`\n→ ${engine.id}`);
    const entry = {
      id: engine.id,
      blurb: engine.blurb,
      customComponents: engine.customComponents,
      ok: false,
      ms: 0,
      notes: [],
      error: null,
    };
    try {
      entry.notes = await engine.run();
      const file = path.join(OUT, `${engine.id}.pdf`);
      Object.assign(entry, { ok: true, ...(await inspectPdf(file)) });
      const previewDir = await renderPreviews(file, engine.id);
      entry.previews = (await readdir(previewDir)).filter((name) => name.endsWith(".png")).sort();
    } catch (error) {
      entry.error = error instanceof Error ? error.stack || error.message : String(error);
      console.error(entry.error);
    }
    entry.ms = Date.now() - started;
    report.push(entry);
    console.log(entry.ok ? `  ${entry.pages} pages, ${entry.textChars} text chars, ${entry.ms}ms` : "  failed");
  }
} finally {
  await server.close();
}

const reportPath = path.join(OUT, "report.json");
let prior = [];
try {
  prior = JSON.parse(await readFile(reportPath, "utf8"));
} catch {
  prior = [];
}
const merged = [...prior.filter((row) => !report.some((next) => next.id === row.id)), ...report];
await writeFile(reportPath, JSON.stringify(merged, null, 2));
const html = comparisonHtml(merged);
await writeFile(path.join(OUT, "compare.html"), html);
console.log(`\nreport: ${path.join(OUT, "report.json")}`);
console.log(`gallery: ${pathToFileURL(path.join(OUT, "compare.html")).href}`);

function comparisonHtml(rows) {
  const cards = rows
    .map((row) => {
      const needles = row.needles
        ? Object.entries(row.needles)
            .map(([name, hit]) => `<li class="${hit ? "hit" : "miss"}">${name}</li>`)
            .join("")
        : "";
      const pages = row.ok
        ? (row.previews || []).map((name) => `<img src="pages/${row.id}/${name}" alt="${row.id} ${name}" />`).join("")
        : `<pre>${escapeHtml(row.error || "no pdf")}</pre>`;
      return `<section>
        <h2>${row.id}</h2>
        <p>${escapeHtml(row.blurb)}</p>
        <p class="meta">${row.ok ? `${row.pages} pages · ${Math.round((row.bytes || 0) / 1024)} KB · ${row.textChars} text chars · ${row.uris?.length || 0} links · ${(row.ms / 1000).toFixed(1)}s` : "failed"}</p>
        <p class="meta">${escapeHtml(row.customComponents)}</p>
        <ul>${needles}</ul>
        <div class="pages">${pages}</div>
      </section>`;
    })
    .join("\n");
  return `<!doctype html><meta charset="utf-8"><title>true2pdf bake-off</title>
  <style>
    body { margin: 0; font: 14px/1.4 "Iowan Old Style", Georgia, serif; background: #efeae2; color: #14221c; }
    header, section { padding: 20px 24px; }
    h1 { font-weight: 500; letter-spacing: -0.04em; }
    h2 { margin-bottom: 0; }
    .meta { color: #5c675f; }
    ul { display: flex; flex-wrap: wrap; gap: 6px; padding: 0; list-style: none; }
    li { padding: 2px 8px; border-radius: 999px; background: #fff; }
    .hit { background: #e4f59a; }
    .miss { background: #f0c2b0; }
    .pages { display: flex; gap: 10px; overflow-x: auto; padding-bottom: 12px; }
    img { height: 420px; background: white; box-shadow: 0 8px 24px rgba(0,0,0,.12); }
    pre { white-space: pre-wrap; }
  </style>
  <header><h1>Same dossier, six writers.</h1><p>Green chips are strings that survived as real text. Red chips did not.</p></header>
  ${cards}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[char]));
}
