import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

const outdir = "public/play",
  standalone = "build/butterfly";
const html = await readFile("play/index.html", "utf8");
const result = await build({
  entryPoints: { main: "play/main.tsx", "sim.worker": "play/sim.worker.ts" },
  bundle: true,
  format: "esm",
  splitting: true,
  target: "es2022",
  jsx: "automatic",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  outdir,
  write: false,
});
let total = 0;
for (const file of result.outputFiles) total += gzipSync(file.contents).length;
if (total > 3_000_000) throw Error("Game exceeds the 3 MB compressed budget");
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
for (const file of result.outputFiles) await writeFile(file.path, file.contents);
await writeFile(outdir + "/index.html", html);
// Only static files belong in the optional, independent Cloudflare build.
await rm(standalone, { recursive: true, force: true });
await cp(outdir, standalone + "/play", { recursive: true });
const remote = html
  .replace('name="home" content=""', 'name="home" content="https://eatoryeet.app"')
  .replace('href="/explore"', 'href="https://eatoryeet.app/explore"');
for (const name of ["/index.html", "/play/index.html"]) await writeFile(standalone + name, remote);
console.log("The Butterfly Effect · " + Math.ceil(total / 1000) + " kB gzip including 3D, worker and styles");
