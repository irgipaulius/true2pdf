import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "true2pdf";

const root = path.dirname(fileURLToPath(import.meta.url));

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
};

function start() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const pathname = decodeURIComponent(url.pathname);
      const file = path.resolve(root, pathname === "/" ? "index.html" : `.${pathname}`);
      const relative = path.relative(root, file);
      if (relative.startsWith("..") || path.isAbsolute(relative)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const body = await readFile(file);
      const type = types[path.extname(file)] ?? "application/octet-stream";
      res.writeHead(200, { "content-type": type, "cache-control": "no-store" });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        url: `http://127.0.0.1:${address.port}/`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

export async function generate(outFile = path.join(root, "out", "true2pdf.pdf")) {
  const server = await start();
  const browser = await launch();
  try {
    const pdf = await browser.print(
      { url: server.url },
      {
        waitFor: "ready",
        deviceScaleFactor: 2,
        prepare: async (page) => {
          const cover = await page.$("#poster");
          if (!cover) throw new Error("the cover poster is missing");
          const shot = await cover.screenshot({ type: "png" });
          await page.$eval(
            "#selfie",
            (img, b64) => {
              img.src = `data:image/png;base64,${b64}`;
            },
            Buffer.from(shot).toString("base64"),
          );
        },
      },
    );
    await mkdir(path.dirname(outFile), { recursive: true });
    await writeFile(outFile, pdf);
    return outFile;
  } finally {
    await browser.close();
    await server.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = await generate();
  console.log(file);
}
