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

New consumers copy `examples/bloom-takraw.publisher.json` as a starting point and commit an adapted `bloom-publisher.json` in the game root. The game repository owns its configuration.

Output files (inside the game checkout):

```text
dist/bloom-publisher/itch/                            # staged, unpacked site
dist/bloom-publisher/bloom-takraw-itch-VERSION.zip    # HTML5 artifact
dist/bloom-publisher/bloom-takraw-itch-VERSION.report.json
```

### Historical parity regression

The Publisher CI checks out **BLOOM Takraw before migration** at commit `bf1794ab7afe9e5b7570649485eeec448454a529`, builds the legacy ZIP using `node scripts/build-itch.mjs`, then packages the **same frozen sources** with Publisher. It compares all extracted paths and SHA-256 file hashes. This baseline stays immutable even when the game's `build:itch` script is replaced with Publisher.

The `equal: true` result proves identical extracted file content, **not** rendering, multiplayer, saves, or embedded-browser parity. See [validation checklist](docs/takraw-parity.md).

### Consumer integration (local sibling repositories and Actions)

Keep `bloom-publisher` and each game under the same `projects/` parent. The **game** owns `bloom-publisher.json` and can expose one npm command:

```json
"build:itch": "node ../bloom-publisher/bin/bloom-publisher.mjs build --project . --platform itch"
```

Then `cd projects/bloom-takraw && npm run build:itch` runs locally. For GitHub Actions, checkout the game into `bloom-takraw/` and Publisher into `bloom-publisher/` beneath the same `$GITHUB_WORKSPACE`; running the **same npm script** from `bloom-takraw/` produces the ZIP. Pin the Publisher checkout to a **full commit SHA**. Do not use mutable `main` or `latest` for release builds.

No secret or itch.io account is needed for packaging. Upload remains a separate, explicit release step.

### When the game's version lives in HTML

If a game has no `package.json.version` and displays its authoritative version in its root HTML, use an explicit `versionFrom` setting rather than duplicating the number:

```json
"versionFrom": {"type":"html-id","file":"index.html","id":"product-version"}
```

Publisher reads the trimmed plain-text value of the unique element with that id. Missing, duplicated, or non-plain-text versions fail the build. Existing `package.json.version` consumers (e.g. Takraw) are unchanged.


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

The `BLOOM Takraw itch artifact parity` workflow checks out the frozen pre-migration `byh-playground/bloom-takraw` commit `bf1794ab7afe9e5b7570649485eeec448454a529`, builds both packages on those same sources, compares each extracted file path and SHA-256 hash, and uploads the candidate ZIP for manual QA. It does **not** upload to itch.io or mutate the game repository. The live itch iframe remains a separate manual acceptance gate.

## Status

**Candidate 0.1.0**. Synthetic tests **5/5 passed**. The [BLOOM Takraw artifact parity workflow](https://github.com/byh-playground/bloom-publisher/actions/runs/49084936520) also **passed** on game version `0.31.23`: all **115 extracted paths and SHA-256 content hashes match** the legacy ZIP. The candidate ZIP is available as a workflow artifact for manual QA. **Actual itch.io draft iframe gameplay, persistence, controls, multiplayer and mobile smoke tests remain unverified**. Do not replace the existing live upload until those checks pass.
