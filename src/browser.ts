import { Browser, computeExecutablePath, install as installBrowser } from "@puppeteer/browsers";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** Chrome for Testing build the invoice fixture was checked against. */
export const CHROME_BUILD = "158.0.8127.88";

export type BrowserKind = "shell" | "chrome";

export interface InstallOptions {
  browser?: BrowserKind;
  cacheDir?: string;
  onProgress?: (downloadedBytes: number, totalBytes: number) => void;
}

export function defaultCacheDir(): string {
  return process.env.TRUE2PDF_CACHE ?? path.join(os.homedir(), ".cache", "puppeteer");
}

function browserName(kind: BrowserKind): Browser {
  return kind === "chrome" ? Browser.CHROME : Browser.CHROMEHEADLESSSHELL;
}

export function executableFor(kind: BrowserKind, cacheDir = defaultCacheDir()): string {
  return computeExecutablePath({
    browser: browserName(kind),
    buildId: CHROME_BUILD,
    cacheDir,
  });
}

export function resolveExecutable(kind: BrowserKind, cacheDir = defaultCacheDir()): string {
  const fromEnv = process.env.TRUE2PDF_EXECUTABLE;
  if (fromEnv) {
    if (!existsSync(fromEnv)) throw new Error(`TRUE2PDF_EXECUTABLE does not exist: ${fromEnv}`);
    return fromEnv;
  }
  const expected = executableFor(kind, cacheDir);
  if (existsSync(expected)) return expected;
  const which = kind === "chrome" ? "true2pdf install --chrome" : "true2pdf install";
  throw new Error(
    `Chrome ${CHROME_BUILD} (${kind}) is not in ${cacheDir}. Run: npx ${which}`,
  );
}

export async function install(options: InstallOptions = {}): Promise<string> {
  const kind = options.browser ?? "shell";
  const cacheDir = options.cacheDir ?? defaultCacheDir();
  const expected = executableFor(kind, cacheDir);
  if (existsSync(expected)) return expected;
  const installed = await installBrowser({
    browser: browserName(kind),
    buildId: CHROME_BUILD,
    cacheDir,
    downloadProgressCallback: options.onProgress ?? "default",
  });
  return installed.executablePath;
}

export function headlessMode(executablePath: string, kind: BrowserKind): true | "shell" {
  if (executablePath.includes("headless-shell") || kind === "shell") return "shell";
  return true;
}
