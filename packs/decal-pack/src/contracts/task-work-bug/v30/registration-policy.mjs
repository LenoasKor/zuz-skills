// Pure routing decision shared by the portable entry and project adapters.
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";

const policyPath = "config/its-authority.json";
const clientPath = ".decal/its-lan-client.json";
const pendingPath = ".decal/its-lan-client.pending.json";
const schema = "decal.its-authority-policy/v1";

function entry(file) {
  try {
    return lstatSync(file);
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
}

function plainJson(file) {
  const status = entry(file);
  if (!status) return undefined;
  if (!status.isFile()) throw new Error("invalid_file");
  return JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(file)));
}

function sharedPolicy(root) {
  const directory = entry(path.join(root, "config"));
  if (!directory) return undefined;
  if (!directory.isDirectory()) throw new Error("invalid_policy_directory");
  const value = plainJson(path.join(root, policyPath));
  if (value === undefined) return undefined;
  if (!value || Array.isArray(value) || typeof value !== "object"
    || (Object.hasOwn(value, "schema") && value.schema !== schema)
    || typeof value.required !== "boolean"
    || (Object.hasOwn(value, "authority") && (typeof value.authority !== "string" || !value.authority.trim()))) {
    throw new Error("invalid_authority_policy");
  }
  return value;
}

function optionalJson(file) {
  try { return plainJson(file); } catch { return undefined; }
}

function realPath(value) {
  try { return realpathSync(value); } catch { return undefined; }
}

export async function registrationDecision(root, home, resolveRecordRoot, now = Date.now()) {
  try {
    const requestedPolicy = sharedPolicy(root);
    const requestedPairing = entry(path.join(root, clientPath));
    let recordRoot;
    try {
      recordRoot = await resolveRecordRoot(root);
    } catch (error) {
      // Paired clients can hand the request off while their canonical checkout is offline.
      if (requestedPairing) return { route: "delegate", root };
      return { route: "record_root_unavailable", root, code: typeof error?.code === "string" ? error.code : "main_worktree_required" };
    }
    const recordPolicy = recordRoot === root ? requestedPolicy : sharedPolicy(recordRoot);
    const candidates = [...new Set([root, recordRoot])];
    const paired = candidates.find((candidate) => entry(path.join(candidate, clientPath)));
    if (paired) return { route: "delegate", root: paired };
    for (const candidate of candidates) {
      const pending = optionalJson(path.join(candidate, pendingPath));
      if (typeof pending?.expiresAt === "string" && Date.parse(pending.expiresAt) > now) {
        return { route: "pending_pairing", root: candidate };
      }
    }
    const required = [requestedPolicy, recordPolicy].filter((policy) => policy?.required);
    if (required.length === 0) return { route: "local", root };
    const owner = optionalJson(path.join(home, "lan-authority.json"));
    const records = candidates.map(realPath).filter(Boolean);
    const listed = Array.isArray(owner?.projects) && owner.projects.some(
      (project) => typeof project?.root === "string" && records.includes(realPath(project.root)),
    );
    const canIssue = listed && required.every((policy) => !policy.authority || policy.authority === owner.label);
    return { route: canIssue ? "local" : "pairing_required", root };
  } catch {
    return { route: "policy_unavailable", root };
  }
}
