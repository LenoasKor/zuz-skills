import { readFile } from "node:fs/promises";
import { portablePath, loadSourceDescriptor, parseAgentMetadata, parsePromptMetadata, sourceRoot, stableJson, walkFiles } from "./pack-lib.mjs";
import { verifyContract } from "../packs/decal-pack/src/contracts/task-work-bug/v11/verify-contract.mjs";

import { verifyContract as verifyBookkeeping } from "../packs/decal-pack/src/contracts/task-work-bug/v12/verify-contract.mjs";

const descriptor = await loadSourceDescriptor();

const failures = [];
try { await (await import("../packs/decal-pack/src/contracts/zuz-its/v5/verify-contract.mjs")).verifyContract(); } catch(error) { failures.push(`exact-time Incident contract: ${error.code ?? error.message}`); }
try { await (await import("../packs/decal-pack/src/contracts/task-work-bug/v16/verify-contract.mjs")).verifyContract(); } catch(error) { failures.push(`canonical Incident registration contract: ${error.code ?? error.message}`); }
try { await (await import("../packs/decal-pack/src/contracts/task-work-bug/v15/verify-contract.mjs")).verifyContract(); } catch(error) { failures.push(`preserving registration contract: ${error.code ?? error.message}`); }
try { await (await import("../packs/decal-pack/src/contracts/task-work-bug/v13/verify-contract.mjs")).verifyContract(); } catch(error) { failures.push(`scoped execution contract: ${error.code ?? error.message}`); }
try { await verifyContract(); } catch (error) { failures.push(`portable settlement contract: ${error.code ?? error.message}`); }
try { await verifyBookkeeping(); } catch(error) { failures.push(`portable bookkeeping contract: ${error.code ?? error.message}`); }
for (const version of ["v22", "v23", "v25", "v26"]) {
  try { await (await import(`../packs/decal-pack/src/contracts/task-work-bug/${version}/verify-contract.mjs`)).verifyContract(); }
  catch (error) { failures.push(`Windows ${version} contract: ${error.code ?? error.message}`); }
}
try { await (await import("../packs/decal-pack/src/contracts/task-work-bug/v24/verify-contract.mjs")).verifyContract(); }
catch (error) { failures.push(`LAN pairing trust v24 contract: ${error.code ?? error.message}`); }
try { await (await import("../packs/decal-pack/src/contracts/task-work-bug/v27/verify-contract.mjs")).verifyContract(); }
catch (error) { failures.push(`Task version policy v27 contract: ${error.code ?? error.message}`); }
try { await (await import("../packs/decal-pack/src/contracts/task-work-bug/v28/verify-contract.mjs")).verifyContract(); }
catch (error) { failures.push(`Work item lifecycle v28 contract: ${error.code ?? error.message}`); }
try { await (await import("../packs/decal-pack/src/contracts/task-work-bug/v29/verify-contract.mjs")).verifyContract(); }
catch (error) { failures.push(`Work item bookkeeping v29 contract: ${error.code ?? error.message}`); }
try { await (await import("../packs/decal-pack/src/contracts/task-work-bug/v30/verify-contract.mjs")).verifyContract(); }
catch (error) { failures.push(`Registration authority policy v30 contract: ${error.code ?? error.message}`); }
const capabilityTable = JSON.parse(await readFile(new URL("../packs/decal-pack/src/contracts/task-work-bug/capabilities.json", import.meta.url), "utf8"));
for (const name of ["register-via-authority", "detect-authority"]) {
  if (capabilityTable.capabilities?.[name]?.contract !== "v24" || capabilityTable.capabilities?.[name]?.platformContracts) failures.push(`${name} must use task-work-bug/v24 on every platform`);
}
if (capabilityTable.capabilities?.["check-task-version-policy"]?.contract !== "v27" || capabilityTable.capabilities?.["check-task-version-policy"]?.platformContracts) failures.push("check-task-version-policy must use task-work-bug/v27 on every platform");
if (capabilityTable.capabilities?.["check-registration-authority-policy"]?.contract !== "v30" || capabilityTable.capabilities?.["check-registration-authority-policy"]?.platformContracts) failures.push("check-registration-authority-policy must use task-work-bug/v30 on every platform");
const semver = /^[0-9]+\.[0-9]+\.[0-9]+$/;
const policy = JSON.parse(await readFile(new URL("../packs/decal-pack/src/project-skill-pack-policy.json", import.meta.url), "utf8"));

