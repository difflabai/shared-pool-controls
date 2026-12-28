# NEAR upgrade review

[PR #11](https://github.com/difflabai/shared-pool-controls/pull/11) changes
both Wasm binaries and the console connector. The owner still needs to decide
which verification layers to repeat and confirm a real testnet submission.
This review records compatibility checks only.

## Compare with the released build

The [#12 release run](https://github.com/difflabai/shared-pool-controls/actions/runs/52161642978)
built `9f82404`. The [candidate run](https://github.com/difflabai/shared-pool-controls/actions/runs/51752743626)
tested #11 at head `2c5bbf4` on GitHub's merge revision `954f74f`.
Both used `--cfg near`. Each passed 98 tests and seven HTTP smoke checks.
The ignored test in each run is the separate gas measurement.

| Build | near-sdk | rustc | Contract bytes | Executor bytes |
|---|---|---|---:|---:|
| #12 | 5.30.2 | 1.98.1 | 379,105 | 229,298 |
| #11 | 5.32.1 | 1.100.1 | 379,240 | 230,659 |

The build manifests report these SHA-256 digests.

| Wasm | #12 | #11 |
|---|---|---|
| `pool_contract` | `96bbb1f210ca7ff51f703c589abb12fe226da98c9f3b5801413c35f1d3583eb0` | `3643a0831819a1a7e6230b02f33bffc0b025e597bbab6f7a17ad93896387f433` |
| `pool_executor` | `64460388d7028e5c6229254d9ac13a67af946bd5556e86aefe1ac7d6e488ac92` | `6f9eb58ac804ba0dab6560fa9e3d253a437cd9062bfef0e7ec827e37558272d7` |

The contract imports the same 18 host functions in both runs. The executor
imports the same 16. CI also checks the exported method names in the actual
Wasm after the sandbox tests. Run these checks in a clean checkout with
the selected Rust toolchain and compare `artifacts/build.json` with the
corresponding run. These values describe specific builds. Record new hashes
for any different build and check the actual deployment separately.

```sh
./scripts/check.sh
./scripts/compare-core.sh
./scripts/sandbox.sh
node scripts/check-exports.cjs
cargo test -p pool-sandbox --locked --test res1 -- --ignored
```

The optional [core comparison](../scripts/compare-core.sh) regenerates the
committed historical traces using the local `pool-core` and exercises the
plain Rust harnesses. This checks the fixture loop changed for Clippy. The
candidate reproduced all 216 traces and 39,627 read requests and passed
33 plain tests. The comparison runs offline and leaves the archive unchanged.

Matching method names cannot establish equivalent behavior. The archived
[formalver evidence](https://github.com/difflabai/formalver/pull/32) targets
`57b3f02` with near-sdk 5.29.1. For the changed SDK, repeat the NEAR shell
tests and sandbox checks with the candidate lockfile, toolchain and Wasm
before making a new verification claim. Preserve the original results.

## Reproduce the offline console check

The candidate uses the same near-connect 0.12.0 commit and integrity digest as
[trust-framework #37](https://github.com/difflabai/trust-framework/pull/37).
The browser test takes a local copy of that asset and verifies its SHA-384
digest against `ui/live.html` before loading it. It intercepts page requests
and supplies an in-memory account fixture and read-only RPC responses.
It checks the preview, submission, dispatch, cancellation, reconciliation,
missing and mismatched code hashes, a policy denial and a declined request.

From the repository root, use Node.js and Playwright with Chromium or WebKit.
The setup downloads test tools and the pinned script to a temporary directory.

```sh
(
  set -eu
  temp=$(mktemp -d)
  trap 'rm -rf "$temp"' EXIT
  npm install --ignore-scripts --no-audit --no-fund --prefix "$temp" playwright@1.62.1
  export NODE_PATH="$temp/node_modules"
  export PLAYWRIGHT_BROWSERS_PATH="$temp/browsers"
  "$temp/node_modules/.bin/playwright" install chromium webkit
  curl --fail --silent --show-error \
    https://cdn.jsdelivr.net/gh/azbang/near-connect@5385297f1ebd21af648c99fa347eac28ba55d462/cdn/hot-connect.iife.js \
    -o "$temp/connector.js"
  node scripts/check-live.cjs "$temp/connector.js" chromium
  node scripts/check-live.cjs "$temp/connector.js" webkit
)
```

The fixture passed in Chromium 153 and WebKit 26.5. This exercises the
connector with synthetic responses. No account signed a transaction.
Keep the real testnet check and the owner's build decision open until both
are documented.
