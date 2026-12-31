import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { installPackage } from "../scripts/install-decal-pack.mjs";
import { repositoryRoot, sha256, stableJson } from "../scripts/pack-lib.mjs";

const installer = path.join(repositoryRoot, "scripts/install-decal-pack.mjs");
const revision = "f".repeat(40);
const sourceDescriptor = JSON.parse(await readFile(path.join(repositoryRoot, "packs/decal-pack/pack.source.json"), "utf8"));
execFileSync(process.execPath, [path.join(repositoryRoot, "scripts/build-decal-pack.mjs"), "--source-revision", revision]);
const fixtureRoot = await mkdtemp(path.join(tmpdir(), "zuz-pack-fixture-"));
const packagePath = path.join(fixtureRoot, `decal-pack-${sourceDescriptor.packVersion}.zuz-pack.json`);
await writeFile(packagePath, await readFile(path.join(repositoryRoot, `dist/decal-pack-${sourceDescriptor.packVersion}.zuz-pack.json`)));
const packageValue = JSON.parse(await readFile(packagePath, "utf8"));

function sealPackage(value) {
  const next = structuredClone(value);
  delete next.manifestSha256;
  const unsigned = {
    ...next,
    files: next.files.map(({ contentBase64: _contentBase64, ...file }) => file),
  };
  return { ...next, manifestSha256: sha256(stableJson(unsigned)) };
}

function oldPackageFixture() {
  const old = structuredClone(packageValue);
  old.packVersion = "2.0.0";
  old.schemaVersion = 1;
  delete old.requiredFiles;
  old.sourceRevision = "e".repeat(40);
  const motion = old.modules.find((module) => module.id === "design-motion");
  old.modules = old.modules
    .filter((module) => module.id !== "design-motion")
    .map((module) => ({
      ...module,
      id: module.id === "development-core" ? "portable-core" : module.id === "zuz-its" ? "task-work-bug" : module.id,
      skillIds: module.id === "development-core" ? [...module.skillIds, ...(motion?.skillIds ?? [])].sort() : module.skillIds,
    }));
  for (const file of old.files) {
    if (file.moduleId === "development-core" || file.moduleId === "design-motion") file.moduleId = "portable-core";
    if (file.moduleId === "zuz-its") file.moduleId = "task-work-bug";
  }
  const changed = old.files.find((file) => file.sourcePath === "skills/agents/decal-task/SKILL.md");
  assert.ok(changed);
  const changedBytes = Buffer.from(`${Buffer.from(changed.contentBase64, "base64").toString("utf8")}\n<!-- Pack 2.0.0 fixture -->\n`);
  changed.contentBase64 = changedBytes.toString("base64");
  changed.size = changedBytes.byteLength;
  changed.sha256 = sha256(changedBytes);
  old.files = old.files.filter((file) => file.sourcePath !== "contracts/task-work-bug/v7/fixtures/work-intent.json");
  const obsoleteBytes = Buffer.from("Pack 2.0.0 managed obsolete fixture\n");
  old.files.push({
    sourcePath: "contracts/task-work-bug/obsolete-v200.txt",
    moduleId: "task-work-bug",
    sha256: sha256(obsoleteBytes),
    size: obsoleteBytes.byteLength,
    executable: false,
    installTargets: [{ provider: "shared", path: "contracts/task-work-bug/obsolete-v200.txt" }],
    contentBase64: obsoleteBytes.toString("base64"),
  });
  return sealPackage(old);
}

const oldPackagePath = path.join(fixtureRoot, "decal-pack-2.0.0.zuz-pack.json");
await writeFile(oldPackagePath, `${stableJson(oldPackageFixture())}\n`);

function run(root, mode, approved = null, options = {}) {
  const selectedPackage = options.packagePath ?? packagePath;
  const providers = options.providers ?? ["codex", "claude"];
  const modules = options.modules ?? ["zuz-its"];
  const invocation = [installer, "--package", selectedPackage, "--root", root];
  for (const moduleId of modules) invocation.push("--module", moduleId);
  for (const provider of providers) invocation.push("--provider", provider);
  invocation.push(mode);
  if (options.commit && mode === "--write") invocation.push("--commit");
  if (approved) invocation.push("--approved-plan-digest", approved);
  const result = spawnSync(process.execPath, invocation, { encoding: "utf8" });
  return { ...result, value: JSON.parse(result.stdout) };
}

async function installOld(root) {
  const preview = run(root, "--dry-run", null, { packagePath: oldPackagePath, modules: ["task-work-bug"] });
  assert.equal(preview.status, 0, preview.stderr);
  const installed = run(root, "--write", preview.value.installationPlanDigest, { packagePath: oldPackagePath, modules: ["task-work-bug"] });
  assert.equal(installed.status, 0, installed.stderr);
  return installed;
}

async function installSelection(root, modules, providers = ["codex", "claude"]) {
  const preview = run(root, "--dry-run", null, { modules, providers });
  assert.equal(preview.status, 0, preview.stderr);
  assert.notEqual(preview.value.status, "blocked", JSON.stringify(preview.value.conflictDetails));
  const installed = run(root, "--write", preview.value.installationPlanDigest, { modules, providers });
  assert.equal(installed.status, 0, `${installed.stderr}\n${installed.stdout}`);
  return { preview, installed };
}

