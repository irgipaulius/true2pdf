import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile, copyFile, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { PNG } from "pngjs";
import puppeteer from "puppeteer";
import { chromium } from "playwright";
import { preview } from "vite";
import { OUT, PREVIEW, inspectPdf, pdfOptions, settle } from "./browser.mjs";

const exec = promisify(execFile);
const root = path.resolve(import.meta.dirname, "..");
const benchDir = path.join(OUT, "bench");
const repeats = Number(process.env.REPEATS ?? 3);
const playwrightRoot = path.join(process.env.HOME, "Library/Caches/ms-playwright");
const shellPath =
  process.env.PLAYWRIGHT_SHELL ??
  path.join(playwrightRoot, "chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell");
const chromePath =
  process.env.PLAYWRIGHT_CHROME ??
  path.join(
    playwrightRoot,
    "chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
  );

const cases = [
  {
    id: "invoice",
    url: `${PREVIEW}/invoice.html`,
    needles: ["INV-2041", "Northwind Atelier", "Amount due", "Mara Keller"],
  },
  {
    id: "review",
    url: `${PREVIEW}/review.html`,
    needles: ["Mara Keller", "Exceeds", "Calibration", "Part-Dieu"],
  },
  {
    id: "dossier",
    url: PREVIEW,
    needles: ["Part-Dieu", "Mara Keller", "RIDGE-441", "Argentière"],
  },
];

function bundleDir(executable) {
  const appAt = executable.indexOf(".app/");
  if (appAt !== -1) return path.dirname(executable.slice(0, appAt + 4));
  return path.dirname(executable);
}

async function diskMb(dir) {
  try {
    const { stdout } = await exec("du", ["-sk", dir]);
    return Math.round(Number(stdout.split(/\s+/)[0]) / 1024);
  } catch {
    return null;
  }
}

function parseCpu(value) {
  const match = /(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/.exec(value.trim());
  if (!match) return 0;
  const [, days, hours, minutes, seconds] = match;
  return (
    Number(days || 0) * 86400 +
    Number(hours || 0) * 3600 +
    Number(minutes || 0) * 60 +
    Number(seconds || 0)
  );
}

async function processTable() {
  const { stdout } = await exec("ps", ["-ax", "-o", "pid=,ppid=,rss=,time="]);
  return stdout
    .trim()
    .split("\n")
    .map((line) => {
      const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)/.exec(line);
      if (!match) return null;
      return { pid: Number(match[1]), ppid: Number(match[2]), rss: Number(match[3]), cpu: parseCpu(match[4]) };
    })
    .filter(Boolean);
}

function treeOf(rows, rootPid) {
  const children = new Map();
  for (const row of rows) {
    const list = children.get(row.ppid) ?? [];
    list.push(row);
    children.set(row.ppid, list);
  }
  const found = [];
  const stack = rows.filter((row) => row.pid === rootPid);
  const seen = new Set();
  while (stack.length) {
    const row = stack.pop();
    if (!row || seen.has(row.pid)) continue;
    seen.add(row.pid);
    found.push(row);
    for (const child of children.get(row.pid) ?? []) stack.push(child);
  }
  return found;
}

async function watch(pid) {
  let peakRss = 0;
  let startCpu = 0;
  let stopped = false;
  const sample = async () => {
    const rows = treeOf(await processTable(), pid);
    const rss = rows.reduce((sum, row) => sum + row.rss, 0);
    const cpu = rows.reduce((sum, row) => sum + row.cpu, 0);
    if (rss > peakRss) peakRss = rss;
    return { rows, cpu };
  };
  try {
    startCpu = (await sample()).cpu;
  } catch {
    startCpu = 0;
  }
  const timer = setInterval(() => {
    sample().catch(() => {});
  }, 40);
  return {
    async stop() {
      if (stopped) return { peakRssMb: Math.round(peakRss / 1024), cpuSec: 0, processes: 0 };
      stopped = true;
      clearInterval(timer);
      const { rows, cpu } = await sample();
      return {
        peakRssMb: Math.round(peakRss / 1024),
        cpuSec: Math.round(Math.max(0, cpu - startCpu) * 10) / 10,
        processes: rows.length,
      };
    },
  };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

async function adaptPuppeteer(browser) {
  const version = await browser.version();
  return {
    pid: browser.process().pid,
    executable: browser.process().spawnfile,
    version,
    async open() {
      const page = await browser.newPage();
      await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 2 });
      return {
        goto: (url) => page.goto(url, { waitUntil: "load", timeout: 120_000 }),
        settle: () => settle(page),
        print: () => page.emulateMediaType("print"),
        pdf: (file) => page.pdf({ path: file, ...pdfOptions }),
        close: () => page.close(),
      };
    },
    close: () => browser.close(),
  };
}

