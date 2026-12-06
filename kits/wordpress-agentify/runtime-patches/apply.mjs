#!/usr/bin/env node
// Apply the kit's runtime patches (patches.json) to a copy of the agentic-web runtime.
//   node apply.mjs <runtime dir>
// Each patch's find must occur exactly once; a patch already applied (its replace is present) is skipped.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Apply every patch to the runtime folder. Throws when a patch cannot be placed exactly.
 *
 * :param dir: The runtime folder.
 * :return: The ids applied and skipped.
 */
export async function applyPatches(dir) {
  const { patches } = JSON.parse(await readFile(new URL("./patches.json", import.meta.url), "utf8"));
  const applied = [];
  const skipped = [];
  for (const p of patches) {
    const file = path.join(dir, p.file);
    const text = await readFile(file, "utf8");
    if (text.includes(p.replace)) {
      skipped.push(p.id);
      continue;
    }
    const count = text.split(p.find).length - 1;
    if (count !== 1) {
      throw new Error(`runtime patch ${p.id}: expected its anchor once in ${p.file}, found ${count}. Update patches.json for this runtime.`);
    }
    await writeFile(file, text.replace(p.find, p.replace));
    applied.push(p.id);
  }
  return { applied, skipped };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const result = await applyPatches(path.resolve(process.argv[2]));
  console.log(`runtime patches: applied ${result.applied.join(", ") || "none"}; already present ${result.skipped.join(", ") || "none"}`);
}
