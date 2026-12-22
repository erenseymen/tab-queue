# Tab Queue

A Chrome (Manifest V3) extension that queues links and keeps the number of tabs it opens under a limit: paste links, set a max, and each time you close one of its tabs the next link in the queue opens.

## Install

1. Open `chrome://extensions` and enable Developer mode.
2. Click "Load unpacked" and select this folder.

## Tests

The tests run `background.js` and `popup.js` against a mocked `chrome.*` API in Node:

```sh
node test/tests.mjs
```
