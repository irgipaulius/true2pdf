import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { generate } from "../generate.mjs";

const exec = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("the website is one PDF", { timeout: 90_000 }, async () => {
  const file = await generate(path.join(root, "out", "true2pdf.pdf"));
  const [text, info, bytes] = await Promise.all([
    exec("pdftotext", ["-layout", file, "-"]).then((result) => result.stdout),
    exec("pdfinfo", [file]).then((result) => result.stdout),
    readFile(file),
  ]);
  const pages = Number(/Pages:\s+(\d+)/.exec(info)?.[1] ?? 0);
  const latin = bytes.toString("latin1");
  const uris = [...latin.matchAll(/\/URI\s*\(([^)]*)\)/g)].map((match) =>
    match[1].replace(/\\([()])/g, "$1"),
  );

  assert.equal(pages, 4);
  assert.match(text, /The page is the template/);
  assert.match(text, /npx true2pdf install/);
  assert.match(text, /waitFor: "ready"/);
  assert.match(text, /break-after: page/);
  assert.match(text, /Opening the file does not run it/);
  assert.match(text, /rm -rf/);
  assert.equal(text.includes("photographed"), false);
  assert.ok(uris.includes("https://github.com/irgipaulius/true2pdf"));
  assert.ok(uris.includes("https://www.npmjs.com/package/true2pdf"));
  assert.ok(uris.includes("https://example.com/pay/INV-2041"));
  assert.equal(uris.some((uri) => uri.startsWith("javascript:")), false);
  assert.equal(/\/S\s*\/JavaScript/.test(latin), false);
});
