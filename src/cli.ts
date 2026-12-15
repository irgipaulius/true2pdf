#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { HELP, cliOptions, inputFrom, launchOptionsFrom, printOptionsFrom, type CliValues } from "./flags.js";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: cliOptions,
});
const flags = values as CliValues;
const command = positionals[0];

if (flags.help || !command) {
  console.log(HELP);
  process.exit(flags.help ? 0 : 1);
}

if (command === "install") {
  const { install } = await import("./browser.js");
  const executablePath = await install({
    browser: flags.chrome ? "chrome" : "shell",
    cacheDir: flags.cache,
    onProgress: (downloaded, total) => {
      if (!total) return;
      const pct = Math.floor((downloaded / total) * 100);
      if (pct % 10 === 0) process.stdout.write(`\r${pct}%`);
    },
  });
  process.stdout.write("\n");
  console.log(executablePath);
} else if (command === "print") {
  try {
    const input = inputFrom(flags, positionals[1]);
    const printOptions = printOptionsFrom(flags);
    const launchOptions = launchOptionsFrom(flags);
    if (!flags.output) throw new Error("print needs -o out.pdf");
    const { launch } = await import("./print.js");
    const browser = await launch(launchOptions);
    try {
      const pdf = await browser.print(input, printOptions);
      await writeFile(flags.output, pdf);
    } finally {
      await browser.close();
    }
    console.log(flags.output);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
} else {
  console.error(`Unknown command: ${command}`);
  process.exit(1);
}
