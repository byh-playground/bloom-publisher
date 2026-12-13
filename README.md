# BLOOM Publisher

**Build and validate platform-specific distribution packages for BLOOM browser games.**

This is a local release tool, not a game runtime. Vendoring dependencies requires network access at build time. **BLOOM GameKit** stays focused on simulation, input, rendering, and networking. Game source and GitHub Pages publishing are unchanged by this tool.

## First target: BLOOM Foot Volleyball → itch.io

The first target is an *independent release package* whose extracted file names and SHA-256 content hashes match the existing `bloom-takraw/scripts/build-itch.mjs` output. ZIP metadata and byte-level hashes may differ because the new archiver creates reproducible timestamps.

### Requirements

- Node.js 22+ (no runtime npm dependencies)
- `bloom-takraw` checkout on your computer
- Internet connection during vendoring (jsDelivr versions are downloaded and verified)

### Build

```sh
# From the bloom-publisher checkout, next to bloom-takraw:
node bin/bloom-publisher.mjs build \
  --project ../bloom-takraw \
  --config bloom-publisher.json \
  --platform itch
```

Copy `examples/bloom-takraw.publisher.json` to `../bloom-takraw/bloom-publisher.json` **before** running the command. No other consumer modification is required.

Output files (inside the game checkout):

```text
dist/bloom-publisher/itch/                            # staged, unpacked site
dist/bloom-publisher/bloom-takraw-itch-VERSION.zip    # HTML5 artifact
dist/bloom-publisher/bloom-takraw-itch-VERSION.report.json
```

### Compare against the current itch builder

```sh
cd ../bloom-takraw
npm run build:itch
cd ../bloom-publisher
node bin/bloom-publisher.mjs compare \
  ../bloom-takraw/dist/bloom-takraw-itch-VERSION.zip \
  ../bloom-takraw/dist/bloom-publisher/bloom-takraw-itch-VERSION.zip
```

`equal: true` means the **file paths and extracted file contents** are identical. It does **not** prove rendering, multiplayer, saves or embedded-browser runtime parity. Browser E2E validation is still required; see [validation checklist](docs/takraw-parity.md).

### Commands

```sh
node bin/bloom-publisher.mjs build --project PATH [--config bloom-publisher.json] [--platform itch]
node bin/bloom-publisher.mjs inspect FILE.zip
node bin/bloom-publisher.mjs compare BEFORE.zip AFTER.zip
npm test
npm run check
```

## Design principles

- No platform code loaded into games at runtime.
- Small JSON configuration in each consumer. No hidden automatic file selection.
- Copy first, vendor locked dependencies, validate, package. Never modify source files.
- Enforce [itch.io HTML5 limits](https://itch.io/docs/creators/html5): root `index.html`, at most 1000 files, 500 MiB total, 200 MiB per file, 240 UTF-8 bytes per file path.
- No automatic publication, credentials, payment integration, or account setup in v0.1.0.
- Support future platforms as separate adapters; don't add premature abstractions.

## Automated parity on GitHub Actions

The `BLOOM Takraw itch artifact parity` workflow checks out `byh-playground/bloom-takraw`, records the resolved game SHA, builds both packages on the same source commit, compares each extracted file path and SHA-256 hash, and uploads the candidate ZIP for manual QA. It does **not** upload to itch.io or mutate the game repository. The live itch iframe remains a separate manual acceptance gate.

## Status

**Candidate 0.1.0**. Synthetic tests **5/5 passed**. The [BLOOM Takraw artifact parity workflow](https://github.com/byh-playground/bloom-publisher/actions/runs/49084936520) also **passed** on game version `0.31.23`: all **115 extracted paths and SHA-256 content hashes match** the legacy ZIP. The candidate ZIP is available as a workflow artifact for manual QA. **Actual itch.io draft iframe gameplay, persistence, controls, multiplayer and mobile smoke tests remain unverified**. Do not replace the existing live upload until those checks pass.