async function adaptPlaywright(options) {
  const server = await chromium.launchServer(options);
  const browser = await chromium.connect(server.wsEndpoint());
  const proc = server.process();
  return {
    pid: proc.pid,
    executable: proc.spawnfile,
    version: browser.version(),
    async open() {
      const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
      return {
        goto: (url) => page.goto(url, { waitUntil: "load", timeout: 120_000 }),
        settle: () => settle(page),
        print: () => page.emulateMedia({ media: "print" }),
        pdf: (file) => page.pdf({ path: file, ...pdfOptions }),
        close: () => page.close(),
      };
    },
    close: async () => {
      await browser.close().catch(() => {});
      await server.close().catch(() => {});
    },
  };
}

const drivers = [
  {
    id: "puppeteer-chrome",
    launch: async () => adaptPuppeteer(await puppeteer.launch({ headless: true })),
  },
  {
    id: "puppeteer-shell",
    launch: async () => adaptPuppeteer(await puppeteer.launch({ headless: "shell" })),
  },
  {
    id: "playwright-chrome",
    launch: () => adaptPlaywright({ headless: true, executablePath: chromePath }),
  },
  {
    id: "playwright-shell",
    launch: () => adaptPlaywright({ headless: true, executablePath: shellPath }),
  },
];

const driverFilter = new Set((process.env.DRIVERS ?? "").split(",").filter(Boolean));

async function printOnce(session, job, file) {
  const page = await session.open();
  const started = performance.now();
  try {
    const afterGoto = performance.now();
    await page.goto(job.url);
    const loaded = performance.now();
    await page.settle();
    const ready = performance.now();
    await page.print();
    await page.pdf(file);
    const done = performance.now();
    return {
      gotoMs: Math.round(loaded - afterGoto),
      readyMs: Math.round(ready - loaded),
      pdfMs: Math.round(done - ready),
      totalMs: Math.round(done - started),
    };
  } finally {
    await page.close().catch(() => {});
  }
}

async function runCold(driver, job) {
  const samples = [];
  for (let index = 0; index < repeats; index += 1) {
    const started = performance.now();
    const session = await driver.launch();
    const launchMs = Math.round(performance.now() - started);
    const eye = await watch(session.pid);
    const file = path.join(benchDir, `${driver.id}-${job.id}-cold-${index}.pdf`);
    try {
      const timing = await printOnce(session, job, file);
      const usage = await eye.stop();
      samples.push({ ...timing, ...usage, launchMs });
    } finally {
      await eye.stop().catch(() => {});
      await session.close().catch(() => {});
    }
  }
  return samples;
}

async function runWarm(driver, job) {
  const started = performance.now();
  const session = await driver.launch();
  const launchMs = Math.round(performance.now() - started);
  const samples = [];
  try {
    for (let index = 0; index < repeats; index += 1) {
      const eye = await watch(session.pid);
      const file = path.join(benchDir, `${driver.id}-${job.id}.pdf`);
      const timing = await printOnce(session, job, file);
      const usage = await eye.stop();
      samples.push({ ...timing, ...usage });
    }
    return { executable: session.executable, version: session.version, launchMs, samples };
  } finally {
    await session.close().catch(() => {});
  }
}

function summarize(samples, key) {
  return median(samples.map((sample) => sample[key]));
}

async function renderPages(file, id) {
  const dir = path.join(benchDir, "pages", id);
  await mkdir(dir, { recursive: true });
  await exec("pdftoppm", ["-png", "-r", "36", file, path.join(dir, "page")]);
  return dir;
}

async function decodePng(file) {
  return PNG.sync.read(await readFile(file));
}

async function pageDiff(referenceDir, otherDir) {
  const { readdir } = await import("node:fs/promises");
  const names = (await readdir(referenceDir)).filter((name) => name.endsWith(".png")).sort();
  const pages = [];
  for (const name of names) {
    const left = await decodePng(path.join(referenceDir, name));
    let right;
    try {
      right = await decodePng(path.join(otherDir, name));
    } catch {
      pages.push({ page: name, missing: true });
      continue;
    }
    if (left.width !== right.width || left.height !== right.height) {
      pages.push({ page: name, width: [left.width, right.width], height: [left.height, right.height] });
      continue;
    }
    let total = 0;
    const pixels = left.width * left.height;
    for (let i = 0; i < left.data.length; i += 4) {
      total += Math.abs(left.data[i] - right.data[i]);
      total += Math.abs(left.data[i + 1] - right.data[i + 1]);
      total += Math.abs(left.data[i + 2] - right.data[i + 2]);
    }
    pages.push({ page: name, meanAbs: Math.round((total / pixels / 3) * 10) / 10 });
  }
  return pages;
}

