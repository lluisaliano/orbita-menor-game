import { cp, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import wabtFactory from "wabt";

const file = (name) => new URL("../" + name, import.meta.url);
await mkdir(file("dist/"), { recursive: true });
const wabt = await wabtFactory();
const wasm = wabt.parseWat("flight.wat", await readFile(file("src/flight.wat"), "utf8"));
try {
  wasm.resolveNames();
  wasm.validate();
  await writeFile(file("dist/flight.wasm"), wasm.toBinary({}).buffer);
} finally {
  wasm.destroy();
}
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
