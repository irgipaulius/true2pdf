export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405 });
    }
    if (url.pathname !== "/" && url.pathname !== "/true2pdf.pdf") {
      return new Response("Not found", { status: 404 });
    }

    const asset = await env.ASSETS.fetch(new URL("/true2pdf.pdf", url));
    if (!asset.ok) {
      return new Response("The PDF is missing.", { status: 500 });
    }

    const headers = new Headers();
    headers.set("content-type", "application/pdf");
    headers.set("content-disposition", 'inline; filename="true2pdf.pdf"');
    headers.set("cache-control", "public, max-age=3600");
    const length = asset.headers.get("content-length");
    if (length) headers.set("content-length", length);

    return new Response(request.method === "HEAD" ? null : asset.body, {
      status: 200,
      headers,
    });
  },
};
