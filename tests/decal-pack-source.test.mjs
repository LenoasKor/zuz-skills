import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { repositoryRoot, sha256, stableJson } from "../scripts/pack-lib.mjs";

const sourceDescriptor = JSON.parse(await readFile(join(repositoryRoot, "packs/decal-pack/pack.source.json"), "utf8"));
const artifactRoot = await mkdtemp(join(tmpdir(), "decal-pack-source-build-"));
try {
  await cp(join(repositoryRoot, "scripts"), join(artifactRoot, "scripts"), { recursive: true });
  await cp(join(repositoryRoot, "packs"), join(artifactRoot, "packs"), { recursive: true });
} catch (error) {
  await rm(artifactRoot, { recursive: true, force: true });
  throw error;
}
const artifactPath = (suffix) => join(artifactRoot, `dist/decal-pack-${sourceDescriptor.packVersion}.${suffix}`);

async function withConditionalGuidance(text, source = join(repositoryRoot, "packs/decal-pack/src")) {
  const paths = [...new Set([...text.matchAll(/`(contracts\/its-guides\/[a-z-]+\/[a-z-]+\.md)`/g)].map(match => match[1]))];
  return [text, ...await Promise.all(paths.map(path => readFile(join(source, path), "utf8")))].join("\n");
}

test("source registry is complete and opt-in", () => {
  const output = execFileSync(process.execPath, [join(repositoryRoot, "scripts/verify-decal-pack-source.mjs")], { encoding: "utf8" });
  assert.match(output, /31 skills across 4 modules/);
});

test("first-party source is Apache-2.0 and public release is unblocked", async () => {
  const descriptor = JSON.parse(await readFile(join(repositoryRoot, "packs/decal-pack/pack.source.json"), "utf8"));
  assert.equal(descriptor.packId, "decal-project-pack");
  assert.deepEqual(descriptor.aliases, ["zuz.decal-pack"]);
  assert.equal(descriptor.firstPartyLicense, "Apache-2.0");
  assert.equal(descriptor.publicReleaseBlocked, false);
  assert.match(await readFile(join(repositoryRoot, "LICENSE"), "utf8"), /Apache License\s+Version 2\.0/);
  assert.match(await readFile(join(repositoryRoot, "packs/decal-pack/src/NOTICE"), "utf8"), /Emil Kowalski/);
});

test("stable JSON and digest are deterministic", () => {
  const first = stableJson({ z: [3, 2, 1], a: { y: true, x: null } });
  const second = stableJson({ a: { x: null, y: true }, z: [3, 2, 1] });
  assert.equal(first, second);
  assert.equal(sha256(first), sha256(second));
});

test("legacy Task Work Bug v1 through v6 contract bytes remain pinned", async () => {
  const expectedManifestDigests = {
    v1: "62bcab47e97221ee715725c9981090a4428b1079997ad9124aec890984f9cb67",
    v2: "e7a7a73a079976c0f528629ecbef8a267bad70b1d81a8211aa156d56bb96585c",
    v3: "438c36cede469a65e2e9f239200e485452bdc5111351879198779e5b139e6fc0",
    v4: "2a7a88aa8db122db00eb4c2cbea1e40b2770b6418448ac8c455d5ef5cb77fed4",
    v5: "993f14fbf05591edb4aebd40778b09c1d6f83cae9222183798b575ecf6909983",
    v6: "6d5176a773e03724b36e1be333a533ae223988d56a1f924f43ba0def8529db5e",
  };
  async function collect(directory, prefix = "") {
    const output = [];
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort((left, right) => left.name.localeCompare(right.name))) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      const absolute = join(directory, entry.name);
      const metadata = await lstat(absolute);
      assert.equal(metadata.isSymbolicLink(), false, relative);
      if (entry.isDirectory()) output.push(...await collect(absolute, relative));
      else output.push(relative);
    }
    return output;
  }
  for (const [version, expectedManifestDigest] of Object.entries(expectedManifestDigests)) {
    const contractRoot = join(repositoryRoot, "packs/decal-pack/src/contracts/task-work-bug", version);
    const manifestBytes = await readFile(join(contractRoot, "manifest.json"));
    assert.equal(sha256(manifestBytes), expectedManifestDigest, `${version}/manifest.json`);
    const manifest = JSON.parse(manifestBytes.toString("utf8"));
    assert.deepEqual((await collect(contractRoot)).filter((relative) => relative !== "manifest.json").sort(), Object.keys(manifest.files).sort(), version);
    for (const [relative, expected] of Object.entries(manifest.files)) {
      assert.equal(sha256(await readFile(join(contractRoot, relative))), expected, `${version}/${relative}`);
    }
  }
});

