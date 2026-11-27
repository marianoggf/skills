#!/usr/bin/env node
// Checks the repo's rules (see AGENTS.md). No dependencies: `node scripts/check.mjs`.
//
// - Every skill is skills/<bucket>/<name>/SKILL.md, in a known bucket.
// - Its frontmatter has `name` equal to the folder and a non-empty `description`.
// - Names are unique across buckets (they share one flat skills directory once linked).
// - Every skill is listed, linked to its SKILL.md, in its bucket README and in the top README.
// - Every relative Markdown link in a skill resolves to a file in the repo.

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS = join(REPO, "skills");
const BUCKETS = ["smile", "engineering", "productivity", "personal"];
const errors = [];
const fail = (where, msg) => errors.push(`${relative(REPO, where)}: ${msg}`);

function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  const fields = {};
  let key = null;
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([a-zA-Z_-]+):\s*(.*)$/);
    if (kv) {
      key = kv[1];
      fields[key] = kv[2].replace(/^["']|["']$/g, "").replace(/^[>|]-?$/, "");
    } else if (key && /^\s+\S/.test(line)) {
      fields[key] = `${fields[key]} ${line.trim()}`.trim();
    }
  }
  return fields;
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (path.endsWith(".md")) out.push(path);
  }
  return out;
}

const topReadme = readFileSync(join(REPO, "README.md"), "utf8");
const seen = new Map();

for (const bucket of readdirSync(SKILLS)) {
  const bucketDir = join(SKILLS, bucket);
  if (!statSync(bucketDir).isDirectory()) continue;
  if (!BUCKETS.includes(bucket)) {
    fail(bucketDir, `unknown bucket (known: ${BUCKETS.join(", ")})`);
    continue;
  }
  const bucketReadmePath = join(bucketDir, "README.md");
  const bucketReadme = existsSync(bucketReadmePath) ? readFileSync(bucketReadmePath, "utf8") : "";
  if (!bucketReadme) fail(bucketDir, "missing README.md");

  for (const name of readdirSync(bucketDir)) {
    const dir = join(bucketDir, name);
    if (!statSync(dir).isDirectory()) continue;
    const skillMd = join(dir, "SKILL.md");
    if (!existsSync(skillMd)) {
      fail(dir, "folder without SKILL.md");
      continue;
    }
    const fm = frontmatter(readFileSync(skillMd, "utf8"));
    if (!fm) fail(skillMd, "no frontmatter");
    else {
      if (fm.name !== name) fail(skillMd, `name "${fm.name}" does not match folder "${name}"`);
      if (!fm.description) fail(skillMd, "empty description");
    }
    if (seen.has(name)) fail(skillMd, `name also used in ${seen.get(name)}`);
    seen.set(name, bucket);

    if (!bucketReadme.includes(`](./${name}/SKILL.md)`)) fail(bucketReadmePath, `does not list ${name}`);
    if (!topReadme.includes(`](./skills/${bucket}/${name}/SKILL.md)`)) fail(join(REPO, "README.md"), `does not list ${bucket}/${name}`);

    for (const md of walk(dir)) {
      const text = readFileSync(md, "utf8").replace(/```[\s\S]*?```/g, "").replace(/``[^\n]*?``/g, "").replace(/`[^`\n]*`/g, "");
      for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(https?:|mailto:|#|\/|~)/.test(target)) continue;
        const file = target.split("#")[0];
        if (file && !existsSync(resolve(dirname(md), file))) fail(md, `broken link ${target}`);
      }
    }
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  console.error(`\n${errors.length} problem(s).`);
  process.exit(1);
}
console.log(`OK: ${seen.size} skills.`);