async function readOrAbsent(target) {
  try {
    return await readFile(target);
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}

test("installed Pack carries the runner for all providers and settles a Showcase-shaped product without Decal", async () => {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), "zuz-pack-settlement-smoke-")));
  const providers = ["codex", "claude", "gemini", "acp"];
  const modules = ["development-core", "zuz-its"];
  const preview = run(root, "--dry-run", null, { providers, modules });
  assert.equal(preview.status, 0);
  assert.ok(preview.value.writeSet.includes("contracts/task-work-bug/v8/manifest.json"));
  assert.equal(preview.value.writeSet.includes(".decal/settlement-profile.json"), false);
  const installed = run(root, "--write", preview.value.installationPlanDigest, { providers, modules });
  assert.equal(installed.status, 0, installed.stdout);
  for (const file of ["AGENTS.md", "CLAUDE.md"]) {
    const rules = await readFile(path.join(root, file), "utf8");
    assert.match(rules, /ITS 신규 발급.*등록 파일만 로컬 기본 브랜치에 커밋.*별도 승인 없이/);
    assert.match(rules, /일반 커밋·상태 전환·정산·push·merge·배포 권한은 포함하지 않습니다/);
  }
  const skillPaths = ["skills", ".claude/skills", ".gemini/skills", ".agents/skills"];
  for (const id of ["decal-task", "decal-work", "decal-bug", "decal-incident", "zuz-its", "decal-commit-ready", "decal-slice", "decal-slice-maintenance"]) {
    const file = packageValue.files.find((item) => item.sourcePath === `skills/agents/${id}/SKILL.md` || item.sourcePath === `generated/skills/${id}/SKILL.md`);
    const expected = Buffer.from(file.contentBase64, "base64");
    for (const prefix of skillPaths) assert.deepEqual(await readFile(path.join(root, prefix, id, "SKILL.md")), expected, `${prefix}/${id}`);
  }
  const env = { ...process.env }; delete env.DECAL_SESSION_ID;
  const node = (file, args = []) => JSON.parse(execFileSync(process.execPath, [path.join(root, "contracts/task-work-bug/v8", file), ...args], { cwd: root, env, encoding: "utf8" }));
  assert.equal(node("verify-contract.mjs").status, "accepted");
  // No project initialization or release profile is silently installed.
  assert.equal(await readOrAbsent(path.join(root, ".decal/settlement-profile.json")), null);
  await mkdir(path.join(root, ".decal"), { recursive: true });
  await mkdir(path.join(root, "product/src-tauri"), { recursive: true });
  const initial = {
    "product/package.json": '{"name":"showcase-fixture","version":"0.1.2"}\n',
    "product/package-lock.json": '{"version":"0.1.2","packages":{"":{"version":"0.1.2"},"node_modules/dependency":{"version":"9.8.7"}}}\n',
    "product/src-tauri/tauri.conf.json": '{"version":"0.1.2"}\n',
    "product/src-tauri/Cargo.toml": '[package]\nname = "showcase-fixture"\nversion = "0.1.2"\n\n[dependencies]\nserde = "1"\n',
    "product/src-tauri/Cargo.lock": 'version = 3\n\n[[package]]\nname = "showcase-fixture"\nversion = "0.1.2"\n\n[[package]]\nname = "serde"\nversion = "1.0.0"\nsource = "registry+https://example.invalid"\n',
  };
  for (const [file, source] of Object.entries(initial)) await writeFile(path.join(root, file), source);
  await writeFile(path.join(root, ".decal/settlement-profile.json"), JSON.stringify({
    schema: "zuz.its.settlement-profile/v1", engine: "portable", channels: { desktop: "showcase", remote: null }, products: [{ id: "showcase", files: [
      { path: "product/package.json", format: "json", pointers: ["/version"] },
      { path: "product/package-lock.json", format: "json", pointers: ["/version", "/packages//version"] },
      { path: "product/src-tauri/tauri.conf.json", format: "json", pointers: ["/version"] },
      { path: "product/src-tauri/Cargo.toml", format: "cargo-package" },
      { path: "product/src-tauri/Cargo.lock", format: "cargo-lock-package", packageName: "showcase-fixture" },
    ] }],
  }));
  await mkdir(path.join(root, "docs/work-items/work"), { recursive: true });
  await writeFile(path.join(root, "docs/work-items/work/WORK-001.md"), ["---", "schema: decal.task-work-bug.work-document", "schemaVersion: 1", "id: WORK-001", "status: closed",
    "versionImpact: desktop-patch", "remoteVersionImpact: none", "releaseMode: standalone", "releaseTaskRef: null", "versionApplied: pending", "remoteVersionApplied: not-required", "taskRefs: []",
    "completion:", '  summary: "isolated fixture"', "  evidence:", '    - "fixture only"', "closure:", "  reason: completed", "---", ""].join("\n"));
  const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git(["init", "-b", "main"]); git(["config", "user.name", "Fixture"]); git(["config", "user.email", "fixture@example.invalid"]);
  git(["add", "."]); git(["commit", "-m", "fixture: approved project profile and implementation"]);
  const args = ["--root", root, "--kind", "work", "--id", "WORK-001"];
  const settlement = node("settle-work-item.mjs", [...args, "--dry-run"]);
  assert.equal(settlement.writeSet.length, 6);
  assert.equal(node("settle-work-item.mjs", [...args, "--write", "--approved-plan-digest", settlement.approvalDigest]).state, "committed");
  for (const file of Object.keys(initial)) assert.match(await readFile(path.join(root, file), "utf8"), /0\.1\.3/);
  const lock = JSON.parse(await readFile(path.join(root, "product/package-lock.json"), "utf8"));
  assert.equal(lock.packages["node_modules/dependency"].version, "9.8.7");
  assert.equal(await readOrAbsent(path.join(root, ".decal/settlement-pending-v1.json")), null);
  assert.equal(node("settle-work-item.mjs", [...args, "--dry-run"]).alreadySettled, true);
});