test("the same source revision produces byte-identical Pack artifacts", async () => {
  const revision = "a".repeat(40);
  const args = [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", revision];
  execFileSync(process.execPath, args, { stdio: "pipe" });
  const manifestPath = artifactPath("manifest.json");
  const packagePath = artifactPath("zuz-pack.json");
  const firstManifest = await readFile(manifestPath);
  const firstPackage = await readFile(packagePath);
  execFileSync(process.execPath, args, { stdio: "pipe" });
  assert.deepEqual(await readFile(manifestPath), firstManifest);
  assert.deepEqual(await readFile(packagePath), firstPackage);
});

test("signed manifest binds every consumer acceptance ID to fixture bytes", async () => {
  const revision = "b".repeat(40);
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", revision], { stdio: "pipe" });
  const manifest = JSON.parse(await readFile(artifactPath("manifest.json"), "utf8"));
  assert.deepEqual(
    manifest.consumerAcceptanceFixtures.map((fixture) => fixture.id),
    manifest.consumerAcceptance,
  );
  for (const fixture of manifest.consumerAcceptanceFixtures) {
    assert.match(fixture.sha256, /^[0-9a-f]{64}$/);
    const file = manifest.files.find((candidate) => candidate.sourcePath === fixture.sourcePath);
    assert.ok(file, fixture.id);
    assert.equal(file.sha256, fixture.sha256);
    assert.equal(file.size, fixture.size);
    const fixtureValue = JSON.parse(await readFile(join(repositoryRoot, "packs/decal-pack/src", fixture.sourcePath), "utf8"));
    assert.equal(fixtureValue.requiredCases.some((requiredCase) => requiredCase.includes("registration-v6")), false, fixture.id);
    assert.equal(fixtureValue.requiredCases.some((requiredCase) => requiredCase.includes("ticket-registration-v7")), true, fixture.id);
    assert.equal(fixtureValue.requiredCases.includes("ticket-registration-v7-supports-unambiguous-main-and-master"), true, fixture.id);
    assert.equal(fixtureValue.requiredCases.includes("ticket-registration-v9-issues-unpadded-keys"), true, fixture.id);
    assert.equal(fixtureValue.requiredCases.some((requiredCase) => requiredCase.startsWith("ticket-registration-v10-")), true, fixture.id);
    assert.equal(fixtureValue.requiredCases.includes("zuz-its-v3-resolves-legacy-padded-aliases"), true, fixture.id);
    assert.equal(fixtureValue.requiredCases.includes("pack-installation-plan-is-canonical-digest-approved-and-recomputed"), true, fixture.id);
    assert.equal(fixtureValue.requiredCases.includes("managed-pack-update-preserves-conflicts-and-obsolete-files"), true, fixture.id);
    for (const requiredCase of [
      "pack-modules-have-version-and-digest",
      "development-core-does-not-install-zuz-its",
      "recurring-work-load-is-inventoried-and-event-first-before-code",
      "localized-debugging-preserves-direct-regressions-without-unrelated-load-census",
      "recurring-debugging-requires-digest-bound-offline-companion-before-code",
      "zuz-its-removal-retires-pristine-tools-and-preserves-records",
      "zuz-its-reinstall-previews-existing-record-adoption",
      "active-zuz-its-journal-blocks-removal",
      "general-build-does-not-require-project-release-stage",
      "showcase-release-stage-setting-discovers-capability-before-refusal",
      "pre-development-complete-test-failures-stay-in-active-record",
      "work-bug-reuse-before-new-ticket",
      "external-task-transition-exact-commit-before-next-operation",
    ]) assert.equal(fixtureValue.requiredCases.includes(requiredCase), true, `${fixture.id}: ${requiredCase}`);
  }
});

test("every prompt skill is emitted as an Agent Skill for all portable providers", async () => {
  const revision = "c".repeat(40);
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", revision], { stdio: "pipe" });
  const packageValue = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  const promptSkills = packageValue.skills.filter((skill) => skill.kind === "prompt");
  for (const skill of promptSkills) {
    const generated = packageValue.files.find((file) => file.sourcePath === `generated/skills/${skill.id}/SKILL.md`);
    assert.ok(generated, skill.id);
    assert.deepEqual(generated.installTargets.map((target) => target.provider), ["codex", "claude", "gemini", "acp"]);
    const content = Buffer.from(generated.contentBase64, "base64").toString("utf8");
    assert.match(content, new RegExp(`^---\\nname: ${skill.id}\\ndescription: `));
    assert.match(content, /## Repository authority boundary/);
    assert.match(content, /explicit approval from the current user that names the repository root and allowed operation scope/);
  }
});

test("prompt scalar quotes preserve the complete risk review in every provider projection", async () => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "decal-prompt-scalar-"));
  try {
    await mkdir(join(fixtureRoot, "scripts"));
    for (const name of ["build-decal-pack.mjs", "pack-lib.mjs"]) {
      await cp(join(repositoryRoot, "scripts", name), join(fixtureRoot, "scripts", name));
    }
    await cp(join(repositoryRoot, "packs"), join(fixtureRoot, "packs"), { recursive: true });
    const promptPath = join(fixtureRoot, "packs/decal-pack/src/skills/prompts/risk-review.md");
    const original = await readFile(promptPath, "utf8");
    const originalTemplate = original.split("\n").find((line) => line.startsWith("template: ")).slice("template: ".length);
    const cases = [
      { scalar: originalTemplate, expected: originalTemplate, label: "데칼 위험 중심 리뷰" },
      { scalar: '"검토할 때 \'보호값\'을 유지하세요."', expected: "검토할 때 '보호값'을 유지하세요.", label: '"데칼 위험 중심 리뷰"' },
      { scalar: '\'검토할 때 "보호값"을 유지하세요.\'', expected: '검토할 때 "보호값"을 유지하세요.', label: "'데칼 위험 중심 리뷰'" },
    ];
    for (const [index, fixture] of cases.entries()) {
      const source = original.replace(/^template: .*$/m, () => `template: ${fixture.scalar}`)
        .replace(/^label: .*$/m, () => `label: ${fixture.label}`);
      await writeFile(promptPath, source);
      execFileSync(process.execPath, [join(fixtureRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "f".repeat(40)], { stdio: "pipe" });
      const packageValue = JSON.parse(await readFile(join(fixtureRoot, `dist/decal-pack-${sourceDescriptor.packVersion}.zuz-pack.json`), "utf8"));
      const generated = packageValue.files.find((file) => file.sourcePath === "generated/skills/decal-risk-review/SKILL.md");
      assert.deepEqual(generated.installTargets.map((target) => target.provider), ["codex", "claude", "gemini", "acp"]);
      const content = Buffer.from(generated.contentBase64, "base64").toString("utf8");
      assert.ok(content.includes(`\n\n${fixture.expected}\n\n`), `case ${index}: entire original template survives`);
      assert.ok(content.includes("# 데칼 위험 중심 리뷰\n"), `case ${index}: whole-quoted label remains compatible`);
      if (index === 0) {
        for (const requirement of ["버그·회귀·보안·성능", "파일/위치·발생 조건·영향·근거", "실행하지 못한 검사", "미검증 위험까지 없다고 단정하지 마세요."]) {
          assert.ok(content.includes(requirement), requirement);
        }
      }
    }
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true });
  }
});

