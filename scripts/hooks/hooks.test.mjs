// Tests for the secret check, the git pre-commit hook and the Kiro commit guard (task 0.10).
// Each test builds a throwaway git repository in a temp folder, so nothing touches this repo.
// Fake secrets are assembled at run time so this file never contains one.
// Tests that need the gitleaks program are skipped when it is not installed.

import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..", "..");
const hasGitleaks = spawnSync("gitleaks", ["version"]).status === 0;

// pieces of fake values, joined at run time
const FAKE_KEY = "sb_secret_" + "Xk3Qm9Zp2Lw8Vt5Rn7Bc4Hd6Jf1";
const FAKE_PASSWORD_LINE = "DEMO_PASSWORD_" + "OWNER=" + "hunter2hunter2";
const REAL_EMAIL = "maria.lopez" + "@" + "gmail.com";
const FICTIONAL_EMAIL = "caregiver" + "@" + "example.com";

const FILES = [
  ".gitleaks.toml",
  "scripts/hooks/secret-check.sh",
  ".githooks/pre-commit",
  ".kiro/hooks/scripts/commit-guard.sh",
];

const repos = [];
afterEach(() => {
  while (repos.length) rmSync(repos.pop(), { recursive: true, force: true });
});

function env(extra = {}) {
  return {
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_SYSTEM: "/dev/null",
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
    GIT_TERMINAL_PROMPT: "0",
    ...extra,
  };
}

function run(cmd, args, cwd, { input, extraEnv } = {}) {
  return spawnSync(cmd, args, {
    cwd,
    input,
    env: env(extraEnv),
    encoding: "utf8",
  });
}

/** A new repository with the hook files copied in and one baseline commit. */
function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), "resilience-hooks-"));
  repos.push(dir);
  for (const file of FILES) {
    const target = join(dir, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(root, file), target);
    chmodSync(target, 0o755);
  }
  run("git", ["init", "-q", "-b", "main"], dir);
  run("git", ["config", "core.hooksPath", ".githooks"], dir);
  run("git", ["config", "commit.gpgsign", "false"], dir);
  run("git", ["add", "-A"], dir);
  const base = run(
    "git",
    ["commit", "-q", "--no-verify", "-m", "baseline"],
    dir,
  );
  expect(base.status).toBe(0);
  return dir;
}

function stage(dir, file, content) {
  const target = join(dir, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  run("git", ["add", file], dir);
}

const commit = (dir, extraEnv) =>
  run("git", ["commit", "-q", "-m", "change"], dir, { extraEnv });
const head = (dir) => run("git", ["rev-parse", "HEAD"], dir).stdout.trim();
const guard = (dir, command) =>
  run("sh", [".kiro/hooks/scripts/commit-guard.sh"], dir, {
    input: JSON.stringify({
      hook_event_name: "PreToolUse",
      tool_name: "execute_bash",
      tool_input: { command },
    }),
  });

describe("git pre-commit hook", () => {
  it.skipIf(!hasGitleaks)("lets a clean change through", () => {
    const dir = makeRepo();
    stage(dir, "src/page.ts", 'export const title = "Project Resilience";\n');
    expect(commit(dir).status).toBe(0);
  });

  it.skipIf(!hasGitleaks)(
    "blocks a Supabase secret key and creates no commit",
    () => {
      const dir = makeRepo();
      const before = head(dir);
      stage(dir, "src/server/client.ts", `const key = "${FAKE_KEY}";\n`);
      const result = commit(dir);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/Blocked/);
      expect(head(dir)).toBe(before);
    },
  );

  it.skipIf(!hasGitleaks)("blocks a demo password written with a value", () => {
    const dir = makeRepo();
    stage(dir, "notes.txt", `${FAKE_PASSWORD_LINE}\n`);
    expect(commit(dir).status).not.toBe(0);
  });

  it.skipIf(!hasGitleaks)(
    "blocks a real-looking email in seed data, allows a fictional one",
    () => {
      const dir = makeRepo();
      stage(
        dir,
        "seed/person.json",
        JSON.stringify({ contact: REAL_EMAIL }) + "\n",
      );
      expect(commit(dir).status).not.toBe(0);
      stage(
        dir,
        "seed/person.json",
        JSON.stringify({ contact: FICTIONAL_EMAIL }) + "\n",
      );
      expect(commit(dir).status).toBe(0);
    },
  );

  it("blocks an environment file even with no secret in it", () => {
    const dir = makeRepo();
    stage(dir, ".env.local", "APP_ENV=local\n");
    const result = commit(dir);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/environment files/);
  });

  it.skipIf(!hasGitleaks)("allows .env.example", () => {
    const dir = makeRepo();
    stage(dir, ".env.example", "APP_ENV=\n");
    expect(commit(dir).status).toBe(0);
  });

  it("blocks a .gitignore that hides .kiro (HC-3)", () => {
    const dir = makeRepo();
    stage(dir, ".gitignore", ".kiro\n");
    const result = commit(dir);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/\.kiro paths are ignored/);
  });

  it("blocks a .gitignore that hides only a .kiro subfolder (HC-3, review on PR #7)", () => {
    const dir = makeRepo();
    stage(dir, ".gitignore", ".kiro/settings/\n");
    const result = commit(dir);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/\.kiro\/settings/);
  });

  it("warns and allows the commit when gitleaks is missing", () => {
    const dir = makeRepo();
    stage(dir, "src/page.ts", 'export const title = "ok";\n');
    const result = commit(dir, { GITLEAKS_BIN: "/nonexistent/gitleaks" });
    expect(result.status).toBe(0);
    expect(result.stderr).toMatch(/gitleaks is not installed/);
  });
});

