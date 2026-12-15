import { execFile, spawn } from "node:child_process";
import { performance } from "node:perf_hooks";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const invoice = path.join(root, "fixtures/invoice.html");
const demoRequire = createRequire(path.join(root, "demo/package.json"));

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

async function processTable() {
  const { stdout } = await exec("ps", ["-ax", "-o", "pid=,ppid=,rss="]);
  return stdout
    .trim()
    .split("\n")
    .map((line) => {
      const match = /^\s*(\d+)\s+(\d+)\s+(\d+)/.exec(line);
      if (!match) return null;
      return { pid: Number(match[1]), ppid: Number(match[2]), rss: Number(match[3]) };
    })
    .filter(Boolean);
}

function treeOf(rows, rootPid) {
  const children = new Map();
  for (const row of rows) {
    const list = children.get(row.ppid) ?? [];
    list.push(row);
    children.set(row.ppid, list);
  }
  const found = [];
  const stack = rows.filter((row) => row.pid === rootPid);
  const seen = new Set();
  while (stack.length) {
    const row = stack.pop();
    if (!row || seen.has(row.pid)) continue;
    seen.add(row.pid);
    found.push(row);
    for (const child of children.get(row.pid) ?? []) stack.push(child);
  }
  return found;
}

function watch(pid) {
  let peakRss = 0;
  let stopped = false;
  const sample = async () => {
    const rows = treeOf(await processTable(), pid);
    const rss = rows.reduce((sum, row) => sum + row.rss, 0);
    if (rss > peakRss) peakRss = rss;
  };
  const timer = setInterval(() => {
    sample().catch(() => {});
  }, 20);
  sample().catch(() => {});
  return {
    async stop() {
      if (stopped) return 0;
      stopped = true;
      clearInterval(timer);
      await sample().catch(() => {});
      return Math.round(peakRss / 1024);
    },
  };
}

async function reactPdfOnce() {
  const React = demoRequire("react");
  const { Document, Page, Text, Link, StyleSheet, renderToBuffer } = await import(
    path.join(root, "demo/node_modules/@react-pdf/renderer/lib/react-pdf.js")
  );
  const styles = StyleSheet.create({
    page: { padding: 48, fontSize: 14, fontFamily: "Times-Roman", color: "#1c1915" },
    h1: { fontSize: 32, marginBottom: 16 },
    row: { marginTop: 6 },
    due: { marginTop: 16, fontSize: 18 },
  });
  const doc = React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: "A4", style: styles.page },
      React.createElement(Text, { style: styles.h1 }, "Northwind Atelier"),
      React.createElement(Text, null, "Invoice INV-2041 · 27 Nov 2026"),
      React.createElement(Text, { style: styles.row }, "Route survey, Lyon to Annecy    €640.00"),
      React.createElement(Text, { style: styles.row }, "Guide fee, Mara Keller    €1,440.00"),
      React.createElement(Text, { style: styles.due }, "Amount due €5,832.00"),
      React.createElement(
        Text,
        { style: styles.row },
        "Pay at ",
        React.createElement(Link, { src: "https://example.com/pay/INV-2041" }, "the payment desk"),
        ".",
      ),
    ),
  );
  const bytes = await renderToBuffer(doc);
  if (bytes.length < 500) throw new Error("react-pdf wrote a tiny file");
}

async function jsPdfOnce() {
  const { jsPDF } = demoRequire("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  pdf.setTextColor(28, 25, 21);
  pdf.setFont("times", "normal");
  pdf.setFontSize(32);
  pdf.text("Northwind Atelier", 18, 28);
  pdf.setFontSize(14);
  pdf.text("Invoice INV-2041 · 27 Nov 2026", 18, 42);
  pdf.text("Route survey, Lyon to Annecy", 18, 58);
  pdf.text("€640.00", 180, 58, { align: "right" });
  pdf.text("Guide fee, Mara Keller", 18, 68);
  pdf.text("€1,440.00", 180, 68, { align: "right" });
  pdf.setFontSize(18);
  pdf.text("Amount due €5,832.00", 18, 84);
  pdf.setFontSize(14);
  pdf.textWithLink("the payment desk", 18, 96, { url: "https://example.com/pay/INV-2041" });
  const bytes = Buffer.from(pdf.output("arraybuffer"));
  if (bytes.length < 500) throw new Error("jsPDF wrote a tiny file");
}

async function true2pdfWarm() {
  const { launch } = await import(path.join(root, "dist/index.js"));
  const browser = await launch();
  try {
    console.log("ready");
    for (let i = 0; i < 3; i += 1) {
      const started = performance.now();
      const bytes = await browser.print({ file: invoice });
      if (bytes.length < 500) throw new Error("true2pdf wrote a tiny file");
      console.log("sample", Math.round(performance.now() - started));
    }
  } finally {
    await browser.close();
  }
}

async function true2pdfCold() {
  const { print } = await import(path.join(root, "dist/index.js"));
  console.log("ready");
  for (let i = 0; i < 3; i += 1) {
    const started = performance.now();
    const bytes = await print({ file: invoice });
    if (bytes.length < 500) throw new Error("true2pdf wrote a tiny file");
    console.log("sample", Math.round(performance.now() - started));
  }
}

async function nodeLib(run) {
  console.log("ready");
  await run();
  for (let i = 0; i < 5; i += 1) {
    const started = performance.now();
    await run();
    console.log("sample", Math.round(performance.now() - started));
  }
}

const mode = process.argv[2];
if (mode === "react-pdf") {
  await nodeLib(reactPdfOnce);
} else if (mode === "jspdf") {
  await nodeLib(jsPdfOnce);
} else if (mode === "true2pdf-warm") {
  await true2pdfWarm();
} else if (mode === "true2pdf-cold") {
  await true2pdfCold();
} else if (mode === "run") {
  const jobs = [
    ["true2pdf cold, headless Chrome", "true2pdf-cold"],
    ["true2pdf warm, headless Chrome", "true2pdf-warm"],
    ["@react-pdf/renderer", "react-pdf"],
    ["jsPDF", "jspdf"],
  ];
  const results = [];
  for (const [label, worker] of jobs) {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), worker], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const watcher = watch(child.pid);
    let buffer = "";
    const samples = [];
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const match = /^sample (\d+)/.exec(line.trim());
        if (match) samples.push(Number(match[1]));
      }
    });
    const stderr = [];
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    const code = await new Promise((resolve) => child.on("close", resolve));
    const peakRssMb = await watcher.stop();
    if (code !== 0) {
      throw new Error(`${label} exited ${code}\n${Buffer.concat(stderr).toString()}`);
    }
    results.push({
      label,
      ms: Math.round(median(samples)),
      runs: samples,
      peakRssMb,
    });
    console.log(JSON.stringify(results.at(-1)));
  }
  console.log(JSON.stringify({ measured: new Date().toISOString(), machine: process.platform, results }));
} else {
  console.error("usage: node scripts/invoice-bench.mjs run");
  process.exit(1);
}
