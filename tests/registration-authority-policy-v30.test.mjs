import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { verifyContract } from "../packs/decal-pack/src/contracts/task-work-bug/v30/verify-contract.mjs";

const source = fileURLToPath(new URL("../packs/decal-pack/src/contracts/task-work-bug/", import.meta.url));
const policyNames = {
  valid: { schema: "decal.its-authority-policy/v1", required: true, authority: "Fixture authority" },
  changedLabel: { required: true, authority: "Different fixture authority" },
};

test("verified stable entry routes by the project policy without issuing numbers", async (t) => {
  assert.equal((await verifyContract()).status, "accepted");
  const temporary = await realpath(await mkdtemp(path.join(tmpdir(), "its-v30-policy-")));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const installed = path.join(temporary, "contracts", "task-work-bug");
  const requested = path.join(temporary, "requested");
  const record = path.join(temporary, "record");
  const home = path.join(temporary, "fixture-device-home");
  const fixtureFile = path.join(temporary, "intent.json");
  await Promise.all([mkdir(installed, { recursive: true }), mkdir(requested), mkdir(record), mkdir(home)]);
  await Promise.all([
    cp(path.join(source, "v30"), path.join(installed, "v30"), { recursive: true }),
    cp(path.join(source, "its-register.mjs"), path.join(installed, "its-register.mjs")),
    writeFile(fixtureFile, JSON.stringify({ kind: "work" })),
  ]);
  const verifier = "console.log(JSON.stringify({ status: 'accepted' }));";
  const capabilities = {};
  for (const [name, contract, entry, body] of [
    ["check-registration-authority-policy", "v30", "registration-policy.mjs"],
    ["resolve-main-authority", "v91", "main-authority.mjs", "export function resolveMainAuthorityRoot() { if (process.env.FIXTURE_OFFLINE) throw Object.assign(new Error('offline'), { code: 'main_worktree_required' }); return { authorityRoot: process.env.FIXTURE_CANONICAL }; }"],
    ["register-ticket", "v92", "register-ticket.mjs", "console.log(JSON.stringify({ status: 'fixture', route: 'local' }));"],
    ["register-via-authority", "v93", "lan-client.mjs", "console.log(JSON.stringify({ status: 'fixture', route: 'delegate', root: process.argv[process.argv.indexOf('--root') + 1] }));"],
  ]) {
    capabilities[name] = { contract, entry };
    if (!body) continue;
    const dir = path.join(installed, contract);
    await mkdir(dir);
    await writeFile(path.join(dir, "verify-contract.mjs"), verifier);
    await writeFile(path.join(dir, entry), body);
  }
  await writeFile(path.join(installed, "capabilities.json"), JSON.stringify({
    schema: "decal.task-work-bug.capabilities/v1", capabilities,
  }));
  const run = ({ offline } = {}) => {
    const result = spawnSync(process.execPath, [
      path.join(installed, "its-register.mjs"),
      "--kind", "ticket", "--root", requested, "--intent", fixtureFile, "--approved-digest", "fixture", "--write",
    ], {
      env: { ...process.env, DECAL_ITS_HOME: home, FIXTURE_CANONICAL: record, ...(offline ? { FIXTURE_OFFLINE: "1" } : {}) },
      encoding: "utf8",
    });
    assert(result.stdout, result.stderr);
    return { status: result.status, ...JSON.parse(result.stdout) };
  };
  const setPolicy = async (root, value) => {
    const location = path.join(root, "config", "its-authority.json");
    await mkdir(path.dirname(location), { recursive: true });
    await writeFile(location, typeof value === "string" ? value : JSON.stringify(value));
    return location;
  };
  const pair = async (root) => {
    await mkdir(path.join(root, ".decal"), { recursive: true });
    await writeFile(path.join(root, ".decal", "its-lan-client.json"), "{}");
  };

  assert.equal(run().route, "local", "standalone local fixture is admitted");
  await setPolicy(record, policyNames.valid);
  const offlineShared = run();
  assert.equal(offlineShared.status, "rejected");
  assert.equal(offlineShared.code, "authority_not_found");
  await writeFile(path.join(home, "lan-authority.json"), JSON.stringify({ label: policyNames.valid.authority, projects: [{ root: record }] }));
  assert.equal(run().route, "local", "verified policy owner keeps its local route");
  await setPolicy(requested, policyNames.changedLabel);
  assert.equal(run().code, "authority_not_found", "both policies must grant this local authority");
  await pair(record);
  assert.equal(run().route, "delegate");
  assert.equal(run().root, record, "a canonical checkout pairing is used");
  const corrupted = await setPolicy(requested, "{");
  assert.equal(run().code, "its_authority_policy_unavailable", "policy parse error remains fail-closed when paired");
  assert.equal(await readFile(corrupted, "utf8"), "{");
  await setPolicy(requested, { schema: "unsupported", required: true });
  assert.equal(run().code, "its_authority_policy_unavailable");
  await setPolicy(requested, policyNames.valid);
  await pair(requested);
  assert.equal(run({ offline: true }).root, requested, "a paired device can delegate when its record checkout is offline");
});
