"use strict";
// Check the method names in the compiled Wasm, including SDK-generated entry
// points. Inspect the modules without instantiating or invoking either one.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const methods = {
  pool_contract: [
    "cancel", "contract_source_metadata", "dispatch", "get_commitments",
    "get_pool", "new", "observe", "on_result", "preview", "reconcile",
    "set_paused", "settle", "submit",
  ],
  pool_executor: [
    "confirm_not_executed", "contract_source_metadata", "execute", "finish",
    "get_jobs", "new", "on_settled", "set_mode", "status",
  ],
};
for (const [contract, expected] of Object.entries(methods)) {
  const file = join(__dirname, "../target/wasm32-unknown-unknown/release", contract + ".wasm");
  const binary = new WebAssembly.Module(readFileSync(file));
  const exported = WebAssembly.Module.exports(binary)
    .filter(entry => entry.kind === "function").map(entry => entry.name).sort();
  assert.deepEqual(exported, expected, contract + " changed its callable method names");
  console.log(contract, exported.length, "method names match the expected interface");
}
