import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/orbit.css", ["orbit.css", "text/css; charset=utf-8"]],
  ["/orbit.js", ["orbit.js", "text/javascript; charset=utf-8"]],
  ["/flight.wasm", ["flight.wasm", "application/wasm"]],
]);
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4173);
const dir = new URL("../dist/", import.meta.url);

createServer(async (req, res) => {
  const name = req.url?.split("?")[0];
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end(); return;
  }
  const asset = assets.get(name) || (/^\/art\/[a-z-]+\.jpg$/.test(name || "") ? [name.slice(1), "image/jpeg"] : null);
  if (!asset) { res.writeHead(404).end("Not found"); return; }
  try {
    const data = await readFile(new URL(asset[0], dir));
    res.writeHead(200, {
      "Content-Type": asset[1],
      "Content-Length": data.length,
      "Cache-Control": "no-store",
    });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch {
    res.writeHead(503).end("Build the game first: npm run build");
  }
}).listen(port, host, () => {
  console.log(`Órbita Menor: http://${host}:${port}/`);
});
