import { spawnSync } from "node:child_process";
import { cpSync } from "node:fs";

cpSync("public", "dist", { recursive: true });

const result = spawnSync("esbuild", [
  "src/main.tsx",
  "--bundle",
  "--minify",
  "--jsx=automatic",
  "--legal-comments=eof",
  '--define:process.env.NODE_ENV="production"',
  "--outfile=dist/app.js",
], { stdio: "inherit" });

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

// Add the click-through app prototype at /app/ (see landing/prototype).
const prototype = spawnSync(process.execPath, ["../prototype/build.mjs"], { stdio: "inherit" });
if (prototype.error) throw prototype.error;
process.exitCode = prototype.status ?? 1;
