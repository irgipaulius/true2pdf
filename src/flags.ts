import type { ParseArgsOptionsConfig } from "node:util";
import type { PaperFormat } from "puppeteer-core";
import type { LaunchOptions, PdfMargin, PrintInput, PrintOptions } from "./print.js";

export const cliOptions = {
  output: { type: "string", short: "o" },
  html: { type: "string" },
  url: { type: "string" },
  ready: { type: "boolean", default: false },
  selector: { type: "string" },
  chrome: { type: "boolean", default: false },
  format: { type: "string" },
  landscape: { type: "boolean", default: false },
  scale: { type: "string" },
  "page-ranges": { type: "string" },
  header: { type: "string" },
  footer: { type: "string" },
  margin: { type: "string" },
  media: { type: "string" },
  "device-scale-factor": { type: "string" },
  timeout: { type: "string" },
  executable: { type: "string" },
  ws: { type: "string" },
  cache: { type: "string" },
  background: { type: "boolean", default: true },
  "css-page-size": { type: "boolean", default: true },
  "keep-unsafe-links": { type: "boolean", default: false },
  help: { type: "boolean", short: "h", default: false },
} satisfies ParseArgsOptionsConfig;

export type CliValues = {
  output?: string;
  html?: string;
  url?: string;
  ready?: boolean;
  selector?: string;
  chrome?: boolean;
  format?: string;
  landscape?: boolean;
  scale?: string;
  "page-ranges"?: string;
  header?: string;
  footer?: string;
  margin?: string;
  media?: string;
  "device-scale-factor"?: string;
  timeout?: string;
  executable?: string;
  ws?: string;
  cache?: string;
  background?: boolean;
  "css-page-size"?: boolean;
  "keep-unsafe-links"?: boolean;
  help?: boolean;
};

export const HELP = `true2pdf

  npx true2pdf install [--chrome]
  npx true2pdf print <url-or-file> -o out.pdf [flags]
  npx true2pdf print --html page.html -o out.pdf

A running React, Vue, or jQuery app is a URL. Start the dev server, then print it.
--ready waits until the page sets window.__TRUE2PDF_READY__ = true.
--html is a file path. A string of HTML is a JavaScript-only option.

  -o, --output <file>               where to write the PDF
      --url <url>                   page to print
      --html <file>                 HTML file to print
      --ready                       wait for window.__TRUE2PDF_READY__
      --selector <css>              wait until this element exists
      --chrome                      full Chrome for Testing, instead of the headless shell
      --format <paper>              A4, Letter, Legal, A3, … (default A4)
      --landscape                   rotate the paper
      --scale <number>              PDF scale, 1 is 100%
      --page-ranges <ranges>        pages to keep, such as 1-3
      --header <html>               header on every page; turns the header and footer on
      --footer <html>               footer on every page; give it room with --margin
      --margin <box>                12mm, or top,right,bottom,left
      --media <print|screen>        stylesheet to apply (default print)
      --device-scale-factor <n>     sharper canvas and images (default 1)
      --timeout <ms>                navigation and wait limit (default 30000)
      --executable <path>           Chrome binary you already have
      --ws <endpoint>               Chrome that is already running
      --cache <dir>                 where the Chrome download lives
      --no-background               skip background colors and images
      --no-css-page-size            --format wins over @page { size }
      --keep-unsafe-links           keep javascript:, file:, and data: links
`;

function numberFlag(flag: string, value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`${flag} must be a number`);
  return parsed;
}

function marginFlag(value: string): PdfMargin {
  const parts = value.split(",").map((part) => part.trim());
  if (parts.length === 1 && parts[0]) {
    return { top: parts[0], right: parts[0], bottom: parts[0], left: parts[0] };
  }
  if (parts.length === 4 && parts.every(Boolean)) {
    return { top: parts[0], right: parts[1], bottom: parts[2], left: parts[3] };
  }
  throw new Error("--margin must be 12mm, or top,right,bottom,left");
}

export function inputFrom(values: CliValues, positional?: string): PrintInput {
  const file = values.html ?? (positional && !/^https?:\/\//.test(positional) ? positional : undefined);
  const url = values.url ?? (!values.html && positional && /^https?:\/\//.test(positional) ? positional : undefined);
  const chosen = [url, file].filter(Boolean);
  if (chosen.length !== 1) throw new Error("print needs exactly one of a url, a file, or --html");
  return url ? { url } : { file: file! };
}

export function printOptionsFrom(values: CliValues): PrintOptions {
  if (values.ready && values.selector) throw new Error("pass --ready or --selector, not both");
  const options: PrintOptions = {
    browser: values.chrome ? "chrome" : "shell",
  };
  if (values.selector) options.waitFor = { selector: values.selector };
  else if (values.ready) options.waitFor = "ready";
  if (values.format) options.format = values.format as PaperFormat;
  if (values.landscape) options.landscape = true;
  if (values.scale != null) options.scale = numberFlag("--scale", values.scale);
  if (values["page-ranges"]) options.pageRanges = values["page-ranges"];
  if (values.header || values.footer) {
    options.displayHeaderFooter = true;
    if (values.header) options.headerTemplate = values.header;
    if (values.footer) options.footerTemplate = values.footer;
  }
  if (values.margin) options.margin = marginFlag(values.margin);
  if (values.media) {
    if (values.media !== "print" && values.media !== "screen") {
      throw new Error("--media must be print or screen");
    }
    options.media = values.media;
  }
  if (values["device-scale-factor"] != null) {
    options.deviceScaleFactor = numberFlag("--device-scale-factor", values["device-scale-factor"]);
  }
  if (values.timeout != null) options.timeout = numberFlag("--timeout", values.timeout);
  if (values.background === false) options.printBackground = false;
  if (values["css-page-size"] === false) options.preferCSSPageSize = false;
  if (values["keep-unsafe-links"]) options.stripUnsafeLinks = false;
  if (values.executable) options.executablePath = values.executable;
  return options;
}

export function launchOptionsFrom(values: CliValues): LaunchOptions {
  if (values.ws && values.executable) throw new Error("pass --ws or --executable, not both");
  return {
    browser: values.chrome ? "chrome" : "shell",
    executablePath: values.executable,
    wsEndpoint: values.ws,
    cacheDir: values.cache,
  };
}
