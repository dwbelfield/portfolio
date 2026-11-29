// Render one schematic (src/components/Schematic.tsx) to a transparent PNG, in
// its resting state, for use in social cards.
//
//   node scripts/render-schematic.mjs <id> <out.png> [width]
//
// The component is bundled on the fly, rendered to static SVG markup, and
// rasterised. Motion classes have no effect outside the site's stylesheet, so
// what comes out is the finished still picture.
import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";

const [id, out, widthArg] = process.argv.slice(2);
if (!id || !out) {
  console.error("usage: node scripts/render-schematic.mjs <id> <out.png> [width]");
  process.exit(1);
}
const width = Number(widthArg ?? 1200);
const root = process.cwd();
const dir = mkdtempSync(path.join(tmpdir(), "schem-"));
const entry = path.join(dir, "entry.jsx");
writeFileSync(
  entry,
  `import { renderToStaticMarkup } from "react-dom/server";
import Schematic from ${JSON.stringify(path.join(root, "src/components/Schematic.tsx").replace(/\\/g, "/"))};
export const svg = renderToStaticMarkup(<Schematic id=${JSON.stringify(id)} />);`,
);
const bundle = path.join(dir, "bundle.cjs");
await build({
  entryPoints: [entry],
  outfile: bundle,
  bundle: true,
  platform: "node",
  format: "cjs",
  jsx: "automatic",
  alias: { "@": path.join(root, "src") },
  nodePaths: [path.join(root, "node_modules")],
  logLevel: "error",
});
const { svg } = createRequire(import.meta.url)(bundle);
// Outside the site there is no --accent variable, and the root needs a namespace.
const standalone = svg.replace(/var\(--accent\)/g, "#E3A008").replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
await sharp(Buffer.from(standalone), { density: (72 * width) / 400 })
  .resize({ width })
  .png()
  .toFile(out);
console.log("wrote", out);