test("Pack execution policy binds cross-project approval and settlement commit", async () => {
  const revision = "d".repeat(40);
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", revision], { stdio: "pipe" });
  const packageValue = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  assert.equal(packageValue.compatibility.portableContract, "task-work-bug/v10");
  assert.equal(packageValue.compatibility.portableSettlement, "task-work-bug/v11");
  assert.equal(packageValue.compatibility.portableBookkeeping, "task-work-bug/v29");
  assert.equal(packageValue.executionPolicies.portableBookkeeping.runner, "contracts/task-work-bug/v29/work-item-bookkeeping.mjs");
  assert.ok(packageValue.files.some(file => file.sourcePath === packageValue.executionPolicies.portableBookkeeping.runner));
  assert.equal(packageValue.executionPolicies.portableBookkeeping.resultReporting, "required");
  const settlement = packageValue.executionPolicies.portableSettlement;
  assert.equal(settlement.automaticProfileInstallation, false);
  assert.equal(settlement.nativeFallback, false);
  assert.equal(settlement.repositoryEngine, "preserve-and-delegate");
  assert.equal(settlement.profile, ".decal/settlement-profile.json");
  for (const key of ["manifestValidator", "taskLifecycle", "workItemLifecycle", "standaloneSettlement", "releaseSettlement", "releaseManifestValidator", "finalizer", "recovery"]) {
    assert.ok(packageValue.files.some((file) => file.sourcePath === settlement[key] && file.moduleId === "zuz-its"), key);
  }
  assert.equal(packageValue.compatibility.minimumHosts.decal, "0.406.0");
  assert.ok(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v7/register-task-batch.mjs"));
  assert.ok(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v9/register-ticket.mjs"));
  assert.ok(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v10/register-task-batch.mjs"));
  assert.ok(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v10/register-ticket.mjs"));
  assert.ok(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v11/work-item-lifecycle.mjs"));
  assert.equal(packageValue.executionPolicies.repositoryAuthority.crossProjectAccess, "explicit-current-user-approval");
  assert.deepEqual(packageValue.executionPolicies.repositoryAuthority.approvalBinding, ["repository-root", "operation-scope", "current-task"]);
  assert.equal(packageValue.executionPolicies.settlementCommit.externalHost, "explicit-settlement-request-authorizes-exact-settlement-commit");
  assert.equal(packageValue.executionPolicies.settlementCommit.finalizerRequired, true);
  assert.equal(packageValue.executionPolicies.settlementCommit.pushIncluded, false);
  assert.equal(packageValue.executionPolicies.taskRegistryInitialization.mode, "explicit-only");
  assert.equal(packageValue.executionPolicies.taskRegistryInitialization.writer, "contracts/task-work-bug/initialize-task-registry.mjs");
  assert.equal(packageValue.executionPolicies.taskRegistryInitialization.summaryRepairWriter, "contracts/task-work-bug/repair-task-registry-summary.mjs");
  assert.ok(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/repair-task-registry-summary.mjs"));
  assert.equal(packageValue.executionPolicies.taskRegistryInitialization.automaticInstall, false);
  assert.deepEqual(packageValue.executionPolicies.packInstallation.modes, ["initial-pack-bootstrap", "update", "change-modules"]);
  assert.equal(packageValue.executionPolicies.packInstallation.approvalArgument, "--approved-plan-digest");
  assert.equal(packageValue.executionPolicies.packInstallation.modifiedFiles, "preserve-and-block-entire-write");
  assert.equal(packageValue.executionPolicies.packInstallation.obsoleteManagedFiles, "retire-pristine-and-preserve-modified");
  assert.equal(packageValue.executionPolicies.packInstallation.managedRuleFiles, "dedicated-marker-preserve-outside-block-and-block-modified");
  assert.equal(packageValue.executionPolicies.packInstallation.gitSettlement, "opt-in-exact-write-set-commit");
  assert.equal(packageValue.executionPolicies.packInstallation.gitBlockedResult, "installation-preserved-and-typed");
  assert.deepEqual(packageValue.modules.map(({ id, version }) => ({ id, version })), [
    { id: "development-core", version: "1.3.12" },
    { id: "zuz-its", version: "1.12.1" },
    { id: "design-motion", version: "1.0.2" },
    { id: "decal-maintainer", version: "1.1.6" },
  ]);
  assert.ok(packageValue.modules.every((module) => /^[0-9a-f]{64}$/u.test(module.digest) && module.fileCount > 0));
  const decalAcceptance = JSON.parse(await readFile(join(repositoryRoot, "packs/decal-pack/src/consumer-acceptance/v1/decal-bundled-v1.json"), "utf8"));
  assert.equal(decalAcceptance.requiredCases.includes("decal-native-canonical-branch-parity-requires-0.406.0"), true);
  assert.equal(decalAcceptance.requiredCases.includes("remote-preview-failure-reports-unapplied-and-preserves-macos-local-relaunch"), true);
  const expectedSkillVersions = {
    "decal-task": "1.22.1",
    "decal-work": "1.17.1",
    "decal-bug": "1.17.1",
    "decal-incident": "1.9.1",
    "zuz-its": "1.6.1",
    "decal-slice": "0.4.14",
    "decal-slice-maintenance": "0.8.4",
    "decal-slice-smoke": "0.5.4",
    "decal-commit-ready": "0.10.3",
    "decal-debug": "0.3.0",
  };
  for (const [id, version] of Object.entries(expectedSkillVersions)) {
    assert.equal(packageValue.skills.find((skill) => skill.id === id)?.version, version, id);
  }
  const debugResource = packageValue.files.find((file) => file.sourcePath === "skills/prompts/resources/decal-debug/REPEATING-WORK.md");
  assert.ok(debugResource);
  const gate = Buffer.from(debugResource.contentBase64, "base64").toString("utf8");
  assert.equal(debugResource.sha256, "3b8e0d8420f9bd1c71bfbee4642163fd865ba00e7a4faa4c066dccf25230f685", "entire previous load gate remains byte-identical");
  assert.match(gate, /기존 생산자와 소비자.*누적 부하/us);
  assert.match(gate, /on-demand.*event.*revision.*deadline/us);
  assert.match(gate, /UI·main thread 밖의 background/u);
  assert.match(gate, /single-flight.*dedupe.*coalesce/us);
  assert.match(gate, /idle.*active.*호출 횟수/us);
  assert.deepEqual(debugResource.installTargets.map(({ provider }) => provider), ["shared", "codex", "claude", "gemini", "acp"]);
  for (const sourcePath of ["skills/prompts/debug.md", "generated/skills/decal-debug/SKILL.md"]) {
    const file = packageValue.files.find((candidate) => candidate.sourcePath === sourcePath);
    assert.ok(file);
    const content = await withConditionalGuidance(Buffer.from(file.contentBase64, "base64").toString("utf8"));
    assert.match(content, /국소 결함.*관련 소유 경로/us);
    assert.match(content, /관계없는 반복 작업 전수 조사를 요구하지 않습니다/u);
    assert.match(content, /직접 관련된 반복 경로의 검증은 생략하지 않습니다/u);
    assert.match(content, /코드 수정 전에 `REPEATING-WORK.md`를 반드시 읽고/u);
    assert.match(content, /sha256:3b8e0d8420f9bd1c71bfbee4642163fd865ba00e7a4faa4c066dccf25230f685/u);
    assert.match(content, /필수 파일이 없거나 digest가 다르면.*차단/us);
    assert.doesNotMatch(content, /## 반복 작업 부하 게이트/u, "unconditional main document does not load the full census");
  }
  for (const id of ["decal-task", "decal-work", "decal-bug", "zuz-its"]) {
    const file = packageValue.files.find((candidate) => candidate.sourcePath === `skills/agents/${id}/SKILL.md`);
    const content = await withConditionalGuidance(Buffer.from(file.contentBase64, "base64").toString("utf8"));
    assert.match(content, /earlier than `development_complete`|reaches `development_complete`/u, id);
    assert.match(content, /Do not automatically create a Bug|do not automatically issue another Bug|Do not create a new Bug merely/u, id);
  }
  for (const id of ["decal-build", "decal-deploy", "decaldev-rebuild-relaunch", "decaldev-rebuild-relaunch-worktree"]) {
    const skill = packageValue.skills.find((candidate) => candidate.id === id);
    assert.equal(skill?.kind, "prompt", id);
    const file = packageValue.files.find((candidate) => candidate.sourcePath === skill.sourcePath);
    const content = await withConditionalGuidance(Buffer.from(file.contentBase64, "base64").toString("utf8"));
    assert.doesNotMatch(content, /showcase|쇼케이스/iu, id);
    assert.match(content, /입력이나 중단 조건/u, id);
    assert.doesNotMatch(content, /프로젝트 출시 단계를 먼저 확인/u, id);
    assert.match(content, /누락·null·`unset`.*`pre_live`/us, id);
    assert.match(content, /배포.*권한/us, id);
    if (id === "decaldev-rebuild-relaunch") {
      assert.equal(skill.version, "0.12.5");
      assert.match(content, /표준 스크립트로 직접 빌드·실행합니다/u);
      assert.match(content, /--local-runner-only.*-LocalOnly/u);
      assert.doesNotMatch(content, /config\/decal-build\.json/u);
      assert.match(content, /Remote 정적 preview 적용이 실패하면 경고와 미적용 사실을 보고하되 macOS 로컬 앱 재시작은 계속합니다/u);
      assert.match(content, /실패하면 Remote 미적용을 명시합니다/u);
    } else if (id === "decaldev-rebuild-relaunch-worktree") {
      assert.equal(skill.version, "0.9.0");
      assert.match(content, /Windows 워크트리 테스트 빌드/u);
      assert.match(content, /`manage_backstage`/u);
      assert.match(content, /backstage_register\.mjs/u);
    }
  }
  const buildSkill = packageValue.skills.find((skill) => skill.id === "decal-build");
  const buildFile = packageValue.files.find((file) => file.sourcePath === buildSkill.sourcePath);
  const buildContent = Buffer.from(buildFile.contentBase64, "base64").toString("utf8");
  assert.match(buildContent, /외부 host라는 이유만으로 설정 불가라고 단정하거나 작업을 거부하지/u);
  assert.equal(buildSkill.version, "0.3.5");
  assert.match(buildContent, /일반 빌드는 프로젝트 스크립트로 직접 실행/u);
  assert.match(buildContent, /expectedStage/u);
  assert.match(buildContent, /지원됨.*지원되지 않음.*확인 불가/us);
  assert.match(buildContent, /읽기 전용 reader는 설정 도구가 아닙니다/u);
  assert.match(buildContent, /Decal 앱 데이터 파일을 직접 편집하지/u);
  const packPolicy = JSON.parse(await readFile(join(repositoryRoot, "packs/decal-pack/src/project-skill-pack-policy.json"), "utf8"));
  assert.equal(packPolicy.minimumCompatible["decal-slice-maintenance"], "0.8.4");
  for (const [id, version] of Object.entries({
    "decal-build": "0.3.3",
    "decal-deploy": "0.3.2",
    "decal-debug": "0.3.0",
    "decal-task": "1.22.1",
    "decal-work": "1.17.1",
    "decal-bug": "1.17.1",
    "zuz-its": "1.6.1",
    "decaldev-rebuild-relaunch": "0.9.3",
    "decaldev-rebuild-relaunch-worktree": "0.3.3",
  })) assert.equal(packPolicy.minimumCompatible[id], version, id);

  for (const id of ["decal-task", "decal-work", "decal-bug"]) {
    const file = packageValue.files.find((candidate) => candidate.sourcePath === `skills/agents/${id}/SKILL.md`);
    assert.ok(file, id);
    const content = await withConditionalGuidance(Buffer.from(file.contentBase64, "base64").toString("utf8"));
    assert.match(content, /## Repository authority boundary/);
    assert.match(content, /explicit current-user approval/);
    assert.match(content, /exact settlement write-set/);
    if (id === "decal-task") {
      assert.match(content, /version: "1\.22\.1"/);
      assert.match(content, /v20\/release-settle\.mjs/);
      assert.match(content, /task-work-bug\/its-register\.mjs --kind task/);
      assert.doesNotMatch(content, /task-work-bug\/v10\/register-task-batch\.mjs/);
    }
  }
});

test("commit guidance is preserved in shared and every provider entrypoint", async () => {
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "f".repeat(40)], { stdio: "pipe" });
  const pack = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  const source = await readFile(join(repositoryRoot, "packs/decal-pack/src/skills/prompts/commit-ready.md"), "utf8");
  const shared = pack.files.find((file) => file.sourcePath === "skills/prompts/commit-ready.md");
  const agent = pack.files.find((file) => file.sourcePath === "generated/skills/decal-commit-ready/SKILL.md");
  assert.equal(Buffer.from(shared.contentBase64, "base64").toString("utf8"), source);
  assert.deepEqual(shared.installTargets, [{ provider: "shared", path: "docs/skills/commit-ready.md" }]);
  assert.deepEqual(agent.installTargets.map((target) => target.provider), ["codex", "claude", "gemini", "acp"]);
  const generated = Buffer.from(agent.contentBase64, "base64").toString("utf8");
  const template = source.split("\n").find((line) => line.startsWith("template: ")).slice("template: ".length);
  const body = source.slice(source.indexOf("\n---\n", 4) + 5).trim();
  assert.ok(generated.includes(template), "approval, Native and settlement instructions must be emitted intact");
  assert.ok(generated.includes(body), "human-readable guidance must agree with provider payload");
  assert.equal(agent.sha256, sha256(Buffer.from(agent.contentBase64, "base64")));
});

test("ITS and maintenance entrypoints retain scoped external commit approval for every provider", async () => {
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "f".repeat(40)], { stdio: "pipe" });
  const pack = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  for (const id of ["decal-task", "decal-work", "decal-bug", "decal-incident", "zuz-its"]) {
    const path = `skills/agents/${id}/SKILL.md`;
    const file = pack.files.find((candidate) => candidate.sourcePath === path);
    const bytes = Buffer.from(file.contentBase64, "base64");
    assert.deepEqual(bytes, await readFile(join(repositoryRoot, "packs/decal-pack/src", path)));
    assert.deepEqual(file.installTargets.map((target) => target.provider), ["codex", "claude", "gemini", "acp"]);
    assert.equal(file.sha256, sha256(bytes));
    const content = bytes.toString("utf8");
    assert.match(content, /user or repository automatic policy/);
    assert.match(content, /source revision, exact write-set and authority/);
    assert.match(content, /Never report it as a user click/);
    assert.match(content, /lifecycle completion, Smoke facts, version settlement/);
  }
  for (const id of ["zuz-its", "decal-task", "decal-work", "decal-bug"]) {
    const file = pack.files.find((candidate) => candidate.sourcePath === `skills/agents/${id}/SKILL.md`);
    const content = await withConditionalGuidance(Buffer.from(file.contentBase64, "base64").toString("utf8"));
    assert.match(content, /same-day|same.parent/u, id);
    assert.match(content, /reuse|continue an existing|reuse a matching/iu, id);
    assert.match(content, /source.revision/u, id);
  }
  const task = pack.files.find((candidate) => candidate.sourcePath === "skills/agents/decal-task/SKILL.md");
  assert.match(await withConditionalGuidance(Buffer.from(task.contentBase64, "base64").toString("utf8")), /transition prepared; commit pending/u);
  for (const [id, name] of [["decal-slice", "slice.md"], ["decal-slice-maintenance", "decal-slice-maintenance.md"]]) {
    const shared = pack.files.find((file) => file.sourcePath === `skills/prompts/${name}`);
    const agent = pack.files.find((file) => file.sourcePath === `generated/skills/${id}/SKILL.md`);
    const source = Buffer.from(shared.contentBase64, "base64").toString("utf8");
    const generated = Buffer.from(agent.contentBase64, "base64").toString("utf8");
    const template = source.split("\n").find((line) => line.startsWith("template: ")).slice(10);
    assert.ok(generated.includes(template));
    assert.deepEqual(agent.installTargets.map((target) => target.provider), ["codex", "claude", "gemini", "acp"]);
    assert.match(template, /기존 사전·자동 승인/);
    assert.match(template, /저장소·브랜치·정확한 대상 파일과 변경 내용/);
    assert.doesNotMatch(source, /커밋은 별도 사용자 승인을 요구|외부 커밋은 정확한 경로의 별도 승인을 요구/);
    assert.match(template, /its-register\.mjs/u);
    if (id === "decal-slice-maintenance") assert.match(template, /전이 준비됨 · 커밋 대기/u);
  }
});

test("Pack keeps old contracts and advertises isolated v20 release settlement", async () => {
  const revision = "e".repeat(40);
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", revision], { stdio: "pipe" });
  const packageValue = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  assert.equal(packageValue.packVersion, "3.15.2");
  assert.equal(packageValue.compatibility.portableReleaseSettlement, "task-work-bug/v20");
  assert.equal(packageValue.compatibility.portableIsolatedSettlement, "task-work-bug/v20");
  for (const file of ["transaction.mjs", "drafts.mjs", "finalize.mjs", "task-lifecycle.mjs", "release-settle.mjs", "verify-contract.mjs"]) {
    assert.ok(packageValue.files.some(item => item.sourcePath === `contracts/task-work-bug/v20/${file}`), file);
  }
  for (const file of ["release-settle.mjs", "settle-work-item.mjs", "settlement-mode.mjs", "task-lifecycle.mjs", "verify-contract.mjs"]) {
    assert.ok(packageValue.files.some((item) => item.sourcePath === `contracts/task-work-bug/v17/${file}`), file);
  }
  assert.equal(packageValue.executionPolicies.portableSettlement.settlementMode, "config/its-settlement.json");
  assert.equal(packageValue.executionPolicies.portableSettlement.settlementModeMissing, "per-ticket");
  assert.equal(packageValue.schemaVersion, 2);
  assert.equal(packageValue.compatibility.portablePreservingRegistration, "task-work-bug/v15");
  assert.ok(packageValue.files.some(file => file.sourcePath === "contracts/task-work-bug/v15/registration-lock.mjs"));
  assert.deepEqual(packageValue.requiredFiles, ["LICENSE", "NOTICE"]);
  assert.equal(packageValue.compatibility.portableContract, "task-work-bug/v10");
  assert.equal(packageValue.compatibility.zuzItsContract, "zuz.its/v3");
  assert.equal(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v1/manifest.json"), true);
  assert.equal(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v6/register-task-batch.mjs"), true);
  assert.equal(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v9/register-ticket.mjs"), true);
  assert.equal(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v10/register-task-batch.mjs"), true);
  assert.equal(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v10/register-ticket.mjs"), true);
  assert.equal(packageValue.files.some((file) => file.sourcePath === "contracts/task-work-bug/v11/work-item-lifecycle.mjs"), true);
  assert.equal(packageValue.files.some((file) => file.sourcePath === "contracts/zuz-its/v1/project.mjs"), true);
  assert.equal(packageValue.files.some((file) => file.sourcePath === "contracts/zuz-its/v2/register-incident.mjs"), true);
  assert.equal(packageValue.skills.some((skill) => skill.id === "zuz-its"), true);
  assert.equal(packageValue.skills.some((skill) => skill.id === "decal-incident"), true);
  const itsSkill = packageValue.files.find((file) => file.sourcePath === "skills/agents/zuz-its/SKILL.md");
  assert.ok(itsSkill);
  const itsSource = Buffer.from(itsSkill.contentBase64, "base64").toString("utf8");
  assert.match(itsSource, /Work \/ 소작업: a lightweight but still formally ticketed execution unit/u);
  assert.match(itsSource, /@incident:INC-2/u);
});

test.after(async () => {
  await rm(artifactRoot, { recursive: true, force: true });
});

for (const [id, sourcePath] of [
  ["decal-slice", "skills/prompts/slice.md"],
  ["decal-slice-plan-report", "skills/prompts/decal-slice-plan-report.md"],
]) {
  test(`registration planning authority stays broker-owned for ${id}`, async () => {
    execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "d".repeat(40)], { stdio: "pipe" });
    const packageValue = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
    const generatedPath = `generated/skills/${id}/SKILL.md`;
    const generated = packageValue.files.find((file) => file.sourcePath === generatedPath);
    assert.deepEqual(generated.installTargets.map((target) => target.provider), ["codex", "claude", "gemini", "acp"]);
    for (const path of [sourcePath, generatedPath]) {
      const file = packageValue.files.find((candidate) => candidate.sourcePath === path);
      assert.equal(file.moduleId, "zuz-its", path);
      const content = await withConditionalGuidance(Buffer.from(file.contentBase64, "base64").toString("utf8"));
      assert.doesNotMatch(content, /정확한 3경로 수기 transaction|registry의 다음 전역 번호와 카테고리 순번을 사용해/u, path);
      assert.match(content, /semantic intent/u, path);
      assert.match(content, /contracts\/task-work-bug\/its-register\.mjs/u, path);
      assert.match(content, /유일한 기존 canonical main worktree/u, path);
      assert.match(content, /수기 발급·checkout 전환.*(?:우회하지|중단)/u, path);
      assert.match(content, /전역 번호·Category Index·최종 파일명.*(?:broker만 발급|broker가 발급|capability만 발급|입구만 발급)/u, path);
      if (path === generatedPath) assert.match(content, /explicit approval from the current user/u);
    }
  });
}


test("additive owned-edit and Incident profiles include their exact source bytes without replacing v13 or v3", async () => {
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "b".repeat(40)], { stdio: "pipe" });
  const value = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  assert.equal(value.compatibility.portableScopedExecution, "task-work-bug/v13");
  assert.equal(value.compatibility.zuzItsContract, "zuz.its/v3");
  assert.equal(value.compatibility.portableOwnedTextEdit, "task-work-bug/v14");
  assert.equal(value.compatibility.portableIncidentTransition, "zuz-its/v5");
  assert.deepEqual(value.executionPolicies.scopedExecution, {
    contract: "task-work-bug/v13", waitTtlMs: 300000, correctionLimit: 1,
    nativeFallback: false, publicationState: "candidate", ownedEditContract: "task-work-bug/v14",
  });
  assert.deepEqual(value.executionPolicies.incidentTransition, {
    manifestValidator: "contracts/zuz-its/v5/verify-contract.mjs",
    runner: "contracts/zuz-its/v5/transition-incident.mjs", nativeFallback: false,
  });
  const policy = JSON.parse(await readFile(join(repositoryRoot, "packs/decal-pack/src/project-skill-pack-policy.json"), "utf8"));
  assert.deepEqual(policy.executionPolicies.scopedExecution, value.executionPolicies.scopedExecution);
  assert.deepEqual(policy.executionPolicies.incidentTransition, value.executionPolicies.incidentTransition);
  assert.equal(policy.zuzItsContract, "zuz.its/v3");
  const contracts = [
    ["task-work-bug/v14", ["README.md", "contract.json", "manifest.json", "owned-edit-cli.mjs", "owned-edit.mjs", "verify-contract.mjs"]],
    ["zuz-its/v4", ["README.md", "incident.mjs", "manifest.json", "transition-incident.mjs", "verify-contract.mjs"]],
    ["zuz-its/v5", ["README.md", "incident.mjs", "manifest.json", "transition-incident.mjs", "verify-contract.mjs"]],
  ];
  for (const [contract, names] of contracts) {
    const actual = value.files.filter((file) => file.sourcePath.startsWith(`contracts/${contract}/`));
    assert.deepEqual(actual.map((file) => file.sourcePath.split("/").at(-1)).sort(), names.sort());
    for (const file of actual) {
      const source = await readFile(join(repositoryRoot, "packs/decal-pack/src", file.sourcePath));
      assert.deepEqual(Buffer.from(file.contentBase64, "base64"), source);
      assert.equal(file.sha256, sha256(source));
      assert.equal(file.moduleId, "zuz-its");
      assert.deepEqual(file.installTargets, [{ provider: "shared", path: file.sourcePath }]);
    }
    execFileSync(process.execPath, [join(repositoryRoot, `packs/decal-pack/src/contracts/${contract}/verify-contract.mjs`)], { stdio: "pipe" });
  }
});

test("Incident skill prefers the additive writer and keeps Native and repository engine authority separate", async () => {
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "b".repeat(40)], { stdio: "pipe" });
  const value = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  const file = value.files.find((file) => file.sourcePath === "skills/agents/decal-incident/SKILL.md");
  assert.deepEqual(file.installTargets.map(({ provider }) => provider), ["codex", "claude", "gemini", "acp"]);
  let source = await readFile(join(repositoryRoot, "packs/decal-pack/src", file.sourcePath), "utf8");
  assert.equal(Buffer.from(file.contentBase64, "base64").toString("utf8"), source);
  source = await withConditionalGuidance(source);
  assert.match(source, /prefer.*contracts\/zuz-its\/v5\/transition-incident\.mjs/iu);
  assert.match(source, /Repository lifecycle engines stay canonical/u);
  assert.match(source, /fail-closed/u);
  assert.match(source, /v3.*not.*direct.*fallback/iu);
  assert.match(source, /candidate.*does not.*advertise.*Native/iu);
  assert.match(source, /Decal-owned session.*never.*external.*writer/iu);
});


test("commit guidance requires the approved v14 owned-edit profile without an unsafe v13 fallback", async () => {
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "c".repeat(40)], { stdio: "pipe" });
  const value = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  const sourcePath = "skills/prompts/commit-ready.md";
  const generatedPath = "generated/skills/decal-commit-ready/SKILL.md";
  const source = await readFile(join(repositoryRoot, "packs/decal-pack/src", sourcePath), "utf8");
  const generated = value.files.find((file) => file.sourcePath === generatedPath);
  assert.deepEqual(generated.installTargets.map(({ provider }) => provider), ["codex", "claude", "gemini", "acp"]);
  for (const path of [sourcePath, generatedPath]) {
    const file = value.files.find((candidate) => candidate.sourcePath === path);
    const content = await withConditionalGuidance(Buffer.from(file.contentBase64, "base64").toString("utf8"));
    assert.equal(file.moduleId, "development-core");
    assert.match(content, /명시적으로 승인된.*task-work-bug\/v14.*소유 텍스트 편집 profile/u);
    assert.match(content, /설치된 v14 manifest와 pinned dependency bytes를 검증/u);
    assert.match(content, /구 v13의 owned-edit-cli.*직접 fallback으로 사용하지 않는다/u);
    assert.match(content, /파일 단위 커밋.*Pack 갱신.*요청/u);
    assert.doesNotMatch(content, /portable v13을 채택한 프로젝트에서는/u);
    assert.match(content, /다른 working tree\/staged 변경을 보존/u);
    assert.match(content, /Native 세션은 광고된 Native 경로만 사용/u);
    if (path === sourcePath) assert.equal(content, source);
    else assert.ok(content.includes(source.split("---")[2].trim()), "all four providers retain the exact guidance body");
  }
});


test("actual package routes only Incident registration to v16 and retains v15 plus four-provider safety instructions", async () => {
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "d".repeat(40)], { stdio: "pipe" });
  const value = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  assert.equal(value.compatibility.portablePreservingRegistration, "task-work-bug/v15");
  assert.equal(value.compatibility.portableIncidentRegistration, "task-work-bug/v16");
  const profile = {contract:"task-work-bug/v16",manifestValidator:"contracts/task-work-bug/v16/verify-contract.mjs",runner:"contracts/task-work-bug/v16/register-ticket.mjs",scope:"incident-only",nativeFallback:false,consumer:"zuz-its/v5"};
  assert.deepEqual(value.executionPolicies.incidentRegistration,profile);
  const policy=JSON.parse(await readFile(join(repositoryRoot,"packs/decal-pack/src/project-skill-pack-policy.json"),"utf8"));assert.deepEqual(policy.executionPolicies.incidentRegistration,profile);assert.equal(policy.minimumCompatible["decal-incident"],"1.9.1");
  const files=value.files.filter(f=>f.sourcePath.startsWith("contracts/task-work-bug/v16/"));assert.equal(files.length,6);
  for(const f of files){assert.equal(f.moduleId,"zuz-its");assert.deepEqual(Buffer.from(f.contentBase64,"base64"),await readFile(join(repositoryRoot,"packs/decal-pack/src",f.sourcePath)));}
  const incident=value.files.find(f=>f.sourcePath==="skills/agents/decal-incident/SKILL.md");assert.deepEqual(incident.installTargets.map(t=>t.provider),["codex","claude","gemini","acp"]);const raw=Buffer.from(incident.contentBase64,"base64").toString("utf8");assert.equal(raw,await readFile(join(repositoryRoot,"packs/decal-pack/src",incident.sourcePath),"utf8"));const content=await withConditionalGuidance(raw);assert.match(content,/v15 remains.*Task\/Work\/Bug only/u);assert.match(content,/neither v15 nor v10 Incident output is a direct fallback/u);assert.match(content,/actual v5 consumer before any write/u);assert.match(content,/installed tracking policy covers the official writer’s single local registration commit/u);assert.match(content,/Respect explicit restrictions and Host denials/u);assert.match(content,/not evidence of a human click or a new permission grant/u);
  for(const id of ["decal-task","decal-work","decal-bug"]){const f=value.files.find(f=>f.sourcePath===`skills/agents/${id}/SKILL.md`);const text=Buffer.from(f.contentBase64,"base64").toString("utf8");assert.match(text,/Capability-resolved registration/u);assert.match(text,/never falls back to an older contract/u);}
});


