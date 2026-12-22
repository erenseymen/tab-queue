# Tab Queue

Chrome MV3 extension: queues links, keeps tabs it opened under `max`, opens the next link when one closes. No build step, no dependencies.

## Commands

```sh
node test/tests.mjs   # runs background.js + popup.js against a mocked chrome.* API; exits 1 on failure
```

Manual test: `chrome://extensions` → Developer mode → Load unpacked → this folder. Chrome Stable ignores `--load-extension`, so it can't be scripted.

## Architecture

- `background.js`: owns all state in `chrome.storage.local` (`queue`, `active`, `failed`, `max`, `running`).
- `popup.js`: reads storage for display only; changes go through messages `add` / `stop` / `retry`, awaited for a reply.

## Rules / gotchas

- Every storage read-modify-write in background must run inside `serial()`. Writing storage from the popup reintroduces a lost-links race (covered by the "YARIŞ" test).
- `active` entries are `{id, url}`; the URL lets `remap()` re-match tabs on browser restart (tab ids change). `prune()` still accepts v1.0's plain numeric ids.
- A `tabs.create` failure with no open window puts the link back in the queue; otherwise it goes to `failed`.
- `test/harness.mjs` fakes the popup DOM from a fixed list of element ids; add new popup ids there too.
- `.row { display: flex }` overrides the `hidden` attribute; keep the `[hidden]` rule in popup.html.
- Bump `version` in manifest.json for each release.
