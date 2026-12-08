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
process.exitCode = result.status ?? 1;