describe("Kiro commit guard", () => {
  it("ignores commands that are not git commits", () => {
    const dir = makeRepo();
    for (const command of [
      "ls -la",
      "git status",
      "npm run check",
      "echo digit commit",
      "git commit-tree HEAD^{tree}",
      "git log -n 5 --grep commit",
      "git log --oneline",
    ]) {
      expect(guard(dir, command).status, command).toBe(0);
    }
  });

  it("ignores text that only mentions a commit, such as a script or a test string", () => {
    // The first version of the guard blocked an edit script like this one, the first time it fired live.
    const dir = makeRepo();
    const mention = 'git commit --no-verify -m "x"';
    for (const command of [
      `python3 - <<'EOF'\ncases = ['${mention}']\nEOF`,
      `cat > notes.md <<'EOF'\nExample: ${mention}\nEOF`,
      `echo "do not run ${mention}"`,
      `grep -r "${mention}" docs`,
    ]) {
      expect(guard(dir, command).status, command).toBe(0);
    }
  });

  it.skipIf(!hasGitleaks)(
    "lets a clean git commit through, including add and commit chained",
    () => {
      const dir = makeRepo();
      expect(guard(dir, 'git commit -m "update copy"').status).toBe(0);
      expect(
        guard(dir, 'git add -A && git commit -m "update copy"').status,
      ).toBe(0);
    },
  );

  it("lets a commit through when -n belongs to another command or the message (review on PR #7)", () => {
    // This exact command was blocked live on 2026-11-25 by the earlier version of the guard.
    const dir = makeRepo();
    for (const command of [
      'grep -n "x" README.md && git commit -m "update copy"',
      'git log -n 3 && git commit -m "update copy"',
      'git commit -m "fix the -n flag in the guard"',
      "git commit -m 'skip -n check docs'",
      'git commit -m "x" && ls -n',
      "git commit --amend --no-edit",
      'sed -n 1,5p a.txt; git commit -m "x"',
    ]) {
      expect(guard(dir, command).status, command).toBe(0);
    }
  });

  it("still finds a bypass flag next to other commands", () => {
    const dir = makeRepo();
    for (const command of [
      'grep -n "x" README.md && git commit -n -m "x"',
      'git log -n 3; git commit --no-verify -m "x"',
      'git commit --no-veri -m "x"',
      'git commit -m "x" --no-verify',
      `sh -c 'grep -n x a && git commit -nm y'`,
    ]) {
      const result = guard(dir, command);
      expect(result.status, command).toBe(2);
    }
  });

  it("still blocks when the command arrives quoted one level deeper (fallback to the earlier check)", () => {
    const dir = makeRepo();
    const inner = JSON.stringify({
      command: 'echo x && git commit --no-verify -m "x"',
    });
    const result = run("sh", [".kiro/hooks/scripts/commit-guard.sh"], dir, {
      input: JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_input: inner,
      }),
    });
    expect(result.status).toBe(2);
  });

  it("blocks bypass flags with exit code 2", () => {
    const dir = makeRepo();
    for (const command of [
      'git commit --no-verify -m "x"',
      'git commit -n -m "x"',
      'git commit -nm "x"',
      'git commit -anm "x"',
      'git -c user.name=x commit --no-verify -m "x"',
      'git --no-pager commit --no-verify -m "x"',
      'git -C . commit -nm "x"',
      'git add -A && git commit --no-verify -m "x"',
      'cd app; git commit -n -m "x"',
      'GIT_AUTHOR_NAME=x git commit --no-verify -m "x"',
      `bash -c 'git commit --no-verify -m "x"'`,
      'echo done\ngit commit --no-verify -m "x"',
    ]) {
      const result = guard(dir, command);
      expect(result.status, command).toBe(2);
      expect(result.stderr, command).toMatch(/Blocked by the commit guard/);
    }
  });

  it.skipIf(!hasGitleaks)(
    "blocks a commit when tracked files hold a secret",
    () => {
      const dir = makeRepo();
      stage(dir, "src/server/client.ts", "export const a = 1;\n");
      run("git", ["commit", "-q", "--no-verify", "-m", "add file"], dir);
      writeFileSync(
        join(dir, "src/server/client.ts"),
        `export const key = "${FAKE_KEY}";\n`,
      );
      const result = guard(dir, 'git commit -am "x"');
      expect(result.status).toBe(2);
      expect(result.stderr).toMatch(/Blocked/);
    },
  );

  it.skipIf(!hasGitleaks)(
    "blocks a commit when the secret is only staged (found in the real repo on 2026-11-23)",
    () => {
      const dir = makeRepo();
      stage(dir, "src/server/client.ts", `export const key = "${FAKE_KEY}";\n`);
      const result = guard(dir, 'git commit -m "x"');
      expect(result.status).toBe(2);
      expect(result.stderr).toMatch(/Blocked/);
    },
  );

  it("exists where the Kiro hook file expects it", () => {
    expect(existsSync(join(root, ".kiro/hooks/scripts/commit-guard.sh"))).toBe(
      true,
    );
    expect(existsSync(join(root, ".kiro/hooks/commit-guard.json"))).toBe(true);
  });
});
