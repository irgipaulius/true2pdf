export { CHROME_BUILD, install, resolveExecutable, defaultCacheDir } from "./browser.js";
export type { BrowserKind, InstallOptions } from "./browser.js";
export { launch, print } from "./print.js";
export type { LaunchOptions, PdfMargin, PrintInput, PrintOptions, True2Pdf, WaitFor } from "./print.js";

declare global {
  interface Window {
    __TRUE2PDF_READY__?: boolean;
  }
}
