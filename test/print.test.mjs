import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { launch, print } from "../dist/index.js";

const exec = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function inspect(bytes) {
  const dir = await mkdtemp(path.join(tmpdir(), "true2pdf-"));
  const file = path.join(dir, "out.pdf");
  await writeFile(file, bytes);
  const [text, info] = await Promise.all([
    exec("pdftotext", ["-layout", file, "-"]).then((result) => result.stdout),
    exec("pdfinfo", [file]).then((result) => result.stdout),
  ]);
  const latin = (await readFile(file)).toString("latin1");
  const uris = [...latin.matchAll(/\/URI\s*\(([^)]*)\)/g)].map((match) => match[1].replace(/\\([()])/g, "$1"));
  return {
    text,
    pages: Number(/Pages:\s+(\d+)/.exec(info)?.[1] ?? 0),
    uris,
    hasJavaScriptAction: /\/S\s*\/JavaScript/.test(latin) || /\/JS\s*\(/.test(latin),
    hasLaunch: /\/S\s*\/Launch/.test(latin),
    hasOpenAction: /\/OpenAction/.test(latin),
  };
}

test("invoice keeps text and the https link, and drops javascript:", { timeout: 60_000 }, async () => {
  const pdf = await print(
    { file: path.join(root, "fixtures/invoice.html") },
    { waitFor: "ready" },
  );
  const result = await inspect(pdf);
  assert.equal(result.pages, 1);
  assert.match(result.text, /INV-2041/);
  assert.match(result.text, /Amount due/);
  assert.match(result.text, /Northwind Atelier/);
  assert.match(result.text, /javascript link/);
  assert.deepEqual(result.uris, ["https://example.com/pay/INV-2041"]);
  assert.equal(result.hasJavaScriptAction, false);
  assert.equal(result.hasLaunch, false);
  assert.equal(result.hasOpenAction, false);
});

test("a fetched-looking string stays text and only safe links survive", { timeout: 60_000 }, async () => {
  const pdf = await print({ file: path.join(root, "fixtures/hostile.html") }, { waitFor: "ready" });
  const result = await inspect(pdf);
  assert.match(result.text, /rm -rf/);
  assert.match(result.text, /app\.alert/);
  assert.equal(result.hasJavaScriptAction, false);
  assert.equal(result.hasLaunch, false);
  assert.equal(result.hasOpenAction, false);
  assert.ok(result.uris.includes("https://evil.example/phish"));
  assert.ok(result.uris.includes("mailto:desk@example.com"));
  assert.equal(result.uris.some((uri) => uri.startsWith("javascript:")), false);
  assert.equal(result.uris.some((uri) => uri.startsWith("file:")), false);
});

test("one browser prints twice", { timeout: 60_000 }, async () => {
  const browser = await launch();
  try {
    const first = await browser.print({ html: "<h1>First sheet</h1>" });
    const second = await browser.print({ html: "<h1>Second sheet</h1>" });
    const a = await inspect(first);
    const b = await inspect(second);
    assert.match(a.text, /First sheet/);
    assert.match(b.text, /Second sheet/);
  } finally {
    await browser.close();
  }
});

test("print() rejects a request with no source", async () => {
  await assert.rejects(() => print({}), /exactly one of url, html, or file/);
});