test("initial bootstrap binds canonical root, release, selection, and exact files to one approved plan", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-install-"));
  const otherRoot = await mkdtemp(path.join(tmpdir(), "zuz-pack-install-other-"));
  try {
    await mkdir(path.join(root, ".claude/skills/deploy"), { recursive: true });
    await writeFile(path.join(root, ".claude/skills/deploy/SKILL.md"), "user deploy skill\n");
    const preview = run(root, "--dry-run");
    assert.equal(preview.status, 0);
    assert.equal(preview.value.status, "planned");
    assert.equal(preview.value.mode, "initial-pack-bootstrap");
    assert.match(preview.value.installationPlanDigest, /^sha256:[0-9a-f]{64}$/u);
    assert.equal(preview.value.projectRoot, await import("node:fs/promises").then(({ realpath }) => realpath(root)));
    assert.ok(preview.value.plannedFiles.every((file) => /^[0-9a-f]{64}$/u.test(file.sha256)));
    assert.ok(preview.value.writeSet.includes("contracts/zuz-its/v2/register-incident.mjs"));
    assert.ok(preview.value.writeSet.includes("skills/zuz-its/SKILL.md"));
    assert.ok(preview.value.writeSet.includes(".claude/skills/decal-incident/SKILL.md"));
    assert.equal(preview.value.writeSet.includes(".claude/skills/deploy/SKILL.md"), false);
    const otherPreview = run(otherRoot, "--dry-run");
    assert.notEqual(otherPreview.value.installationPlanDigest, preview.value.installationPlanDigest);

    const rejected = run(root, "--write", `sha256:${"0".repeat(64)}`);
    assert.equal(rejected.status, 2);
    assert.equal(rejected.value.code, "approval_plan_digest_mismatch");
    const installed = run(root, "--write", preview.value.installationPlanDigest);
    assert.equal(installed.status, 0, `${installed.stderr}\n${installed.stdout}`);
    assert.equal(installed.value.status, "installed");
    assert.equal(await readFile(path.join(root, ".claude/skills/deploy/SKILL.md"), "utf8"), "user deploy skill\n");
    const lock = JSON.parse(await readFile(path.join(root, ".decal/decal-pack.lock.json"), "utf8"));
    assert.equal(lock.packVersion, sourceDescriptor.packVersion);
    assert.equal(lock.manifestSha256, packageValue.manifestSha256);
    assert.equal(lock.mode, "initial-pack-bootstrap");
    assert.equal(lock.installationPlanDigest, preview.value.installationPlanDigest);
    assert.equal(lock.previousRelease, null);
    assert.deepEqual(lock.files, preview.value.plannedFiles.map(({ path: filePath, provider, sha256: digest }) => ({ path: filePath, provider, sha256: digest })));
    const repeated = run(root, "--dry-run");
    assert.equal(repeated.value.status, "current");
    assert.equal(repeated.value.createCount, 0);
    assert.equal(repeated.value.updateCount, 0);
    assert.deepEqual(repeated.value.writeSet, []);

    delete lock.packageSha256;
    await writeFile(path.join(root, ".decal/decal-pack.lock.json"), `${JSON.stringify(lock, null, 2)}\n`);
    const legacyReceipt = run(root, "--dry-run");
    assert.equal(legacyReceipt.status, 0, legacyReceipt.stderr);
    assert.equal(legacyReceipt.value.status, "planned");
    assert.equal(legacyReceipt.value.mode, "update");
    assert.equal(legacyReceipt.value.createCount, 0);
    assert.equal(legacyReceipt.value.updateCount, 0);
    assert.deepEqual(legacyReceipt.value.writeSet, [".decal/decal-pack.lock.json"]);

    lock.packageSha256 = "0".repeat(64);
    await writeFile(path.join(root, ".decal/decal-pack.lock.json"), `${JSON.stringify(lock, null, 2)}\n`);
    const mismatchedReceipt = run(root, "--dry-run");
    assert.equal(mismatchedReceipt.status, 0, mismatchedReceipt.stderr);
    assert.equal(mismatchedReceipt.value.status, "planned");
    assert.deepEqual(mismatchedReceipt.value.writeSet, [".decal/decal-pack.lock.json"]);
    const refreshedReceipt = run(root, "--write", mismatchedReceipt.value.installationPlanDigest);
    assert.equal(refreshedReceipt.status, 0, refreshedReceipt.stderr);
    assert.equal(refreshedReceipt.value.status, "updated");
    const refreshedLock = JSON.parse(await readFile(path.join(root, ".decal/decal-pack.lock.json"), "utf8"));
    assert.equal(refreshedLock.packageSha256, sha256(await readFile(packagePath)));
    assert.equal(run(root, "--dry-run").value.status, "current");
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(otherRoot, { recursive: true, force: true });
  }
});

test("ITS installation owns only its dedicated rule block and preserves repository rules", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-rules-"));
  try {
    const repositoryRules = "# Repository rules\n\nKeep this line byte-for-byte.\n";
    await writeFile(path.join(root, "AGENTS.md"), repositoryRules);
    const { preview } = await installSelection(root, ["zuz-its"], ["codex"]);
    assert.deepEqual(preview.value.plannedRuleFiles.map((file) => file.path), ["AGENTS.md", "CLAUDE.md", ".gitattributes"]);
    const agents = await readFile(path.join(root, "AGENTS.md"), "utf8");
    const claude = await readFile(path.join(root, "CLAUDE.md"), "utf8");
    for (const source of [agents, claude]) {
      assert.equal(source.match(/<!-- decal-pack-rules:start -->/gu)?.length, 1);
      assert.match(source, /등록 불필요 → 기존 기록 재사용 → 새 기록 필요/u);
      assert.match(await readFile(path.join(root, "contracts/its-tracking-policy.md"), "utf8"), /누락·null·`unset`이면 질문하거나 빌드를 멈추지 않고 `pre_live`/u);
      assert.match(await readFile(path.join(root, "contracts/its-tracking-policy.md"), "utf8"), /`pre_live`는 `development_complete`에서 정상 종결하고 `release_ready`를 만들지 않습니다/u);
      assert.match(source, /등록 면제는 권한 면제가 아닙니다/u);
      assert.match(await readFile(path.join(root, "contracts/its-tracking-policy.md"), "utf8"), /배포·정산·비용·비밀값·외부 서비스 변경 권한을 열지 않/u);
    }
    assert.ok(agents.startsWith(repositoryRules));

    const outsideEdit = agents.replace("Keep this line byte-for-byte.", "Repository-owned edit is preserved.");
    await writeFile(path.join(root, "AGENTS.md"), outsideEdit);
    assert.equal(run(root, "--dry-run", null, { modules: ["zuz-its"], providers: ["codex"] }).value.status, "current");

    await writeFile(path.join(root, "AGENTS.md"), outsideEdit.replace("등록 불필요 → 기존 기록 재사용 → 새 기록 필요", "사용자가 수정한 블록"));
    const blocked = run(root, "--dry-run", null, { modules: ["zuz-its"], providers: ["codex"] });
    assert.equal(blocked.value.status, "blocked");
    assert.equal(blocked.value.conflictDetails.find((item) => item.path === "AGENTS.md")?.reason, "managed_rule_block_modified");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("ITS keeps contract line endings without touching existing attributes", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-eol-"));
  try {
    const existing = "*.png binary\n# keep this";
    await writeFile(path.join(root, ".gitattributes"), existing);
    await installSelection(root, ["zuz-its"], ["codex"]);
    const installed = await readFile(path.join(root, ".gitattributes"), "utf8");
    assert.ok(installed.startsWith(`${existing}\n\n`));
    assert.equal(installed.match(/^contracts\/task-work-bug\/\*\* text eol=lf$/gmu)?.length, 1);
    const again = run(root, "--dry-run", null, { providers: ["codex"] });
    assert.equal(again.value.plannedRuleFiles.find((file) => file.path === ".gitattributes")?.state, "unchanged");
    assert.equal(await readFile(path.join(root, ".gitattributes"), "utf8"), installed);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a clone with automatic line ending conversion keeps the contract bytes", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-eol-clone-"));
  const clone = `${root}-clone`;
  try {
    const git = (...gitArgs) => spawnSync("git", gitArgs, { cwd: root, encoding: "utf8" });
    git("init", "-b", "main");
    git("config", "user.name", "Fixture");
    git("config", "user.email", "fixture@example.invalid");
    git("commit", "--allow-empty", "-m", "fixture: baseline");
    const options = { modules: ["zuz-its"], providers: ["codex"], commit: true };
    const preview = run(root, "--dry-run", null, options);
    const installed = run(root, "--write", preview.value.installationPlanDigest, options);
    assert.equal(installed.value.gitOutcome, "committed", installed.stdout);
    assert.equal(spawnSync("git", ["-c", "core.autocrlf=true", "clone", "-q", root, clone]).status, 0);
    const entry = "contracts/task-work-bug/its-register.mjs";
    assert.deepEqual(await readFile(path.join(clone, entry)), await readFile(path.join(root, entry)));
    assert.ok(!(await readFile(path.join(clone, entry))).includes(0x0d));
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(clone, { recursive: true, force: true });
  }
});

