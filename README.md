# ReplayRoom

ReplayRoom is a local-first Chrome extension for recording supported web sessions, reviewing their event timeline, replaying the captured DOM state, and preparing a structured debugging report. Recordings are stored in extension-local IndexedDB. There is no account, backend, or telemetry.

## Implemented MVP

- MV3 popup with explicit start/stop controls, active tab eligibility, and quick dashboard access.
- Before a recording starts, the popup discloses the captured page data, local storage behavior, and masking limits, then requires an explicit consent checkbox.
- Tab-scoped recorder injection after the user starts recording. No always-on page access or broad host permission.
- rrweb DOM snapshots and mutations with all supported inputs masked before event persistence; password, email, telephone, payment autocomplete fields, editable content, and elements marked `data-private` or `data-sensitive` are blocked.
- JavaScript exception and unhandled promise rejection capture.
- Local session/event persistence in IndexedDB, batched writes, session listing and deletion, recording interruption handling when a tab closes or Chrome starts again.
- Dashboard session search, replay controls, timestamped event timeline, error navigation, and nearby-event correlation.
- Separate review-before-download exports for the complete replay recording (ReplayRoom JSON) and a structured bug report (JSON). The recording export removes captured script nodes; visible page text can still contain private information, so users should review it before sharing.
- A sample site at `demo/index.html` with navigation, interactions, a controlled error, and an input to verify masking.

## Architecture

The popup and dashboard are React pages built with Vite and Tailwind CSS. The MV3 service worker coordinates tab injection and owns the extension-origin IndexedDB operations. It persists active recording metadata in `chrome.storage.session`, which survives worker suspension but is cleared by a browser restart. A standalone IIFE content recorder bundles rrweb and streams masked event batches over extension messaging. The dashboard uses rrweb's `Replayer` to reconstruct captured page state; it does not execute captured page JavaScript.

## Prerequisites and development

- Node.js 20 or newer and npm.
- Google Chrome 116 or newer.

```sh
npm install
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
```

The production extension is emitted into `dist/`. The build performs strict TypeScript checking, builds the popup/dashboard, and creates standalone recorder and worker bundles at the paths declared in the manifest. The injected recorder bundle escapes non-ASCII characters because Chromium's `scripting.executeScript` rejects Unicode non-characters such as U+FFFE even when the file is valid UTF-8.

## Load in Chrome

1. Run `npm install` and `npm run build` from the project directory.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the project's `dist` folder.
4. Open a normal `http://` or `https://` page. For the included demo, start a local static server from the project root (for example `npx vite --host 127.0.0.1`) and open `/demo/` in Chrome.
5. Use the ReplayRoom extension action, review the recording disclosure, check the consent box, and click **Start recording**. Interact with the page, click **Stop recording**, then choose **Open session dashboard**.
6. Select the session to inspect its events, replay it, review errors, and preview either the full recording JSON or bug report JSON before downloading. The recording export preserves rrweb event data; it is not an MP4 video.

## Permissions and privacy

`activeTab` grants temporary access to the tab after the user clicks the extension action. `scripting` injects the recorder into that tab, `storage` retains transient recording coordination state, and `tabs` reads the selected tab and coordinates recorder messages. ReplayRoom requests no `<all_urls>` host permission. It cannot record Chrome internal pages, the Chrome Web Store, or tabs where Chrome blocks script injection.

Before recording begins, the popup explains that ReplayRoom captures page structure and visible text, supported interactions, page changes, and JavaScript errors; it explains that inputs are masked, ordinary page text can still contain sensitive details, and session data remains local. The user must affirm consent before the Start button is enabled. Inputs are masked by rrweb at recording time, before events are persisted. Passwords, common contact/payment fields, editable regions, and explicitly marked private elements are blocked. Session URLs omit query strings and fragments. Session data is never sent to a remote server. Deleting a session removes its metadata and event rows from IndexedDB.

Review the report preview before export. It contains the recorded page origin, timestamps, browser environment, and relevant captured rrweb events. Reports do not include extension tab IDs. As with any DOM recorder, the page may render personal information as ordinary static text. Avoid recording sensitive pages; add `data-private` or `data-sensitive` to private regions in sites you control. The MVP does not provide arbitrary per-site selector configuration yet.

## Testing

`npm test` runs Vitest unit tests for error correlation and report metadata. Use `demo/index.html` to manually exercise recording, navigation, error capture, replay, recording and bug-report export previews, and input masking. Automated Chrome-extension end-to-end testing is not included in this initial build.

## Known limitations

- Only ordinary HTTP(S) pages accessible to Chrome's tab-scoped injection can be recorded.
- Cross-origin frames, browser-internal pages, Chrome Web Store pages, and sites that block extension injection may be incomplete or unavailable.
- Canvas/WebGL pixels, browser plugins, and some complex embedded applications cannot be faithfully reconstructed.
- Page-owned `blob:` resources cannot be reused in the extension replay frame, so blob-backed images or media may be omitted. Replay also drops captured `crossorigin` attributes to avoid replay-origin CORS failures.
- Replay reconstructs recorded DOM state; timers, network requests, and application JavaScript are not re-executed. Pages whose state depends on unrecorded external services may look different.
- Large sessions are persisted in batches, but the dashboard currently loads a selected session's event list into memory for replay.
- Error capture covers window exceptions and unhandled promise rejections. Console interception and network diagnostics are not implemented.
- Retention controls, storage-quota UX, configurable masking selectors, and automated Playwright extension tests remain future work.
- Tailwind CSS is available in the build setup; most current layout styling is explicit CSS to keep the visual system inspectable.

## Example report shape

The downloaded report is generated from the selected, locally stored session. A small representative shape:

```json
{
  "schemaVersion": 1,
  "product": "ReplayRoom",
  "session": {
    "id": "<generated-session-id>",
    "origin": "http://localhost:5173",
    "status": "complete",
    "eventCount": 42,
    "errorCount": 1
  },
  "events": [
    { "index": 0, "type": 2, "data": { "...": "rrweb initial snapshot" } },
    { "index": 41, "type": 6, "data": { "message": "..." } }
  ]
}
```

The placeholder above documents the schema only; actual exports are created from real captured session events.

## Future work

Storage quota and retention settings, configurable privacy selectors, paginated event reads, Playwright extension tests, browser navigation lifecycle tracking, and more complete error metadata.

