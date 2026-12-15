import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";
import { launch } from "true2pdf";
import { invoiceHtml } from "./invoice.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = 4179;
const browser = await launch();

const server = createServer();
const vite = await createViteServer({
  root,
  appType: "custom",
  server: { middlewareMode: true, hmr: { server } },
  plugins: [react()],
});

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

server.on("request", async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const pathname = url.pathname;
    if ((req.method === "GET" || req.method === "POST") && pathname === "/api/pdf") {
      const fields = req.method === "GET"
        ? Object.fromEntries(url.searchParams)
        : JSON.parse((await readBody(req)) || "{}");
      const pdf = await browser.print(
        { html: invoiceHtml(fields) },
        { printBackground: true, preferCSSPageSize: true },
      );
      res.writeHead(200, {
        "content-type": "application/pdf",
        "content-disposition": "inline; filename=\"invoice.pdf\"",
        "content-length": String(pdf.length),
        "cache-control": "no-store",
      });
      res.end(pdf);
      return;
    }
    if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
      const template = await readFile(path.join(root, "index.html"), "utf8");
      const html = await vite.transformIndexHtml(req.url ?? "/", template);
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }
    vite.middlewares(req, res, () => {
      res.writeHead(404);
      res.end();
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    res.end(message);
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`http://127.0.0.1:${port}/`);
});
