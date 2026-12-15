import assert from "node:assert/strict";
import { test } from "node:test";
import { inputFrom, launchOptionsFrom, printOptionsFrom } from "../dist/flags.js";

test("a url, a file, and --html each become one input", () => {
  assert.deepEqual(inputFrom({}, "http://127.0.0.1:3000/invoice"), {
    url: "http://127.0.0.1:3000/invoice",
  });
  assert.deepEqual(inputFrom({}, "./invoice.html"), { file: "./invoice.html" });
  assert.deepEqual(inputFrom({ html: "page.html" }, "http://127.0.0.1:3000/invoice"), {
    file: "page.html",
  });
  assert.throws(() => inputFrom({ url: "http://127.0.0.1/", html: "page.html" }), /exactly one/);
});

test("flags map onto print() options", () => {
  const options = printOptionsFrom({
    ready: true,
    chrome: true,
    format: "Letter",
    landscape: true,
    scale: "0.9",
    "page-ranges": "1-2",
    footer: '<span class="pageNumber"></span>',
    margin: "0,0,12mm,0",
    media: "screen",
    "device-scale-factor": "2",
    timeout: "5000",
    background: false,
    "css-page-size": false,
    "keep-unsafe-links": true,
    executable: "/usr/bin/chrome",
  });
  assert.equal(options.waitFor, "ready");
  assert.equal(options.browser, "chrome");
  assert.equal(options.format, "Letter");
  assert.equal(options.landscape, true);
  assert.equal(options.scale, 0.9);
  assert.equal(options.pageRanges, "1-2");
  assert.equal(options.displayHeaderFooter, true);
  assert.equal(options.footerTemplate, '<span class="pageNumber"></span>');
  assert.deepEqual(options.margin, { top: "0", right: "0", bottom: "12mm", left: "0" });
  assert.equal(options.media, "screen");
  assert.equal(options.deviceScaleFactor, 2);
  assert.equal(options.timeout, 5000);
  assert.equal(options.printBackground, false);
  assert.equal(options.preferCSSPageSize, false);
  assert.equal(options.stripUnsafeLinks, false);
  assert.equal(options.executablePath, "/usr/bin/chrome");
});

test("one margin value applies to every side", () => {
  assert.deepEqual(printOptionsFrom({ margin: "12mm" }).margin, {
    top: "12mm",
    right: "12mm",
    bottom: "12mm",
    left: "12mm",
  });
});

test("ready and selector cannot both be set", () => {
  assert.throws(() => printOptionsFrom({ ready: true, selector: ".sheet" }), /not both/);
});

test("--ws and --executable cannot both be set", () => {
  assert.deepEqual(launchOptionsFrom({ ws: "ws://127.0.0.1:9222", chrome: true }), {
    browser: "chrome",
    executablePath: undefined,
    wsEndpoint: "ws://127.0.0.1:9222",
    cacheDir: undefined,
  });
  assert.throws(() => launchOptionsFrom({ ws: "ws://127.0.0.1:9222", executable: "/chrome" }), /not both/);
});
