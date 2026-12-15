import puppeteer, { type Browser, type Page, type PaperFormat, type PDFOptions } from "puppeteer-core";
import { pathToFileURL } from "node:url";
import { headlessMode, resolveExecutable, type BrowserKind } from "./browser.js";

/** Page margin passed through to Chrome. A number is inches. A string can be `12mm`. */
export interface PdfMargin {
  /** @default "0" */
  top?: string | number;
  /** @default "0" */
  right?: string | number;
  /** @default "0" */
  bottom?: string | number;
  /** @default "0" */
  left?: string | number;
}

/**
 * When the page is ready to print.
 * `"load"` after the load event. `"ready"` after `window.__TRUE2PDF_READY__ === true`.
 * An object waits until `selector` exists.
 */
export type WaitFor = "load" | "ready" | { selector: string; timeout?: number };

/** Exactly one of `url`, `html`, or `file`. */
export interface PrintInput {
  /** A page that is already being served. */
  url?: string;
  /** An HTML document as a string. The CLI has no equivalent: pass a file instead. */
  html?: string;
  /** Path to an HTML file. The CLI flag for this is `--html`. */
  file?: string;
}

export interface PrintOptions {
  /**
   * When to print.
   * `"load"` after the load event.
   * `"ready"` after `window.__TRUE2PDF_READY__ === true`. Use this for React, Vue, or anything that paints after the empty document loads.
   * `{ selector, timeout }` after that element exists.
   * @default "load"
   */
  waitFor?: WaitFor;
  /**
   * Paper size Chrome accepts, such as `"A4"`, `"Letter"`, `"Legal"`, `"A3"`.
   * Ignored when `preferCSSPageSize` is true and the page sets `@page { size }`.
   * @default "A4"
   */
  format?: PaperFormat;
  /** Rotate the paper. Swaps the viewport too. @default false */
  landscape?: boolean;
  /** Scales the printed page. `1` is 100%. Different from `deviceScaleFactor`. @default 1 */
  scale?: number;
  /** Pages to keep, such as `"1-3"` or `"1,4"`. @default all pages */
  pageRanges?: string;
  /**
   * HTML stamped at the top of every page. Chrome classes: `pageNumber`, `totalPages`, `date`, `title`, `url`.
   * Setting this or `footerTemplate` turns the header and footer on.
   * Give the footer room with `margin.bottom`, or Chrome clips it.
   */
  headerTemplate?: string;
  /** HTML stamped at the bottom of every page. Same Chrome classes as `headerTemplate`. */
  footerTemplate?: string;
  /** Print Chrome's header and footer. @default false */
  displayHeaderFooter?: boolean;
  /** Paint background colors and images. @default true */
  printBackground?: boolean;
  /** `@page { size }` wins over `format`. @default true */
  preferCSSPageSize?: boolean;
  /** Page margin. @default 0 on every side */
  margin?: PdfMargin;
  /** Which stylesheet to apply. @default "print" */
  media?: "print" | "screen";
  /** Headless shell, or full Chrome for Testing. @default "shell" */
  browser?: BrowserKind;
  /** A Chrome binary you already have. Skips the cached download. */
  executablePath?: string;
  /**
   * Viewport pixel density. Raise it when a canvas or a map needs to be sharp.
   * Text stays vectors either way. @default 1
   */
  deviceScaleFactor?: number;
  /** Drop `href`s that are not `http`, `https`, or `mailto`. @default true */
  stripUnsafeLinks?: boolean;
  /** Milliseconds for navigation and for `waitFor`. @default 30000 */
  timeout?: number;
  /**
   * Runs after layout and before the PDF is written. JavaScript only.
   * The CLI cannot pass a function.
   */
  prepare?: (page: Page) => Promise<void>;
}

export interface LaunchOptions {
  /** Headless shell, or full Chrome for Testing. @default "shell" */
  browser?: BrowserKind;
  /** A Chrome binary you already have. Skips the cached download. */
  executablePath?: string;
  /**
   * Connect to a Chrome that is already running. `close()` disconnects and does not shut that Chrome down.
   */
  wsEndpoint?: string;
  /** Where `true2pdf install` stores Chrome. @default ~/.cache/puppeteer, or TRUE2PDF_CACHE */
  cacheDir?: string;
  /** How many pages print at once on this browser. @default 2 */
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
