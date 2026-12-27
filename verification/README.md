# Historical verification of shared-pool-controls v1.1.0

This archive records experiments on [source `57b3f02`](https://github.com/difflabai/shared-pool-controls/tree/57b3f02d18e85149db3c1035431368c4e07a4d8a)
with **near-sdk 5.29.1** and Rust **1.98** for the contracts. The dependency
update released in [#12](https://github.com/difflabai/shared-pool-controls/pull/12)
uses near-sdk 5.30.2. The version string in Cargo.toml alone cannot identify
a verified build. The evidence here applies only to the pinned revision.

The [original project](https://github.com/difflabai/formalver/tree/da343e21d6ba3de9794215e272ab4184b7a3ff82/projects/shared-pool)
and its [CI run](https://github.com/difflabai/formalver/actions/runs/43642798201)
are from formalver [#32](https://github.com/difflabai/formalver/pull/32), stacked
on [#31](https://github.com/difflabai/formalver/pull/31). The archived
[status file](status.toml) has no specification reviewer. Its claims remain
in progress or unverified. Review the [assumptions](strategy.md) and obtain
independent review before relying on a result. A passing replay gives no
approval for deployment.

## Run the local checks

Use a full Git clone, Bash, Python 3.11+ and Cargo. From the repository root,
run the same command as [the replay workflow](../.github/workflows/verification.yml).

```sh
RUSTUP_TOOLCHAIN=1.97.0 ./scripts/verify-snapshot.sh
```

Install that toolchain with `rustup toolchain install 1.97.0 --profile minimal`
first if needed. It is the plain Rust test version in [versions.env](tools/versions.env).
The replay uses only local Git objects and offline Cargo commands. It reads
tracked archive files from the index and refuses unstaged changes to them.

[The runner](../scripts/verify-snapshot.sh) restores the original layout in a
temporary directory. It puts the project under `projects/shared-pool`,
checks out `57b3f02` as `source-mirror`, and restores `tools/` and the archived
[workflow](ci/shared-pool.yml) at their original paths. It compares the complete
project Git tree, including file modes and the mirror gitlink, plus the
archived workflow and tool version files with formalver
`da343e2`. The local adaptation to `tools/scripts/check-pin.sh` accepts the
reconstructed tree in place of `HEAD`. All project files and the Kani
fingerprint stay unchanged. No submodule setup is needed in this repository.

CI runs on changes to the archive, runner or replay workflow. It checks

- source hashes, overflow settings and identity with PR #4 head `6fcbd56`
- the claims catalogue, NEAR test tags, sandbox lockfile and four Cargo workspaces
- the [Kani record](kani/local/) against its original inputs and job matrices,
  including 48 recorded harnesses and [27 mutants without a result](kani/local/not-run.tsv)
- byte-for-byte regeneration of both [trace files](conformance/traces/),
  coverage classes and plain Rust tests of the [Kani harnesses](kani/)

The [Lean](lean/), [TLA+](tla/), [Prolog](prolog/), symbolic Kani,
[NEAR unit](near-tests/) and [sandbox](sandbox/) results remain historical.
This job does not repeat those runs. See the individual layer reports for
bounds and omissions. For an updated SDK or toolchain, review the new Wasm
hashes and repeat affected checks against the proposed build before extending
the claims. Keep any new evidence separate from this archive.
