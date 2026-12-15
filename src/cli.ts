#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: {
    output: { type: "string", short: "o" },
    html: { type: "string" },
    chrome: { type: "boolean", default: false },
    ready: { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});

const command = positionals[0];

if (values.help || !command) {
  console.log(`true2pdf

  npx true2pdf install [--chrome]
  npx true2pdf print <url-or-file> -o out.pdf [--ready] [--chrome]
  npx true2pdf print --html page.html -o out.pdf
`);
  process.exit(values.help ? 0 : 1);
}

if (command === "install") {
  const { install } = await import("./browser.js");
  const executablePath = await install({
    browser: values.chrome ? "chrome" : "shell",
    onProgress: (downloaded, total) => {
      if (!total) return;
      const pct = Math.floor((downloaded / total) * 100);
      if (pct % 10 === 0) process.stdout.write(`\r${pct}%`);
    },
  });
  process.stdout.write("\n");
  console.log(executablePath);
} else if (command === "print") {
  const target = values.html ?? positionals[1];
  if (!target) {
    console.error("print needs a url, a file, or --html");
    process.exit(1);
  }
  if (!values.output) {
    console.error("print needs -o out.pdf");
    process.exit(1);
  }
  const input = values.html || !/^https?:\/\//.test(target) ? { file: target } : { url: target };
  const { print } = await import("./print.js");
  const pdf = await print(input, {
    browser: values.chrome ? "chrome" : "shell",
    waitFor: values.ready ? "ready" : "load",
  });
  await writeFile(values.output, pdf);
  console.log(values.output);
} else {
  console.error(`Unknown command: ${command}`);
  process.exit(1);
}