test("release guide operational registration commands match the adopted execution profiles and installed payload", async () => {
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "d".repeat(40)], { stdio: "pipe" });
  const value = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  const policy = JSON.parse(await readFile(join(repositoryRoot, "packs/decal-pack/src/project-skill-pack-policy.json"), "utf8"));
  const guide = await readFile(join(repositoryRoot, "docs/decal-pack-release-guide.md"), "utf8");
  const section = guide.split("## 10. worktree와 ITS 발급 안전 규칙")[1].split("## ")[0];
  const commands = Object.fromEntries([...section.matchAll(/^- (Task|Work·Bug|Incident) 등록: `([^`]+)`$/gmu)].map(m => [m[1],m[2]]));
  const preserving = policy.executionPolicies.preservingRegistration.contract;
  assert.deepEqual(commands, {
    Task: `contracts/${preserving}/register-task-batch.mjs`,
    "Work·Bug": `contracts/${preserving}/register-ticket.mjs`,
    Incident: policy.executionPolicies.incidentRegistration.runner,
  });
  assert.deepEqual(policy.executionPolicies.preservingRegistration, value.executionPolicies.preservingRegistration);
  assert.deepEqual(policy.executionPolicies.incidentRegistration, value.executionPolicies.incidentRegistration);
  for (const command of Object.values(commands)) {
    const file = value.files.find(f => f.sourcePath === command);
    assert.ok(file, `operational command must be installed: ${command}`);
    assert.equal(file.moduleId,"zuz-its");
    assert.deepEqual(file.installTargets,[{provider:"shared",path:command}]);
    assert.deepEqual(Buffer.from(file.contentBase64,"base64"),await readFile(join(repositoryRoot,"packs/decal-pack/src",command)));
  }
  assert.match(section,/저장소 공식 등록 엔진.*우선/u);
  assert.match(section,/명시 채택 profile.*manifest·dependency 검증/u);
});


test("WORK-209 meaningful units and cause-local holds are preserved in all provider projections", async () => {
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "9".repeat(40)], { stdio: "pipe" });
  const pack = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  const content = (p) => Buffer.from(pack.files.find((f) => f.sourcePath === p).contentBase64, "base64").toString("utf8");
  for (const [name, id] of [["slice", "decal-slice"], ["commit-ready", "decal-commit-ready"]]) {
    const shared = content(`skills/prompts/${name}.md`);
    const generated = content(`generated/skills/${id}/SKILL.md`);
    assert.ok(generated.includes(shared.split("\n").find((line) => line.startsWith("template: ")).slice(10)));
    const file = pack.files.find((f) => f.sourcePath === `generated/skills/${id}/SKILL.md`);
    assert.deepEqual(file.installTargets.map((target) => target.provider), ["codex", "claude", "gemini", "acp"]);
    for (const source of [shared, generated]) {
      assert.match(source, /저장소·브랜치·정확한 대상 파일과 변경 내용/);
      assert.match(source, /DECAL_SESSION_ID/);
      assert.match(source, /Native|네이티브/);
      if (name === "slice") {
        assert.doesNotMatch(source, /30분/);
        assert.match(source, /필요한 결합 변경은 묶/);
        assert.match(source, /단계 추가만으로 새 ID를 만들지/);
        assert.match(source, /기존 Work를 재사용/);
      } else {
        assert.match(source, /git commit --only -- <paths>/);
        assert.doesNotMatch(source, /중단해 사용자 지시를 기다리세요/);
        assert.match(source, /권한 거절·결과 불명 쓰기는 보류/);
        assert.match(source, /임의 재시도·우회하지/);
        assert.match(source, /해당 동작과 종속 단계만 보류하고 독립 승인 작업은 계속/);
        assert.match(source, /host가 사용자 입력을 명시 요구하면 그 동작은 입력을 기다리/);
        assert.doesNotMatch(source, /scripts\/read_agent_rules\.mjs/, "portable prompt must not require a Decal-only loader");
      }
    }
  }
  for (const fixture of pack.consumerAcceptanceFixtures) {
    const value = JSON.parse(content(fixture.sourcePath));
    assert.ok(value.requiredCases.includes("meaningful-result-units-reuse-work-without-time-boxed-ticket-splitting"));
    assert.ok(value.requiredCases.includes("cause-local-recovery-preserves-authority-and-uncertain-write-holds"));
  }
});

test("Pack 3.9.0 ships the capability entry, the multi-device authority contracts and number-free registration skills", async () => {
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "f".repeat(40)], { stdio: "pipe" });
  const packageValue = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  assert.equal(packageValue.compatibility.portableCapabilityEntry, "task-work-bug/its-register.mjs");
  assert.equal(packageValue.compatibility.portableMultiDeviceRegistration, "task-work-bug/v24");
  assert.deepEqual(packageValue.compatibility.platformOverrides, {win32: {
    portableOwnedTextEdit: "task-work-bug/v22",
    portablePreservingRegistration: "task-work-bug/v25",
    portableIncidentRegistration: "task-work-bug/v26"
  }});
  assert.equal(packageValue.compatibility.portableMultiDeviceManualAuthority, "task-work-bug/v18");
  assert.equal(packageValue.executionPolicies.capabilityResolution.fallback, "none");
  assert.equal(packageValue.executionPolicies.capabilityResolution.unlistedContracts, "never executed");
  assert.equal(packageValue.executionPolicies.multiDeviceAuthority.pairedProjectWithoutAuthority, "stop-never-register-locally");
  assert.equal(packageValue.compatibility.portableIssuancePolicy, "task-work-bug/v30");
  assert.equal(packageValue.executionPolicies.capabilityResolution.authorityPolicyCapability, "check-registration-authority-policy");
  assert.equal(packageValue.compatibility.portableUnpairedDeviceGuard, "task-work-bug/its-register.mjs");
  assert.equal(packageValue.executionPolicies.capabilityResolution.guardCapability, "detect-authority");
  assert.equal(packageValue.compatibility.portableTaskVersionPolicy, "task-work-bug/v27");
  assert.equal(packageValue.compatibility.portableWorkItemLifecycle, "task-work-bug/v28");
  assert.equal(packageValue.executionPolicies.capabilityResolution.taskVersionPolicyCapability, "check-task-version-policy");
  for (const sourcePath of [
    "contracts/task-work-bug/its-register.mjs", "contracts/task-work-bug/capabilities.json",
    "contracts/task-work-bug/v18/authority-server.mjs", "contracts/task-work-bug/v18/manifest.json",
    "contracts/task-work-bug/v22/private-storage.mjs", "contracts/task-work-bug/v22/manifest.json",
    "contracts/task-work-bug/v23/authority-storage.mjs", "contracts/task-work-bug/v23/manifest.json",
    "contracts/task-work-bug/v24/authority-storage.mjs", "contracts/task-work-bug/v24/lan-client.mjs", "contracts/task-work-bug/v24/lan-discovery.mjs", "contracts/task-work-bug/v24/manifest.json",
    "contracts/task-work-bug/v19/lan-authority.mjs", "contracts/task-work-bug/v19/lan-client.mjs", "contracts/task-work-bug/v19/manifest.json",
    "contracts/task-work-bug/v27/task-version-policy.mjs", "contracts/task-work-bug/v27/manifest.json",
  ]) assert.ok(packageValue.files.some((file) => file.sourcePath === sourcePath), sourcePath);
  // The registration guidance of the skills names capabilities and the stable entry, never a numbered contract.
  for (const skill of ["decal-task", "decal-work", "decal-bug", "decal-incident"]) {
    const text = await readFile(join(artifactRoot, `packs/decal-pack/src/skills/agents/${skill}/SKILL.md`), "utf8");
    assert.doesNotMatch(text, /contracts\/task-work-bug\/v\d+\/register-/u, `${skill} still names a numbered registration contract`);
    assert.match(text, /contracts\/task-work-bug\/its-register\.mjs/u, `${skill} must point at the stable entry`);
  }
});


test("generated hygiene has no global numeric legacy exemption", async () => {
  execFileSync(process.execPath, [join(artifactRoot, "scripts/build-decal-pack.mjs"), "--source-revision", "f".repeat(40)], { stdio: "pipe" });
  const pack = JSON.parse(await readFile(artifactPath("zuz-pack.json"), "utf8"));
  for (const sourcePath of ["skills/prompts/decal-slice-hygiene.md", "generated/skills/decal-slice-hygiene/SKILL.md"]) {
    const file = pack.files.find(file => file.sourcePath === sourcePath);
    const text = Buffer.from(file.contentBase64, "base64").toString("utf8");
    assert.doesNotMatch(text, /Slice\s*(340|341)/);
    assert.match(text, /현재 형식의 Task 1도 현행 Category·Category Index 규약을 검사/);
    assert.match(text, /이전 형식 여부가 불명확하면.*확인 필요/);
  }
});