if (descriptor.schemaVersion !== 1) failures.push("schemaVersion must be 1");
if (stableJson(descriptor.requiredFiles) !== stableJson(["LICENSE", "NOTICE"])) failures.push("LICENSE and NOTICE must be mandatory shared files");
if (descriptor.packId !== "decal-project-pack") failures.push("packId must preserve the installed decal-project-pack identity");
if (!semver.test(descriptor.packVersion ?? "")) failures.push("packVersion must be SemVer");
if (descriptor.compatibility?.portableContract !== "task-work-bug/v10") failures.push("portable registration contract must use the main-worktree broker");
if (descriptor.compatibility?.portableSettlement !== "task-work-bug/v11") failures.push("portable release-stage lifecycle contract must be explicit");
if (descriptor.executionPolicies?.portableSettlement?.automaticProfileInstallation !== false
    || descriptor.executionPolicies?.portableSettlement?.nativeFallback !== false
    || descriptor.executionPolicies?.portableSettlement?.repositoryEngine !== "preserve-and-delegate") failures.push("portable settlement must preserve profile opt-in and repository/Native authority");
if (descriptor.defaultSelected !== false) failures.push("Pack must never be selected by default");
if (descriptor.publicReleaseBlocked !== (descriptor.firstPartyLicense === "UNLICENSED")) failures.push("public release block must match first-party license state");
if (policy.packId !== descriptor.packId || policy.packVersion !== descriptor.packVersion) failures.push("project skill Pack policy identity must match source descriptor");
if (descriptor.compatibility?.minimumHosts?.decal !== "0.406.0") failures.push("Pack 3 Native parity requires Decal 0.406.0");
if (descriptor.executionPolicies?.repositoryAuthority?.crossProjectAccess !== "explicit-current-user-approval") failures.push("cross-project access must require explicit current-user approval");
if (descriptor.executionPolicies?.repositoryAuthority?.identityProbe !== "root-and-product-identity-only") failures.push("cross-project pre-approval probe must be identity-only");
if (descriptor.executionPolicies?.settlementCommit?.externalHost !== "explicit-settlement-request-authorizes-exact-settlement-commit") failures.push("external settlement must include its exact commit checkpoint");
if (descriptor.executionPolicies?.settlementCommit?.finalizerRequired !== true) failures.push("settlement finalizer must be required");
if (descriptor.executionPolicies?.settlementCommit?.pushIncluded !== false) failures.push("settlement authority must not include push");
if (descriptor.executionPolicies?.taskRegistryInitialization?.mode !== "explicit-only") failures.push("Task registry initialization must be explicit-only");
if (descriptor.executionPolicies?.taskRegistryInitialization?.writer !== "contracts/task-work-bug/initialize-task-registry.mjs") failures.push("Task registry initializer path must be canonical");
if (descriptor.executionPolicies?.taskRegistryInitialization?.summaryRepairWriter !== "contracts/task-work-bug/repair-task-registry-summary.mjs") failures.push("Task registry summary repair path must be canonical");
if (descriptor.executionPolicies?.taskRegistryInitialization?.automaticInstall !== false) failures.push("Pack installation must not initialize a Task registry");
const expectedPackInstallation = {
  schemaVersion: 3,
  modes: ["initial-pack-bootstrap", "update", "change-modules"],
  approvalArgument: "--approved-plan-digest",
  approvalBinding: ["canonical-project-root", "release-and-source-manifest", "selected-modules", "selected-providers", "exact-file-digests", "managed-rule-blocks"],
  existingLock: "plain-v2-module-and-rule-state",
  modifiedFiles: "preserve-and-block-entire-write",
  obsoleteManagedFiles: "retire-pristine-and-preserve-modified",
  managedRuleFiles: "dedicated-marker-preserve-outside-block-and-block-modified",
  gitSettlement: "opt-in-exact-write-set-commit",
  gitBlockedResult: "installation-preserved-and-typed",
  rollbackScope: ["create", "update", "restore", "retire", "installation-lock"],
};
if (stableJson(descriptor.executionPolicies?.packInstallation) !== stableJson(expectedPackInstallation)) failures.push("Pack installation transaction policy must be exact");
if (stableJson(policy.packInstallation) !== stableJson(expectedPackInstallation)) failures.push("project skill Pack installation policy must match source descriptor");
if (policy.minimumCompatible?.["decal-slice-maintenance"] !== "0.8.3") failures.push("external transition commit checkpoint requires current decal-slice-maintenance tracking policy");
if (policy.minimumCompatible?.["decal-debug"] !== "0.3.0") failures.push("scoped recurring-work companion requires decal-debug 0.3.0");

