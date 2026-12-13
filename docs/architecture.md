# Architecture

`game repo + bloom-publisher.json` → `copy files` → `vendor fixed dependencies` → `platform adapter validates` → `ZIP + report`.

- `src/core/config.mjs`: consumer config and version (no duplicate platform version).
- `src/core/copy.mjs`: safe allowlisted source copy; symlinks rejected.
- `src/core/vendor.mjs`: traverse jsDelivr import map imports, pin GameKit downloads.
- `src/core/zip.mjs`: local deterministic ZIP32 writer without native dependencies.
- `src/core/inspect-zip.mjs`: integrity-check extracted manifests and compare baseline artifacts.
- `src/platforms/itch.mjs`: itch.io-specific limits and file preconditions.
- `src/build.mjs`: build orchestration; no upload side effects.
- `bin/bloom-publisher.mjs`: CLI.

No platform SDK or packaging module belongs in the GameKit runtime. A game only needs a platform runtime adapter if the platform requires callbacks/SDK behavior while playing, and these remain optional per game.
