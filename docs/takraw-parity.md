# First consumer acceptance: BLOOM Foot Volleyball

This is the acceptance checklist for adopting BLOOM Publisher in place of `scripts/build-itch.mjs`.

## Artifact parity (mandatory)

1. Checkout the exact same version/commit of `bloom-takraw` for both builds.
2. Use `npm run build:itch` to produce the baseline zip.
3. Copy `examples/bloom-takraw.publisher.json` to the game checkout as `bloom-publisher.json`.
4. Run the Publisher build command from the README.
5. Run `bloom-publisher compare BASELINE NEW`. Must return `equal: true`.
6. Review any unpinned CDN warnings; pinned GameKit bytes must match `gamekit.lock.json`.
7. Compare source-relative imports and ensure no external CDN requests occur at runtime.

Different archive hashes are allowed, provided the **unpacked content** is byte-identical.

## iframe / gameplay smoke (mandatory before release)

- Launch new artifact from an HTTPS/localhost iframe on a different origin.
- Title screen and match render without JS errors or 404s.
- Navigation, training, match, keyboard input, gamepad/mobile touch as applicable.
- Asset load, audio after gesture, persistence after reload.
- PWA service worker does not register inside the itch embed.
- No cross-origin CDN runtime requests; blocked requests do not cause fatal errors.
- Online friend match / relay check, if offered in the release build.
- Fullscreen and 960×540 viewport without unintended scrolling.
- QA in actual itch.io draft page before public release.

## Rollout

- Keep the old builder intact until both artifact comparison and actual itch draft smoke pass.
- Integrate a single `build:itch` consumer command only after acceptance.
- No auto-upload or page changes without explicit release approval.
