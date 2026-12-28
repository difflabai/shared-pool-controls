#!/usr/bin/env bash
# Compare today's working-tree core with the committed historical trace sets.
# The pinned snapshot and its Kani record remain untouched.
set -euo pipefail
cd "$(dirname "$0")/.."
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
git archive HEAD:verification conformance kani | tar -x -C "$scratch"
ln -s "$PWD" "$scratch/source-mirror"
export CARGO_TARGET_DIR="$scratch/target"

echo "Compatibility test of the local pool-core. No SDK, Wasm or proof claims."
cd "$scratch/conformance"
cargo run --release --locked --offline -- --check traces/core.txt
cargo run --release --locked --offline -- --reads-check traces/reads.txt
python3 -I coverage.py traces/core.txt --quiet
cd "$scratch/kani"
cargo test --release --locked --offline
