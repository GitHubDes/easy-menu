import { copyFile, mkdir, readFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const sourceDir = path.join(root, "src");
const outputFiles = [
  ["main.js", "main.js"],
  ["styles.css", "styles.css"],
];

const manifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"));
const versions = JSON.parse(await readFile(path.join(root, "versions.json"), "utf8"));

if (!manifest.id || !manifest.name || !manifest.version || !manifest.minAppVersion) {
  throw new Error("manifest.json is missing a required Obsidian field.");
}
if (versions[manifest.version] !== manifest.minAppVersion) {
  throw new Error("manifest.json and versions.json are inconsistent.");
}

for (const [sourceName, outputName] of outputFiles) {
  const source = path.join(sourceDir, sourceName);
  const output = path.join(root, outputName);
  await copyFile(source, output);

  if (outputName.endsWith(".js")) {
    const check = spawnSync(process.execPath, ["--check", output], { encoding: "utf8" });
    if (check.status !== 0) {
      throw new Error(`Generated ${outputName} failed syntax validation:\n${check.stderr}`);
    }
  }
}

console.log(`Built ${manifest.name} ${manifest.version}.`);
