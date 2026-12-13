import { cp, copyFile, mkdir } from "node:fs/promises";
import { build } from "esbuild";
import "./build-wasm.mjs";

const file = (name) => new URL("../" + name, import.meta.url);
await mkdir(file("dist/"), { recursive: true });
await Promise.all([
  cp(file("web/art/"), file("dist/art/"), { recursive: true }),
  copyFile(file("web/index.html"), file("dist/index.html")),
  copyFile(file("web/orbit.css"), file("dist/orbit.css")),
  build({
    entryPoints: [file("src/orbit.js").pathname],
    outfile: file("dist/orbit.js").pathname,
    bundle: true,
    minify: true,
    format: "esm",
  }),
]);