const moduleIds = new Set();
const membership = new Map();
for (const module of descriptor.modules ?? []) {
  if (moduleIds.has(module.id)) failures.push(`duplicate module:${module.id}`);
  moduleIds.add(module.id);
  if (!semver.test(module.version ?? "")) failures.push(`module version must be SemVer:${module.id}`);
  if (module.defaultSelected !== false) failures.push(`module selected by default:${module.id}`);
  if (module.projectInitialization !== false) failures.push(`module initializes project state:${module.id}`);
  for (const skillId of module.skillIds ?? []) {
    const owner = membership.get(skillId);
    if (owner) failures.push(`skill belongs to two modules:${skillId}:${owner}:${module.id}`);
    membership.set(skillId, module.id);
  }
}

const discovered = new Map();
const acceptanceFixtures = new Map();
for (const absolute of await walkFiles()) {
  const relative = portablePath(sourceRoot, absolute);
  if (relative.startsWith("skills/prompts/") && relative.endsWith(".md") && !relative.includes("/resources/")) {
    const metadata = parsePromptMetadata(await readFile(absolute, "utf8"), relative);
    discovered.set(metadata.id, { ...metadata, kind: "prompt", relative });
  }
  if (relative.startsWith("skills/agents/") && relative.endsWith("/SKILL.md")) {
    const metadata = parseAgentMetadata(await readFile(absolute, "utf8"), relative);
    discovered.set(metadata.id, { ...metadata, kind: "agent", relative });
  }
  const acceptanceMatch = relative.match(/^consumer-acceptance\/v1\/([a-z0-9-]+)\.json$/);
  if (acceptanceMatch) {
    const fixture = JSON.parse(await readFile(absolute, "utf8"));
    const id = acceptanceMatch[1];
    if (fixture.schemaVersion !== 1 || fixture.fixtureId !== id || typeof fixture.consumer !== "string") {
      failures.push(`invalid consumer acceptance fixture:${relative}`);
    }
    if (!Array.isArray(fixture.requiredCases) || fixture.requiredCases.length === 0 || fixture.requiredCases.some((item) => typeof item !== "string" || !item)) {
      failures.push(`consumer acceptance cases required:${relative}`);
    }
    if (!fixture.requiredCases.includes("recurring-work-load-is-inventoried-and-event-first-before-code")) {
      failures.push(`recurring-work load acceptance required:${relative}`);
    }
    if (acceptanceFixtures.has(id)) failures.push(`duplicate consumer acceptance fixture:${id}`);
    acceptanceFixtures.set(id, relative);
  }
}

for (const skillId of membership.keys()) if (!discovered.has(skillId)) failures.push(`manifest skill missing:${skillId}`);
for (const skillId of discovered.keys()) if (!membership.has(skillId)) failures.push(`source skill missing module:${skillId}`);

for (const required of ["codex-portable-v1", "claude-portable-v1", "gemini-portable-v1", "acp-portable-v1", "decal-bundled-v1", "primer-embedded-v1", "jig-embedded-v1"]) {
  if (!(descriptor.consumerAcceptance ?? []).includes(required)) failures.push(`missing consumer acceptance:${required}`);
  if (!acceptanceFixtures.has(required)) failures.push(`missing consumer acceptance fixture:${required}`);
}
for (const id of acceptanceFixtures.keys()) if (!(descriptor.consumerAcceptance ?? []).includes(id)) failures.push(`undeclared consumer acceptance fixture:${id}`);

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.log(`Decal Pack source verified: ${discovered.size} skills across ${moduleIds.size} modules.`);