await mkdir(benchDir, { recursive: true });
await copyFile(path.join(root, "public/invoice.html"), path.join(root, "dist/invoice.html"));
await copyFile(path.join(root, "public/review.html"), path.join(root, "dist/review.html"));

console.log("preview on 4173");
const server = await preview({ root, preview: { host: "127.0.0.1", port: 4173, strictPort: true } });
const report = [];

try {
  for (const driver of drivers.filter((driver) => driverFilter.size === 0 || driverFilter.has(driver.id))) {
    console.log(`\n→ ${driver.id}`);
    let meta = null;
    const entry = { id: driver.id, cases: {} };
    try {
      for (const job of cases) {
        process.stdout.write(`  ${job.id} cold `);
        const cold = await runCold(driver, job);
        process.stdout.write(`warm `);
        const warm = await runWarm(driver, job);
        meta = { executable: warm.executable, version: warm.version, diskMb: await diskMb(bundleDir(warm.executable)) };
        const pdf = path.join(benchDir, `${driver.id}-${job.id}.pdf`);
        const kept = await inspectPdf(pdf);
        const { stdout: text } = await exec("pdftotext", ["-layout", pdf, "-"]);
        const needles = Object.fromEntries(job.needles.map((needle) => [needle, text.includes(needle)]));
        entry.cases[job.id] = {
          cold: {
            launchMs: summarize(cold, "launchMs"),
            totalMs: summarize(cold, "totalMs"),
            pdfMs: summarize(cold, "pdfMs"),
            peakRssMb: summarize(cold, "peakRssMb"),
            runs: cold,
          },
          warm: {
            launchMs: warm.launchMs,
            totalMs: summarize(warm.samples, "totalMs"),
            gotoMs: summarize(warm.samples, "gotoMs"),
            readyMs: summarize(warm.samples, "readyMs"),
            pdfMs: summarize(warm.samples, "pdfMs"),
            peakRssMb: summarize(warm.samples, "peakRssMb"),
            cpuSec: summarize(warm.samples, "cpuSec"),
            processes: summarize(warm.samples, "processes"),
            runs: warm.samples,
          },
          pdf: {
            pages: kept.pages,
            kb: Math.round(kept.bytes / 1024),
            textChars: kept.textChars,
            uris: kept.uris.length,
            needles,
          },
        };
        console.log(
          `${entry.cases[job.id].warm.totalMs}ms warm, ${entry.cases[job.id].warm.peakRssMb}MB, ${kept.pages}p ${entry.cases[job.id].pdf.kb}KB`,
        );
      }
      entry.ok = true;
      entry.browser = meta;
    } catch (error) {
      entry.ok = false;
      entry.error = error instanceof Error ? error.stack || error.message : String(error);
      console.error(`  failed\n${entry.error}`);
    }
    report.push(entry);
  }

  for (const job of cases) {
    const refPdf = path.join(benchDir, `puppeteer-chrome-${job.id}.pdf`);
    try {
      await readFile(refPdf);
    } catch {
      continue;
    }
    const refDir = await renderPages(refPdf, `puppeteer-chrome-${job.id}`);
    for (const entry of report) {
        if (!entry.ok || entry.id === "puppeteer-chrome" || !entry.cases[job.id]) continue;
        const otherDir = await renderPages(path.join(benchDir, `${entry.id}-${job.id}.pdf`), `${entry.id}-${job.id}`);
        const pages = await pageDiff(refDir, otherDir);
        const scored = pages.filter((page) => typeof page.meanAbs === "number");
        entry.cases[job.id].versusPuppeteerChrome = {
          pages: pages.length,
          maxMeanAbs: scored.length ? Math.max(...scored.map((page) => page.meanAbs)) : null,
          meanMeanAbs: scored.length
            ? Math.round((scored.reduce((sum, page) => sum + page.meanAbs, 0) / scored.length) * 10) / 10
            : null,
          oddPages: pages.filter((page) => page.missing || page.width || (page.meanAbs ?? 0) > 2),
        };
      }
    }
} finally {
  await server.close();
}

const reportPath = path.join(benchDir, "report.json");
let prior = [];
try {
  prior = JSON.parse(await readFile(reportPath, "utf8"));
} catch {
  prior = [];
}
const merged = [...prior.filter((row) => !report.some((next) => next.id === row.id)), ...report];
await writeFile(reportPath, JSON.stringify(merged, null, 2));
const leftovers = [];
const { readdir } = await import("node:fs/promises");
for (const name of await readdir(benchDir)) {
  if (/-cold-\d+\.pdf$/.test(name)) leftovers.push(path.join(benchDir, name));
}
await Promise.all(leftovers.map((file) => rm(file, { force: true })));
console.log(`\nreport: ${reportPath}`);
process.exit(0);
