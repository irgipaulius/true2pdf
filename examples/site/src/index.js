import puppeteer from "@cloudflare/puppeteer";
import { invoiceHtml } from "../../client/invoice.mjs";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/pdf" && (request.method === "GET" || request.method === "POST")) {
      return printInvoice(request, url, env);
    }
    return env.ASSETS.fetch(request);
  },
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openBrowser(env) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const sessions = await puppeteer.sessions(env.BROWSER);
    const free = sessions.find((session) => !session.connectionId);
    if (free) {
      try {
        return await puppeteer.connect(env.BROWSER, free.sessionId);
      } catch {
        // The idle session closed between the list and the connect.
      }
    }

    const limits = await puppeteer.limits(env.BROWSER);
    const busy = sessions.some((session) => session.connectionId);
    if (limits.allowedBrowserAcquisitions > 0 && !busy) {
      return puppeteer.launch(env.BROWSER, { keep_alive: 180000 });
    }

    const waitMs = busy
      ? 700
      : Math.max(500, Math.min(limits.timeUntilNextAllowedBrowserAcquisition || 800, 5000));
    await sleep(waitMs);
  }

  const error = new Error("Chrome is busy");
  error.retryAfter = 3;
  throw error;
}

async function printInvoice(request, url, env) {
  const fields = request.method === "GET"
    ? Object.fromEntries(url.searchParams)
    : await request.json().catch(() => ({}));
  let browser;
  try {
    browser = await openBrowser(env);
    const page = await browser.newPage();
    try {
      await page.setContent(invoiceHtml(fields), { waitUntil: "load" });
      const pdf = await page.pdf({
        format: "A4",
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
      });
      return new Response(pdf, {
        headers: {
          "content-type": "application/pdf",
          "content-disposition": 'inline; filename="invoice.pdf"',
          "cache-control": "no-store",
        },
      });
    } finally {
      await page.close().catch(() => undefined);
    }
  } catch (error) {
    const retryAfter = error.retryAfter || 3;
    const message = error instanceof Error ? error.message : String(error);
    return new Response(message, {
      status: 503,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "retry-after": String(retryAfter),
      },
    });
  } finally {
    if (browser) await browser.disconnect().catch(() => undefined);
  }
}