test("a project already holding the contract line ending rule is left unchanged", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-eol-owned-"));
  try {
    const existing = "* text=auto\r\ncontracts/task-work-bug/** text eol=lf\r\n";
    await writeFile(path.join(root, ".gitattributes"), existing);
    const { preview } = await installSelection(root, ["zuz-its"], ["codex"]);
    assert.equal(preview.value.plannedRuleFiles.find((file) => file.path === ".gitattributes")?.state, "unchanged");
    assert.equal(await readFile(path.join(root, ".gitattributes"), "utf8"), existing);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("ITS reconciles an already current rule block without trusting stale receipt bytes", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-current-rules-"));
  try {
    await writeFile(path.join(root, "AGENTS.md"), "# Custom owner rules\nKeep unchanged.\n");
    await installSelection(root, ["zuz-its"], ["codex"]);
    const before = await readFile(path.join(root, "AGENTS.md"), "utf8");
    const receiptPath = path.join(root, ".decal/decal-pack.lock.json");
    const receipt = JSON.parse(await readFile(receiptPath, "utf8"));
    // Published 3.6.2 receipt retained after rules were separately upgraded.
    for (const file of receipt.ruleFiles) file.blockSha256 = "55e346eb113c0ae928aaf7e9396ec27d4a6ed671720f3fc76dc87c5aa46f9f06";
    await writeFile(receiptPath, JSON.stringify(receipt));
    const options = { modules: ["zuz-its"], providers: ["codex"] };
    const preview = run(root, "--dry-run", null, options);
    assert.equal(preview.value.status, "planned");
    assert.deepEqual(preview.value.conflicts, []);
    assert.ok(preview.value.plannedRuleFiles.every((file) => file.state === "unchanged"));
    // Exact desired bytes authorize preservation, never removal or arbitrary edits.
    assert.equal(run(root, "--dry-run", null, { modules: ["development-core"], providers: ["codex"] }).value.status, "blocked");
    await writeFile(path.join(root, "AGENTS.md"), before.replace("등록 불필요 → 기존 기록 재사용 → 새 기록 필요", "Custom policy"));
    assert.equal(run(root, "--dry-run", null, options).value.status, "blocked");
    await writeFile(path.join(root, "AGENTS.md"), before);
    const result = run(root, "--write", preview.value.installationPlanDigest, options);
    assert.equal(result.status, 0, result.stdout);
    assert.equal(await readFile(path.join(root, "AGENTS.md"), "utf8"), before);
    assert.equal(run(root, "--dry-run", null, options).value.status, "current");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("ITS update retires only the pristine legacy unset-stop section", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-legacy-release-stage-"));
  try {
    const legacySection = [
      "## Decal 프로젝트 출시 단계와 빌드 선택",
      "",
      "빌드 정책 버전은 `1`입니다. 세션의 `DECAL_PROJECT_RELEASE_LIFECYCLE_STAGE`와 `DECAL_PROJECT_BUILD_POLICY_VERSION`은 시작 시 snapshot이며 현재 정본이 아닙니다. 앱 빌드·적용·배포 직전 Decal의 읽기 전용 출시 context 도구로 현재 작업공간과 목적을 조회하고 stage·policyVersion·sourceRevision·workspaceKind·lane을 사용합니다. `DECAL_RELEASE_CONTEXT_READER`와 `DECAL_PROJECT_REGISTRY_PATH`가 제공되면 그 도구와 저장소를 사용합니다. 도구가 없으면 승인된 reader/Pack 갱신 또는 명시적으로 확인한 앱 채널의 조회 경로를 요청하며 환경값을 임의 주입하거나 세션 재시작을 요구하지 않습니다.",
      "정본 조회 결과의 단계가 `unset`인 경우에만 실행용 앱 빌드를 멈추고 사용자가 Decal 프로젝트 설정에서 `출시 전` 또는 `운영 중`을 선택하게 합니다. Git·Task 상태·배포 이력으로 추정하지 않습니다.",
      "앱 빌드 전에는 프로젝트 단계, 검증 목적, main/linked worktree, 선택한 `development | isolated_test | release_candidate | official_release | needs_stage` lane을 사용자에게 표시합니다.",
      "`pre_live`는 명시적 릴리즈 조건 검증만 `release_candidate`, `live`는 공식 QA·최종 main 머지 후 검증·릴리즈 조건 검증만 `release_candidate`이며, 그 외에는 main `development` 또는 linked worktree `isolated_test`입니다.",
      "실제 배포만 `official_release`이며 기존 정산 영수증·소스 결속·배포 승인을 요구합니다. 릴리즈 후보는 Build ID만 발급하고 SemVer·정산·설치·실행·배포 권한을 바꾸지 않습니다.",
    ].join("\n");
    const repositoryPrefix = "# Repository rules\n\nKeep this line byte-for-byte.\n\n";
    const repositorySuffix = "\n<!-- agent-studio-skills:end -->\n";
    await writeFile(path.join(root, "AGENTS.md"), `${repositoryPrefix}${legacySection}${repositorySuffix}`);
    const { preview } = await installSelection(root, ["zuz-its"], ["codex"]);
    assert.ok(preview.value.writeSet.includes("AGENTS.md"));
    const agents = await readFile(path.join(root, "AGENTS.md"), "utf8");
    assert.ok(agents.startsWith(repositoryPrefix));
    assert.ok(agents.includes(repositorySuffix.trim()));
    assert.doesNotMatch(agents, /실행용 앱 빌드를 멈추고/u);
    assert.match(await readFile(path.join(root, "contracts/its-tracking-policy.md"), "utf8"), /누락·null·`unset`이면 질문하거나 빌드를 멈추지 않고 `pre_live`/u);
    assert.match(await readFile(path.join(root, "contracts/its-tracking-policy.md"), "utf8"), /`pre_live`는 `development_complete`에서 정상 종결하고 `release_ready`를 만들지 않습니다/u);

    const customized = legacySection.replace("실행용 앱 빌드를 멈추고", "사용자 정의 검토를 수행하고");
    const customRoot = await mkdtemp(path.join(tmpdir(), "zuz-pack-custom-release-stage-"));
    try {
      await writeFile(path.join(customRoot, "AGENTS.md"), `${repositoryPrefix}${customized}${repositorySuffix}`);
      await installSelection(customRoot, ["zuz-its"], ["codex"]);
      const customAgents = await readFile(path.join(customRoot, "AGENTS.md"), "utf8");
      assert.match(customAgents, /사용자 정의 검토를 수행하고/u);
    } finally {
      await rm(customRoot, { recursive: true, force: true });
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("opt-in commit settles only the Pack write-set and leaves unrelated worktree changes", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-exact-commit-"));
  try {
    const git = (gitArgs) => execFileSync("git", gitArgs, { cwd: root, encoding: "utf8" }).trim();
    git(["init", "-b", "main"]);
    git(["config", "user.name", "Fixture"]);
    git(["config", "user.email", "fixture@example.invalid"]);
    await writeFile(path.join(root, "unrelated.txt"), "before\n");
    git(["add", "unrelated.txt"]);
    git(["commit", "-m", "fixture: baseline"]);
    await writeFile(path.join(root, "unrelated.txt"), "after\n");

    const options = { modules: ["zuz-its"], providers: ["codex"], commit: true };
    const preview = run(root, "--dry-run", null, options);
    const installed = run(root, "--write", preview.value.installationPlanDigest, options);
    assert.equal(installed.status, 0, installed.stderr);
    assert.equal(installed.value.gitOutcome, "committed");
    assert.match(installed.value.commit.commitSha, /^[0-9a-f]{40}$/u);
    assert.match(installed.value.commit.writeSetDigest, /^sha256:[0-9a-f]{64}$/u);
    assert.deepEqual(
      git(["diff-tree", "--no-commit-id", "--name-only", "--no-renames", "-r", "HEAD"]).split("\n").sort(),
      [...preview.value.gitWriteSet].sort(),
    );
    assert.equal(git(["diff", "--cached", "--name-only"]), "");
    assert.equal(git(["status", "--short"]), "M unrelated.txt");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("next approved Pack commit settles previously uncommitted pristine managed files", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-pristine-carryover-"));
  const previousPackagePath = path.join(fixtureRoot, "decal-pack-3.0.3.zuz-pack.json");
  try {
    const git = (gitArgs) => execFileSync("git", gitArgs, { cwd: root, encoding: "utf8" }).trim();
    git(["init", "-b", "main"]);
    git(["config", "user.name", "Fixture"]);
    git(["config", "user.email", "fixture@example.invalid"]);
    await writeFile(path.join(root, "unrelated.txt"), "before\n");
    git(["add", "unrelated.txt"]);
    git(["commit", "-m", "fixture: baseline"]);

    const previousPackage = structuredClone(packageValue);
    previousPackage.packVersion = "3.0.3";
    await writeFile(previousPackagePath, `${stableJson(sealPackage(previousPackage))}\n`);
    const previousOptions = {
      packagePath: previousPackagePath,
      modules: ["zuz-its"],
      providers: ["codex"],
    };
    const previousPreview = run(root, "--dry-run", null, previousOptions);
    const previousInstall = run(root, "--write", previousPreview.value.installationPlanDigest, previousOptions);
    assert.equal(previousInstall.status, 0, `${previousInstall.stderr}\n${previousInstall.stdout}`);
    git(["add", "AGENTS.md", "CLAUDE.md", ".gitattributes", ".decal/decal-pack.lock.json"]);
    git(["commit", "-m", "fixture: track prior Pack control files"]);
    await writeFile(path.join(root, "unrelated.txt"), "after\n");

    const options = { modules: ["zuz-its"], providers: ["codex"], commit: true };
    const preview = run(root, "--dry-run", null, options);
    assert.equal(preview.value.status, "planned");
    assert.equal(preview.value.updateCount, 0);
    assert.ok(preview.value.gitSettlementFiles.length > 0);
    assert.ok(preview.value.gitSettlementFiles.every((file) => preview.value.gitWriteSet.includes(file.path)));
    const installed = run(root, "--write", preview.value.installationPlanDigest, options);
    assert.equal(installed.status, 0, `${installed.stderr}\n${installed.stdout}`);
    assert.equal(installed.value.gitOutcome, "committed");
    assert.deepEqual(
      git(["diff-tree", "--no-commit-id", "--name-only", "--no-renames", "-r", "HEAD"]).split("\n").sort(),
      [...preview.value.gitWriteSet].sort(),
    );
    assert.equal(git(["status", "--short"]), "M unrelated.txt");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("commit request reports typed non-git and staged-change outcomes without ignoring Pack files", async () => {
  const nonGit = await mkdtemp(path.join(tmpdir(), "zuz-pack-non-git-"));
  const staged = await mkdtemp(path.join(tmpdir(), "zuz-pack-staged-"));
  try {
    let options = { modules: ["zuz-its"], providers: ["codex"], commit: true };
    let preview = run(nonGit, "--dry-run", null, options);
    let installed = run(nonGit, "--write", preview.value.installationPlanDigest, options);
    assert.equal(installed.status, 0, `${installed.stderr}\n${installed.stdout}`);
    assert.equal(installed.value.gitOutcome, "installed_not_git");

    const git = (gitArgs) => execFileSync("git", gitArgs, { cwd: staged, encoding: "utf8" }).trim();
    git(["init", "-b", "main"]);
    git(["config", "user.name", "Fixture"]);
    git(["config", "user.email", "fixture@example.invalid"]);
    await writeFile(path.join(staged, "staged.txt"), "baseline\n");
    git(["add", "staged.txt"]);
    git(["commit", "-m", "fixture: baseline"]);
    await writeFile(path.join(staged, "staged.txt"), "staged change\n");
    git(["add", "staged.txt"]);
    preview = run(staged, "--dry-run", null, options);
    installed = run(staged, "--write", preview.value.installationPlanDigest, options);
    assert.equal(installed.value.gitOutcome, "installed_commit_required");
    assert.equal(installed.value.gitBlockReason, "git_staged_changes");
    assert.equal(git(["diff", "--cached", "--name-only"]), "staged.txt");
  } finally {
    await rm(nonGit, { recursive: true, force: true });
    await rm(staged, { recursive: true, force: true });
  }
});

test("Pack 2.0.0 lock upgrades to the current candidate and preserves unknown obsolete files", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-update-"));
  try {
    await installOld(root);
    const obsolete = path.join(root, "contracts/task-work-bug/obsolete-v200.txt");
    const obsoleteBefore = await readFile(obsolete);
    const preview = run(root, "--dry-run");
    assert.equal(preview.status, 0, preview.stderr);
    assert.equal(preview.value.status, "planned");
    assert.equal(preview.value.mode, "change-modules");
    assert.equal(preview.value.previousRelease.packVersion, "2.0.0");
    assert.ok(preview.value.updateCount >= 2);
    assert.ok(preview.value.createCount >= 1);
    assert.deepEqual(preview.value.obsoleteManagedFiles.map((file) => file.path), ["contracts/task-work-bug/obsolete-v200.txt"]);
    const updated = run(root, "--write", preview.value.installationPlanDigest);
    assert.equal(updated.status, 0, `${updated.stderr}\n${updated.stdout}`);
    assert.equal(updated.value.status, "updated");
    assert.deepEqual(await readFile(obsolete), obsoleteBefore);
    const lock = JSON.parse(await readFile(path.join(root, ".decal/decal-pack.lock.json"), "utf8"));
    assert.equal(lock.packVersion, sourceDescriptor.packVersion);
    assert.equal(lock.mode, "change-modules");
    assert.equal(lock.installationPlanDigest, preview.value.installationPlanDigest);
    assert.equal(lock.previousRelease.packVersion, "2.0.0");
    assert.equal(lock.previousRelease.packageSha256, sha256(await readFile(oldPackagePath)));
    assert.equal(lock.files.some((file) => file.path === "contracts/task-work-bug/obsolete-v200.txt"), false);
    assert.equal(lock.obsoleteManagedFiles[0].observedState, "managed");
    const repeated = run(root, "--dry-run");
    assert.equal(repeated.value.status, "current");
    assert.deepEqual(repeated.value.obsoleteManagedFiles.map((file) => file.path), ["contracts/task-work-bug/obsolete-v200.txt"]);
    assert.deepEqual(await readFile(obsolete), obsoleteBefore);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("development core installs without ITS contracts or ticket skills", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-core-only-"));
  try {
    const modules = ["development-core"];
    const { preview } = await installSelection(root, modules, ["codex"]);
    assert.deepEqual(preview.value.modules, modules);
    assert.equal(preview.value.plannedFiles.some((file) => file.path.startsWith("contracts/task-work-bug/")), false);
    assert.equal(preview.value.plannedFiles.some((file) => file.path === "skills/decal-task/SKILL.md"), false);
    assert.equal(await readOrAbsent(path.join(root, "contracts/task-work-bug/v10/register-ticket.mjs")), null);
    assert.equal(await readOrAbsent(path.join(root, "skills/decal-task/SKILL.md")), null);
    const lock = JSON.parse(await readFile(path.join(root, ".decal/decal-pack.lock.json"), "utf8"));
    assert.equal(lock.moduleStates.find((module) => module.id === "development-core").status, "installed");
    assert.equal(lock.moduleStates.find((module) => module.id === "zuz-its").status, "removed");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("debug companion installs offline for every provider and modified resources block writes", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-debug-companion-"));
  const options = { modules: ["development-core"], providers: ["codex", "claude", "gemini", "acp"] };
  try {
    await installSelection(root, options.modules, options.providers);
    const prefixes = ["skills", ".claude/skills", ".gemini/skills", ".agents/skills"];
    const expected = await readFile(path.join(root, "docs/skills/resources/decal-debug/REPEATING-WORK.md"));
    assert.equal(sha256(expected), "3b8e0d8420f9bd1c71bfbee4642163fd865ba00e7a4faa4c066dccf25230f685");
    const lockPath = path.join(root, ".decal/decal-pack.lock.json");
    const lockBefore = await readFile(lockPath);
    const lock = JSON.parse(lockBefore.toString("utf8"));
    for (const prefix of prefixes) {
      const entry = await readFile(path.join(root, prefix, "decal-debug/SKILL.md"), "utf8");
      const relative = `${prefix}/decal-debug/REPEATING-WORK.md`;
      const bytes = await readFile(path.join(root, relative));
      assert.deepEqual(bytes, expected, prefix);
      assert.equal(lock.files.find((file) => file.path === relative)?.sha256, sha256(bytes), prefix);
      assert.match(entry, /같은 폴더의 `REPEATING-WORK.md`/u, prefix);
      assert.match(entry, /국소 결함.*관계없는 반복 작업 전수 조사를 요구하지 않습니다/us, prefix);
      assert.match(entry, /코드 수정 전에 `REPEATING-WORK.md`를 반드시 읽고/u, prefix);
      assert.doesNotMatch(entry, /## 반복 작업 부하 게이트/u, prefix);
    }
    assert.equal(run(root, "--dry-run", null, options).value.status, "current");
    const changed = "skills/decal-debug/REPEATING-WORK.md";
    await writeFile(path.join(root, changed), "user customized load guidance\n");
    const preview = run(root, "--dry-run", null, options);
    assert.equal(preview.value.status, "blocked");
    assert.ok(preview.value.conflicts.includes(changed));
    const blocked = run(root, "--write", preview.value.installationPlanDigest, options);
    assert.equal(blocked.status, 2);
    assert.equal(blocked.value.code, "conflict_detected");
    assert.equal(await readFile(path.join(root, changed), "utf8"), "user customized load guidance\n");
    assert.deepEqual(await readFile(lockPath), lockBefore);
    assert.deepEqual(await readFile(path.join(root, ".claude/skills/decal-debug/REPEATING-WORK.md")), expected);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("ITS removal retires pristine tools, preserves records, and reinstall previews adoption", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-its-lifecycle-"));
  const fullModules = ["development-core", "zuz-its"];
  const coreModules = ["development-core"];
  try {
    await installSelection(root, fullModules, ["codex"]);
    await mkdir(path.join(root, "docs/tasks"), { recursive: true });
    await mkdir(path.join(root, "docs/work-items/bugs"), { recursive: true });
    const records = new Map([
      ["docs/tasks/index.md", Buffer.from("# existing task registry\n")],
      ["docs/work-items/bugs/BUG-7.md", Buffer.from("existing bug record: keep byte-for-byte\n")],
    ]);
    for (const [relative, bytes] of records) await writeFile(path.join(root, relative), bytes);
    const managedItsPath = "skills/decal-task/SKILL.md";
    const managedItsBefore = await readFile(path.join(root, managedItsPath));

    const removal = run(root, "--dry-run", null, { modules: coreModules, providers: ["codex"] });
    assert.equal(removal.status, 0, removal.stderr);
    assert.equal(removal.value.status, "planned");
    assert.equal(removal.value.mode, "change-modules");
    assert.ok(removal.value.retireCount > 0);
    assert.ok(removal.value.retirementEntries.some((entry) => entry.path === managedItsPath));
    const removed = run(root, "--write", removal.value.installationPlanDigest, { modules: coreModules, providers: ["codex"] });
    assert.equal(removed.status, 0, `${removed.stderr}\n${removed.stdout}`);
    assert.equal(await readOrAbsent(path.join(root, managedItsPath)), null);
    const retiredItsPath = path.join(root, ".decal/retired/decal-project-pack/zuz-its", managedItsPath);
    assert.deepEqual(await readFile(retiredItsPath), managedItsBefore);
    for (const [relative, bytes] of records) assert.deepEqual(await readFile(path.join(root, relative)), bytes);
    const removedLock = JSON.parse(await readFile(path.join(root, ".decal/decal-pack.lock.json"), "utf8"));
    assert.deepEqual(removedLock.modules, coreModules);
    assert.equal(removedLock.moduleStates.find((module) => module.id === "zuz-its").status, "removed");

    const reinstall = run(root, "--dry-run", null, { modules: fullModules, providers: ["codex"] });
    assert.equal(reinstall.status, 0, reinstall.stderr);
    assert.equal(reinstall.value.status, "planned");
    assert.equal(reinstall.value.adoption.required, true);
    assert.ok(reinstall.value.adoption.preservedPaths.includes("docs/tasks/index.md"));
    assert.ok(reinstall.value.adoption.preservedPaths.includes("docs/work-items/bugs"));
    assert.ok(reinstall.value.restoreCount > 0);
    const restored = run(root, "--write", reinstall.value.installationPlanDigest, { modules: fullModules, providers: ["codex"] });
    assert.equal(restored.status, 0, `${restored.stderr}\n${restored.stdout}`);
    assert.deepEqual(await readFile(path.join(root, managedItsPath)), managedItsBefore);
    assert.equal(await readOrAbsent(retiredItsPath), null);
    for (const [relative, bytes] of records) assert.deepEqual(await readFile(path.join(root, relative)), bytes);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("ITS removal blocks modified managed tools and active ITS journals", async () => {
  for (const scenario of ["modified", "journal"]) {
    const root = await mkdtemp(path.join(tmpdir(), `zuz-pack-its-block-${scenario}-`));
    try {
      await installSelection(root, ["development-core", "zuz-its"], ["codex"]);
      if (scenario === "modified") await writeFile(path.join(root, "skills/decal-task/SKILL.md"), "user modification\n");
      else await writeFile(path.join(root, ".decal/its-ticket-registration-pending-v1.json"), "{}\n");
      const removal = run(root, "--dry-run", null, { modules: ["development-core"], providers: ["codex"] });
      if (scenario === "modified") {
        assert.equal(removal.status, 0);
        assert.equal(removal.value.status, "blocked");
        assert.ok(removal.value.conflicts.includes("skills/decal-task/SKILL.md"));
      } else {
        assert.equal(removal.status, 2);
        assert.equal(removal.value.code, "its_operation_in_progress");
        assert.deepEqual(removal.value.detail, [".decal/its-ticket-registration-pending-v1.json"]);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }
});

test("managed modifications fail closed while selection changes use an explicit module plan", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-modified-"));
  try {
    await installOld(root);
    const changedPath = path.join(root, "skills/decal-task/SKILL.md");
    const comparisonPath = path.join(root, ".claude/skills/decal-task/SKILL.md");
    const comparisonBefore = await readFile(comparisonPath);
    const lockBefore = await readFile(path.join(root, ".decal/decal-pack.lock.json"));
    await writeFile(changedPath, "user modified\n");
    const preview = run(root, "--dry-run");
    assert.equal(preview.value.status, "blocked");
    assert.deepEqual(preview.value.conflicts, ["skills/decal-task/SKILL.md"]);
    assert.equal(preview.value.conflictDetails[0].reason, "managed_file_modified");
    const blocked = run(root, "--write", preview.value.installationPlanDigest);
    assert.equal(blocked.status, 2);
    assert.equal(blocked.value.code, "conflict_detected");
    assert.equal(await readFile(changedPath, "utf8"), "user modified\n");
    assert.deepEqual(await readFile(comparisonPath), comparisonBefore);
    assert.deepEqual(await readFile(path.join(root, ".decal/decal-pack.lock.json")), lockBefore);
    const selection = run(root, "--dry-run", null, { providers: ["codex"] });
    assert.equal(selection.status, 0);
    assert.equal(selection.value.mode, "change-modules");
    assert.equal(selection.value.status, "blocked");
    assert.ok(selection.value.conflicts.includes("skills/decal-task/SKILL.md"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("write rejects a stale installation plan before creating Pack state", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-stale-"));
  try {
    const preview = run(root, "--dry-run");
    const first = preview.value.plannedFiles[0];
    await mkdir(path.dirname(path.join(root, first.path)), { recursive: true });
    const source = packageValue.files.find((file) => file.installTargets.some((target) => target.path === first.path));
    await writeFile(path.join(root, first.path), Buffer.from(source.contentBase64, "base64"));
    const rejected = run(root, "--write", preview.value.installationPlanDigest);
    assert.equal(rejected.status, 2);
    assert.equal(rejected.value.code, "approval_plan_digest_mismatch");
    assert.equal(await readOrAbsent(path.join(root, ".decal/decal-pack.lock.json")), null);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("existing lock must be a plain valid receipt for the same Pack", { skip: process.platform === "win32" }, async () => {
  for (const [label, prepare, code] of [
    ["symlink", async (root) => {
      const external = path.join(root, "external-lock.json");
      await writeFile(external, "{}\n");
      await symlink(external, path.join(root, ".decal/decal-pack.lock.json"));
    }, "symlink_rejected"],
    ["schema", async (root) => writeFile(path.join(root, ".decal/decal-pack.lock.json"), `${JSON.stringify({ schema: "future/v2" })}\n`), "unsupported_installation_lock"],
    ["pack", async (root) => {
      const value = {
        schema: "zuz.decal-pack.installation-lock/v1",
        packId: "other-pack",
        packVersion: "2.0.0",
        sourceRevision: "e".repeat(40),
        manifestSha256: "a".repeat(64),
        modules: ["zuz-its"],
        providers: ["codex", "claude"],
        files: [],
      };
      await writeFile(path.join(root, ".decal/decal-pack.lock.json"), `${JSON.stringify(value)}\n`);
    }, "unsupported_installation_lock"],
  ]) {
    const root = await mkdtemp(path.join(tmpdir(), `zuz-pack-lock-${label}-`));
    try {
      await mkdir(path.join(root, ".decal"), { recursive: true });
      await prepare(root);
      const result = run(root, "--dry-run");
      assert.equal(result.status, 2, label);
      assert.equal(result.value.code, code, label);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }
});

test("update rollback restores every managed file and the previous lock", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-rollback-"));
  try {
    await installOld(root);
    const preview = run(root, "--dry-run");
    assert.ok(preview.value.createCount > 0);
    assert.ok(preview.value.updateCount > 0);
    assert.ok(preview.value.writeSet.includes(".decal/decal-pack.lock.json"));
    const before = new Map();
    for (const relative of preview.value.writeSet) before.set(relative, await readOrAbsent(path.join(root, relative)));
    await assert.rejects(
      installPackage({
        packagePath,
        rootValue: root,
        modules: ["zuz-its"],
        providers: ["codex", "claude"],
        approvedPlanDigest: preview.value.installationPlanDigest,
        testFailAt: "after_all_writes",
      }),
      (error) => error?.code === "injected_failure",
    );
    for (const [relative, bytes] of before) assert.deepEqual(await readOrAbsent(path.join(root, relative)), bytes, relative);
    async function assertNoTransactionResidue(directory) {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const target = path.join(directory, entry.name);
        if (entry.isDirectory()) await assertNoTransactionResidue(target);
        else assert.equal(/\.decal-[^.]+\.(?:tmp|bak)$/u.test(entry.name), false, target);
      }
    }
    await assertNoTransactionResidue(root);
    assert.equal(await readOrAbsent(path.join(root, ".decal/decal-pack.installing.lock")), null);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("ITS-only installs carry mandatory notices for every provider, without core skills", async () => {
  for (const provider of ["codex", "claude", "gemini", "acp"]) {
    const root = await mkdtemp(path.join(tmpdir(), "zuz-pack-notices-"));
    try {
      const options = { modules: ["zuz-its"], providers: [provider] };
      const preview = run(root, "--dry-run", null, options);
      assert.equal(preview.status, 0, preview.stdout);
      assert.deepEqual(preview.value.modules, ["zuz-its"]);
      assert.deepEqual(preview.value.plannedFiles.filter((file) => file.required).map((file) => file.path), [
        "docs/skills/vendor/decal-project-pack/LICENSE", "docs/skills/vendor/decal-project-pack/NOTICE",
      ]);
      assert.equal(preview.value.plannedFiles.some((file) => file.path.includes("decal-build")), false);
      const result = run(root, "--write", preview.value.installationPlanDigest, options);
      assert.equal(result.status, 0, result.stdout);
      const receipt = JSON.parse(await readFile(path.join(root, ".decal/decal-pack.lock.json"), "utf8"));
      for (const name of ["LICENSE", "NOTICE"]) {
        const relative = `docs/skills/vendor/decal-project-pack/${name}`;
        const bytes = await readFile(path.join(root, relative));
        assert.equal(receipt.files.find((file) => file.path === relative)?.sha256, sha256(bytes));
      }
      const notice = path.join(root, "docs/skills/vendor/decal-project-pack/NOTICE");
      await writeFile(notice, "User notice edit\n");
      const conflict = run(root, "--dry-run", null, options);
      assert.ok(conflict.value.conflicts.includes("docs/skills/vendor/decal-project-pack/NOTICE"));
      assert.equal(await readFile(notice, "utf8"), "User notice edit\n");
    } finally { await rm(root, { recursive: true, force: true }); }
  }
});

test("schema 2 rejects missing, expanded and legacy-disguised required-file rules", async () => {
  for (const requiredFiles of [[], ["LICENSE"], ["LICENSE", "NOTICE", "extra.md"]]) {
    const invalid = sealPackage({ ...packageValue, requiredFiles });
    const invalidPath = path.join(fixtureRoot, "invalid-notices.json");
    await writeFile(invalidPath, stableJson(invalid));
    const result = run(fixtureRoot, "--dry-run", null, { packagePath: invalidPath });
    assert.notEqual(result.status, 0);
  }
  const invalidPath = path.join(fixtureRoot, "legacy-notices.json");
  await writeFile(invalidPath, stableJson(sealPackage({ ...packageValue, schemaVersion: 1 })));
  assert.notEqual(run(fixtureRoot, "--dry-run", null, { packagePath: invalidPath }).status, 0);
});

test.after(async () => {
  await rm(fixtureRoot, { recursive: true, force: true });
});

test("tracking policy comes from the verified package and upgrades locked legacy rules", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "zuz-tracking-policy-"));
  try {
    const legacy = structuredClone(packageValue);
    legacy.files = legacy.files.filter(file => !["contracts/its-tracking-policy.md", "contracts/its-entry-guidance.md"].includes(file.sourcePath));
    const legacyPath = path.join(fixtureRoot, "legacy-tracking-policy.json");
    await writeFile(legacyPath, stableJson(sealPackage(legacy)));
    const preview = run(root, "--dry-run", null, { packagePath: legacyPath });
    assert.equal(preview.status, 0, preview.stderr);
    assert.equal(run(root, "--write", preview.value.installationPlanDigest, { packagePath: legacyPath }).status, 0);
    assert.match(await readFile(path.join(root, "AGENTS.md"), "utf8"), /Decal Pack 변경 등록 규칙/u);

    // A different release must install its own bytes, even when the installer checkout differs.
    const next = structuredClone(packageValue);
    const policy = next.files.find(file => file.sourcePath === "contracts/its-entry-guidance.md");
    const body = Buffer.from(`${Buffer.from(policy.contentBase64, "base64")}\n- Package-owned policy fixture.\n`);
    Object.assign(policy, { contentBase64: body.toString("base64"), size: body.length, sha256: sha256(body) });
    const nextPath = path.join(fixtureRoot, "next-tracking-policy.json");
    await writeFile(nextPath, stableJson(sealPackage(next)));
    const update = run(root, "--dry-run", null, { packagePath: nextPath });
    assert.equal(update.status, 0, update.stderr);
    assert.equal(run(root, "--write", update.value.installationPlanDigest, { packagePath: nextPath }).status, 0);
    const installed = await readFile(path.join(root, "contracts/its-entry-guidance.md"), "utf8");
    for (const entry of ["AGENTS.md", "CLAUDE.md"]) {
      const contents = await readFile(path.join(root, entry), "utf8");
      assert.ok(contents.includes(installed.trimEnd()));
      assert.match(contents, /ITS 신규 발급.*별도 승인 없이/);
      assert.ok(contents.includes(`content-sha256: ${sha256(Buffer.from(installed.trimEnd()))}`));
      assert.doesNotMatch(contents, /Decal Pack 변경 등록 규칙/u);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});
