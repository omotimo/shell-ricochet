#!/usr/bin/env node
/**
 * Generic public-repository safety scanner for pre-commit and CI.
 * Contains ZERO hardcoded personal info or secrets; checks forbidden paths,
 * noreply git email enforcement, dynamic OS username leaks, local home paths,
 * personal/academic emails, and private key headers.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";

const FORBIDDEN_PATH_RE = /(^|\/)\.env(\.local)?$|^(\.wrangler\/|dist\/|node_modules\/)|\.log$/;
const LOCAL_HOME_RE = /\/Users\/([A-Za-z0-9._-]+)/g;
const PERSONAL_EMAIL_RE =
  /[A-Za-z0-9._%+-]+@(gmail\.com|yahoo\.co\.jp|icloud\.com|outlook\.com|hotmail\.com|[A-Za-z0-9.-]+\.ac\.jp)/gi;
const PRIVATE_KEY_RE = /BEGIN [A-Z ]*PRIVATE KEY/;

const GENERIC_USERNAMES = new Set(["runner", "root", "ubuntu", "user", "admin", "nobody", "actions"]);
const ALLOWED_HOME_PLACEHOLDERS = new Set(["...", "<user>", "USERNAME", "USER", "example"]);

function getLocalUsername() {
  try {
    const name = os.userInfo().username.trim();
    if (name.length >= 4 && !GENERIC_USERNAMES.has(name.toLowerCase())) {
      return name;
    }
  } catch {
    // ignore
  }
  return "";
}

function scanText(text, label = "<input>", localUser = "") {
  const violations = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineno = i + 1;
    for (const m of line.matchAll(LOCAL_HOME_RE)) {
      if (!ALLOWED_HOME_PLACEHOLDERS.has(m[1])) {
        violations.push(`${label}:${lineno}: local home path detected (/Users/...)`);
      }
    }
    if (localUser && line.includes(localUser)) {
      violations.push(`${label}:${lineno}: local OS username detected`);
    }
    for (const m of line.matchAll(PERSONAL_EMAIL_RE)) {
      if (!m[0].toLowerCase().includes("users.noreply.github.com")) {
        violations.push(`${label}:${lineno}: personal/academic email domain detected (@${m[1]})`);
      }
    }
    if (PRIVATE_KEY_RE.test(line)) {
      violations.push(`${label}:${lineno}: private key header detected`);
    }
  }
  return violations;
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
}

function checkForbiddenPaths(paths) {
  return paths
    .filter((p) => FORBIDDEN_PATH_RE.test(p))
    .map((p) => `${p}: forbidden file path for public repository`);
}

function checkGitEmail() {
  try {
    const email = git("config", "user.email").trim();
    if (!email.endsWith("@users.noreply.github.com")) {
      return [`git config user.email must end with @users.noreply.github.com (got ${email})`];
    }
    return [];
  } catch {
    return ["git config user.email is not set (expected @users.noreply.github.com)"];
  }
}

function checkStaged() {
  const violations = [];
  violations.push(...checkGitEmail());
  const paths = git("diff", "--cached", "--name-only", "--diff-filter=ACMR")
    .split(/\r?\n/)
    .filter(Boolean);
  violations.push(...checkForbiddenPaths(paths));

  const localUser = getLocalUsername();
  const diff = git("diff", "--cached", "-U0", "--diff-filter=ACMR");
  let curFile = "<staged>";
  let added = [];
  const flush = () => {
    if (added.length > 0) {
      violations.push(...scanText(added.join("\n"), curFile, localUser));
      added = [];
    }
  };
  for (const raw of diff.split(/\r?\n/)) {
    if (raw.startsWith("+++ b/")) {
      flush();
      curFile = raw.slice(6);
    } else if (raw.startsWith("+") && !raw.startsWith("+++")) {
      added.push(raw.slice(1));
    }
  }
  flush();
  return violations;
}

function checkAllTracked() {
  const violations = [];
  const paths = git("ls-files").split(/\r?\n/).filter(Boolean);
  violations.push(...checkForbiddenPaths(paths));
  const localUser = getLocalUsername();
  for (const rel of paths) {
    if (!fs.existsSync(rel) || !fs.statSync(rel).isFile()) continue;
    try {
      const content = fs.readFileSync(rel, "utf8");
      violations.push(...scanText(content, rel, localUser));
    } catch {
      // skip unreadable/binary
    }
  }
  return violations;
}

const args = process.argv.slice(2);
const allTracked = args.includes("--all-tracked");
const asJson = args.includes("--json");
const mode = allTracked ? "all-tracked" : "staged";
const violations = allTracked ? checkAllTracked() : checkStaged();

if (asJson) {
  process.stdout.write(JSON.stringify({ ok: violations.length === 0, mode, violations }) + "\n");
} else if (violations.length > 0) {
  console.error("[public-safety] BLOCKED — violations found:");
  for (const v of violations) console.error(`  - ${v}`);
} else {
  console.log("[public-safety] OK (clean)");
}

process.exit(violations.length === 0 ? 0 : 1);
