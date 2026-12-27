#!/usr/bin/env bash
# Replay historical evidence in its original layout, isolated from today's contracts.
set -euo pipefail
cd "$(dirname "$0")/.."
repo=$PWD
pin=57b3f02d18e85149db3c1035431368c4e07a4d8a
# formalver da343e21d6ba3de9794215e272ab4184b7a3ff82:projects/shared-pool
project_tree=b3896c888bbfe1c254bfdcc96341e14b81e45d08
matrix_blob=a414f1c24a14803d8e016d0b1b32dfae2c2f1adb
versions_blob=88f2bdadb48178fae391c625f6017b14380f807b
if ! git cat-file -e "$pin^{commit}" || ! git cat-file -e '6fcbd566e9b335fa2011272a897bd4beb7e6969b^{commit}'; then
  echo "Historical commits missing. Use a full clone for the v1.1.0 replay." >&2
  exit 1
fi
if ! git diff --quiet -- verification; then
  echo "Stage or revert unstaged verification changes before checking the index." >&2
  exit 1
fi

scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
git ls-files -z -- verification | git checkout-index --prefix="$scratch/" --stdin -z
cd "$scratch"
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
unset STATUS_TOML KANI_RECORD_ROOT KANI_RECORD_DIR KANI_RECORD_WORKFLOW KANI_RESULTS_MD
project=projects/shared-pool
mkdir -p projects .github
mv verification "$project"
mv "$project"/{README.md,tools} .
mv "$project"/ci .github/workflows

# A real detached checkout supplies the gitlink. No edits to the source repo,
# no network, and no synthetic commit or changes to the recorded fingerprint.
git init --quiet
git clone --quiet --shared --no-checkout "$repo" "$project/source-mirror"
git -C "$project/source-mirror" checkout --quiet --detach "$pin"
git add --force --no-warn-embedded-repo .github tools projects
tree=$(git write-tree)
if [[ $(git rev-parse "$tree:$project") != "$project_tree" ||
      $(git rev-parse "$tree:.github/workflows/shared-pool.yml") != "$matrix_blob" ||
      $(git rev-parse "$tree:tools/versions.env") != "$versions_blob" ]]; then
  echo "Historical project differs from the formalver snapshot at da343e2." >&2
  exit 1
fi

echo "Historical v1.1.0 only ($pin), near-sdk 5.29.1"
tools/scripts/check-pin.sh shared-pool "$tree"
tools/scripts/check-status.sh shared-pool
KANI_RECORD_REV="$tree" python3 -I tools/scripts/check-kani-record.py
python3 -I "$project/near-tests/check-tags.py"
python3 -I "$project/sandbox/scripts/check-lock.py"

cd "$project"
for package in conformance kani near-tests sandbox; do
  cargo metadata --manifest-path "$package/Cargo.toml" --format-version 1 --no-deps --locked --offline > /dev/null
done
(
  cd conformance
  cargo run --release --locked --offline -- --check traces/core.txt
  cargo run --release --locked --offline -- --reads-check traces/reads.txt
  python3 -I coverage.py traces/core.txt --quiet
)
# Exercise the plain Rust tests only. No model checker runs in this job.
cargo test --manifest-path kani/Cargo.toml --release --locked --offline
