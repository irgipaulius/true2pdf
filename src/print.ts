import puppeteer, { type Browser, type Page, type PaperFormat, type PDFOptions } from "puppeteer-core";
import { pathToFileURL } from "node:url";
import { headlessMode, resolveExecutable, type BrowserKind } from "./browser.js";

export interface PdfMargin {
  top?: string | number;
  right?: string | number;
  bottom?: string | number;
  left?: string | number;
}

export type WaitFor = "load" | "ready" | { selector: string; timeout?: number };

export interface PrintInput {
  url?: string;
  html?: string;
  file?: string;
}

export interface PrintOptions {
  waitFor?: WaitFor;
  format?: PaperFormat;
  landscape?: boolean;
  scale?: number;
  pageRanges?: string;
  headerTemplate?: string;
  footerTemplate?: string;
  displayHeaderFooter?: boolean;
  printBackground?: boolean;
  preferCSSPageSize?: boolean;
  margin?: PdfMargin;
  media?: "print" | "screen";
  browser?: BrowserKind;
  executablePath?: string;
  deviceScaleFactor?: number;
  stripUnsafeLinks?: boolean;
  timeout?: number;
  prepare?: (page: Page) => Promise<void>;
}

export interface LaunchOptions {
  browser?: BrowserKind;
  executablePath?: string;
  wsEndpoint?: string;
  cacheDir?: string;
  concurrency?: number;
}

export interface True2Pdf {
  print(input: PrintInput, options?: PrintOptions): Promise<Buffer>;
  close(): Promise<void>;
  readonly executablePath?: string;
}

const VIEWPORTS: Record<string, { width: number; height: number }> = {
  a4: { width: 794, height: 1123 },
  letter: { width: 816, height: 1056 },
  a3: { width: 1123, height: 1587 },
  legal: { width: 816, height: 1344 },
};

class Gate {
  private active = 0;
  private waiting: Array<() => void> = [];

  constructor(private readonly max: number) {}

  async use<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) {
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    }
    this.active += 1;
    try {
      return await fn();
    } finally {
      this.active -= 1;
      this.waiting.shift()?.();
    }
  }
}

function oneInput(input: PrintInput): "url" | "html" | "file" {
  const keys = (["url", "html", "file"] as const).filter((key) => input[key] != null && input[key] !== "");
  if (keys.length !== 1) {
    throw new Error("print() needs exactly one of url, html, or file");
  }
  return keys[0];
}

async function paint(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((img) => img.getAttribute("src"))
        .map((img) => img.decode().catch(() => undefined)),
    );
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)));
    });
  });
}

async function settle(page: Page, waitFor: WaitFor, timeout: number): Promise<void> {
  if (waitFor === "ready") {
    await page.waitForFunction(() => window.__TRUE2PDF_READY__ === true, { timeout });
  } else if (typeof waitFor === "object") {
    await page.waitForSelector(waitFor.selector, { timeout: waitFor.timeout ?? timeout });
  }
  await paint(page);
}

async function stripUnsafeLinks(page: Page): Promise<number> {
  return page.evaluate(() => {
    let removed = 0;
    for (const anchor of document.querySelectorAll("a[href]")) {
      const raw = anchor.getAttribute("href");
      if (!raw) continue;
      let url: URL;
      try {
        url = new URL(raw, document.baseURI);
      } catch {
        anchor.removeAttribute("href");
        removed += 1;
        continue;
      }
      const allowed = url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:";
      if (!allowed) {
        anchor.removeAttribute("href");
        removed += 1;
      }
    }
    return removed;
  });
}

async function render(page: Page, input: PrintInput, options: PrintOptions): Promise<Buffer> {
  const timeout = options.timeout ?? 30_000;
  const format = options.format ?? "A4";
  const key = format.toLowerCase();
  const size = VIEWPORTS[key] ?? VIEWPORTS.a4;
  const landscape = options.landscape ?? false;
  await page.setViewport({
    width: landscape ? size.height : size.width,
    height: landscape ? size.width : size.height,
    deviceScaleFactor: options.deviceScaleFactor ?? 1,
  });

  const which = oneInput(input);
  if (which === "url") {
    await page.goto(input.url!, { waitUntil: "load", timeout });
  } else if (which === "file") {
    await page.goto(pathToFileURL(input.file!).href, { waitUntil: "load", timeout });
  } else {
    await page.setContent(input.html!, { waitUntil: "load", timeout });
  }

  await settle(page, options.waitFor ?? "load", timeout);
  if ((options.media ?? "print") === "print") await page.emulateMediaType("print");
  if (options.prepare) {
    await options.prepare(page);
    await paint(page);
  }
  if (options.stripUnsafeLinks !== false) await stripUnsafeLinks(page);

  const pdf: PDFOptions = {
    format,
    landscape,
    scale: options.scale,
    pageRanges: options.pageRanges,
    printBackground: options.printBackground ?? true,
    preferCSSPageSize: options.preferCSSPageSize ?? true,
    displayHeaderFooter: options.displayHeaderFooter,
    headerTemplate: options.headerTemplate,
    footerTemplate: options.footerTemplate,
    margin: options.margin ?? { top: "0", right: "0", bottom: "0", left: "0" },
    timeout,
  };
  const bytes = await page.pdf(pdf);
  return Buffer.from(bytes);
}

export async function launch(options: LaunchOptions = {}): Promise<True2Pdf> {
  const kind = options.browser ?? "shell";
  let browser: Browser;
  let executablePath: string | undefined;
  let remote = false;

  if (options.wsEndpoint) {
    browser = await puppeteer.connect({ browserWSEndpoint: options.wsEndpoint });
    remote = true;
  } else {
    executablePath = options.executablePath ?? resolveExecutable(kind, options.cacheDir);
    browser = await puppeteer.launch({
      executablePath,
      headless: headlessMode(executablePath, kind),
    });
  }

  const gate = new Gate(Math.max(1, options.concurrency ?? 2));
  return {
    executablePath,
    async print(input, printOptions = {}) {
      oneInput(input);
      return gate.use(async () => {
        const page = await browser.newPage();
        try {
          return await render(page, input, { browser: kind, ...printOptions });
        } finally {
          await page.close().catch(() => undefined);
        }
      });
    },
    async close() {
      if (remote) await browser.disconnect();
      else await browser.close();
    },
  };
}

export async function print(input: PrintInput, options: PrintOptions = {}): Promise<Buffer> {
  oneInput(input);
  const browser = await launch({
    browser: options.browser,
    executablePath: options.executablePath,
  });
  try {
    return await browser.print(input, options);
  } finally {
    await browser.close();
  }
}
