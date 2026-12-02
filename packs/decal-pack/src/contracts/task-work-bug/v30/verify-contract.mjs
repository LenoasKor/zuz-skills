#!/usr/bin/env node
import { createHash } from "node:crypto";
import { lstat, readFile, readdir, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const schema = "decal.task-work-bug.fixture-manifest/v30";
const files = ["README.md", "contract.json", "registration-policy.mjs", "verify-contract.mjs"];
function fail(code) { throw Object.assign(new Error(code), { code }); }

async function plain(file) {
  const stat = await lstat(file);
  if (await realpath(file) !== file || !stat.isFile() || stat.nlink !== 1 || stat.size > 64 * 1024) {
    fail("unsafe_contract_path");
  }
  return readFile(file);
}

export async function verifyContract(directory = path.dirname(fileURLToPath(import.meta.url))) {
  if (await realpath(directory) !== directory) fail("unsafe_contract_path");
  const manifest = JSON.parse(await plain(path.join(directory, "manifest.json")));
  if (manifest.schema !== schema || JSON.stringify(Object.keys(manifest.files ?? {}).sort()) !== JSON.stringify(files)) {
    fail("invalid_contract_manifest");
  }
  if (JSON.stringify((await readdir(directory)).sort()) !== JSON.stringify([...files, "manifest.json"].sort())) {
    fail("unexpected_contract_file");
  }
  for (const name of files) {
    const digest = createHash("sha256").update(await plain(path.join(directory, name))).digest("hex");
    if (digest !== manifest.files[name]) fail("contract_digest_mismatch");
  }
  return { status: "accepted", schema, scope: "portable-registration-write-routing", fileCount: files.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 2) fail("usage_error");
    process.stdout.write(`${JSON.stringify(await verifyContract())}\n`);
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ status: "rejected", code: error.code ?? "contract_validation_failed" })}\n`);
    process.exitCode = 2;
  }
}
