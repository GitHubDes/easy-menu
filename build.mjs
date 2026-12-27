import { copyFile, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const sourceDir = path.join(root, "src");
const manifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"));
const versions = JSON.parse(await readFile(path.join(root, "versions.json"), "utf8"));

if (!manifest.id || !manifest.name || !manifest.version || !manifest.minAppVersion) {
  throw new Error("manifest.json is missing a required Obsidian field.");
}
if (versions[manifest.version] !== manifest.minAppVersion) {
  throw new Error("manifest.json and versions.json are inconsistent.");
}

// Use a pinned Terser version so CI and local builds produce the same
// minified production file from the maintained, readable source.
const npm = process.platform === "win32" ? "npx.cmd" : "npx";
const minify = spawnSync(npm, [
  "--yes",
  "terser@5.39.0",
  path.join(sourceDir, "main.js"),
  "--compress",
  "--mangle",
  "--format",
  "comments=false",
  "--output",
  path.join(root, "main.js"),
], { cwd: root, encoding: "utf8", stdio: "inherit", shell: process.platform === "win32" });

if (minify.error) throw minify.error;
if (minify.status !== 0) {
  throw new Error(`Terser failed with exit code ${minify.status}.`);
}

await copyFile(path.join(sourceDir, "styles.css"), path.join(root, "styles.css"));

const check = spawnSync(process.execPath, ["--check", path.join(root, "main.js")], {
  cwd: root,
  encoding: "utf8",
  stdio: "inherit",
});
if (check.error) throw check.error;
if (check.status !== 0) {
  throw new Error("Generated main.js failed syntax validation.");
}

console.log(`Built ${manifest.name} ${manifest.version} with Terser 5.39.0.`);
