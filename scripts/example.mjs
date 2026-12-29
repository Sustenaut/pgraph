// Builds the example page into examples/dist: `npm run example`, then open
// examples/dist/index.html. It is for seeing the drawing; nothing ships it.
import { build } from "esbuild";
import fs from "node:fs";

fs.mkdirSync("examples/dist", { recursive: true });
fs.copyFileSync("examples/index.html", "examples/dist/index.html");
await build({
  entryPoints: ["examples/main.ts"],
  bundle: true,
  format: "iife",
  outfile: "examples/dist/main.js",
  legalComments: "eof",
});
