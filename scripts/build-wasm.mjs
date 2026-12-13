import { spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const path = (name) => fileURLToPath(new URL("../" + name, import.meta.url));
await mkdir(path("dist/"), { recursive: true });

const compiler = process.env.WASM_CXX || "clang++";
const { status, error } = spawnSync(compiler, [
  "--target=wasm32-unknown-unknown", "-std=c++20", "-O2",
  "-Wall", "-Wextra", "-Werror", "-fno-exceptions", "-fno-rtti",
  "-ffp-contract=off", "-fno-math-errno", "-nostdlib",
  "-Wl,--no-entry,--export-memory,--export=__heap_base,--export=flight,--export=gravity_at,--strip-all",
  path("src/flight.cpp"), "-o", path("dist/flight.wasm"),
], { stdio: "inherit" });

if (error?.code === "ENOENT") throw new Error("Instala LLVM Clang y LLD o configura WASM_CXX con la ruta a clang++.");
if (error) throw error;
if (status !== 0) process.exit(status || 1);
