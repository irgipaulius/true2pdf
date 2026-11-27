import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const exec = promisify(execFile);

export const ROOT = path.resolve(import.meta.dirname, "..");
export const OUT = path.join(ROOT, "out");
export const PREVIEW = "http://127.0.0.1:4173";

export const NEEDLES = [
  "Northbound",
  "Part-Dieu",
  "Mara Keller",
  "RIDGE-441",
  "open-meteo.com",
  "Fraunces",
  "Haversine",
  "Argentière",
];

export const pdfOptions = {
  format: "A4",
  printBackground: true,
  preferCSSPageSize: true,
  margin: { top: "0in", right: "0in", bottom: "0in", left: "0in" },
};

export async function settle(page) {
  await page.waitForFunction(() => window.__TRUE2PDF_READY__ === true, { timeout: 90_000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

export async function rasterize(page) {
  const notes = [];
  for (;;) {
    const handle = await page.$("[data-print-raster]");
    if (!handle) break;
    const label = await page.evaluate((el) => el.getAttribute("data-print-label") || el.getAttribute("data-print-raster"), handle);
    const box = await handle.boundingBox();
    if (!box || box.width < 2 || box.height < 2) {
      notes.push(`${label}: empty box, left live`);
      await page.evaluate((el) => el.removeAttribute("data-print-raster"), handle);
      continue;
    }
    try {
      const buffer = await handle.screenshot({ type: "png" });
      await handle.evaluate(
        (el, payload) => {
          const img = document.createElement("img");
          img.className = "print-raster";
          img.alt = payload.label;
          img.src = `data:image/png;base64,${payload.b64}`;
          img.style.width = `${payload.w}px`;
          img.style.height = `${payload.h}px`;
          img.style.display = "block";
          img.style.objectFit = "cover";
          img.style.borderRadius = getComputedStyle(el).borderRadius;
          el.replaceWith(img);
        },
        { b64: buffer.toString("base64"), w: box.width, h: box.height, label },
      );
      notes.push(`${label}: rasterized ${Math.round(box.width)}×${Math.round(box.height)}`);
    } catch (error) {
      notes.push(`${label}: screenshot failed (${error instanceof Error ? error.message : error})`);
      await page.evaluate((el) => el.removeAttribute("data-print-raster"), handle);
    }
  }
  return notes;
}

export async function diagnostics(page) {
  return page.evaluate(() => ({
    ready: window.__TRUE2PDF_READY__ === true,
    bits: document.body.dataset.ready || "",
    errors: window.__TRUE2PDF_ERRORS__ || [],
    title: document.title,
  }));
}

export async function inspectPdf(file) {
  const [info, text, fonts, bytes] = await Promise.all([
    exec("pdfinfo", [file]).then((r) => r.stdout).catch((error) => error.stderr || error.message),
    exec("pdftotext", ["-layout", file, "-"]).then((r) => r.stdout).catch(() => ""),
    exec("pdffonts", [file]).then((r) => r.stdout).catch(() => ""),
    readFile(file).then((buf) => buf),
  ]);
  const pages = Number(/Pages:\s+(\d+)/.exec(info)?.[1] ?? 0);
  const uris = [...bytes.toString("latin1").matchAll(/\/URI\s*\(([^)]*)\)/g)].map((match) => match[1]);
  const uniqueUris = [...new Set(uris)];
  return {
    pages,
    bytes: bytes.length,
    textChars: text.trim().length,
    needles: Object.fromEntries(NEEDLES.map((needle) => [needle, text.includes(needle)])),
    uris: uniqueUris,
    fonts: fonts
      .split("\n")
      .slice(2)
      .map((line) => line.trim().split(/\s+/)[0])
      .filter(Boolean)
      .slice(0, 12),
  };
}

export async function renderPreviews(file, id) {
  const dir = path.join(OUT, "pages", id);
  await mkdir(dir, { recursive: true });
  await exec("pdftoppm", ["-png", "-r", "42", file, path.join(dir, "page")]);
  return dir;
}

export async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(value, null, 2));
}
