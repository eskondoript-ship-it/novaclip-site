# NovaClip Family Shield

The part of the Family Dashboard that actually blocks. A web page cannot filter
youtube.com — only something running inside the browser can, which is what this
is.

## Install (unpacked, until it is on the Web Store)

There is a page that walks a parent through this without a console:
**`shield.html`** on the site. The steps are the same either way.

1. `chrome://extensions` → turn on **Developer mode**
2. **Load unpacked** → choose this folder
3. The shield opens its own page and asks for a **parent PIN**. Choose one there
4. Open the Family Dashboard, unlock it, and press **Save and send to the
   shield**. It asks for the PIN from step 3

Until step 4, the shield runs the default 10-to-13 settings.

## Who can change the rules

Only `https://novaclip.org` may send settings, and every message has to carry
the PIN, which `background.js` checks against its own salted hash. The fifth
wrong PIN locks it for a minute, and each one after that for longer: 2, 4, 8 and
then 15 minutes, never more. There is no localhost or
preview origin in the manifest on purpose; add one to a private copy to test.

The rules are sealed when a PIN saves them. If something else changes what is
stored, the shield's own page and the dashboard both say so.

**Only a managed child account fully prevents removal.** Somebody with full
control of the computer can remove the extension or change its storage. The
dashboard notices; no extension can prevent it.

## Updating

A shield loaded from a folder never updates by itself. Copy the new files over
the old ones in the same folder and press the round arrow on its card on
`chrome://extensions`. The PIN and the rules stay. Do not load a second copy: it
is a second shield, with its own PIN and rules.

When the version changes, change it in `manifest.json`, in `family-filter.js`
and in `shield-state.js` on the site. `tests/family-server.test.mjs` checks.

## What it does

| | |
|---|---|
| Feeds and search results | matching cards are hidden before they are read |
| A blocked page opened directly | covered, media paused, reason shown |
| A blocked search term | results page covered |
| Sites | youtube.com, tiktok.com, instagram.com, twitch.tv |

## Where it does not work

Phones and tablets, the sites' own apps, other browsers, guest windows and
second profiles, incognito windows unless allowed on the extension's details
page, and videos from these sites shown inside other websites.

## What it does not do

It reads the text a platform puts on screen — titles, channel names,
descriptions, search terms. **It does not watch the video.** A clean title on a
bad video gets through, and nothing that reads text can fix that.

That covers the three ways a child actually reaches bad content — searching for
it, being recommended it, clicking it — and it is worth having. It is not total
protection, and any product claiming otherwise is selling something that does
not exist.

## Privacy

Settings live in `chrome.storage.local`. The blocked-attempt log records the
**category and a count**, never the title or URL — a log of exactly what a child
tried to watch is itself a privacy problem. Nothing is sent to any server; the
extension makes no network requests at all.

## The rules

`family-filter.js` is a byte-for-byte copy of the file the dashboard runs, so
what a parent previews is what the shield does. There is no build step in this
project, so the copy is manual and a test enforces it:

```bash
cp family-filter.js extension/family-filter.js
node --test tests/family-filter.test.mjs
```

The test fails if the two ever differ. They already drifted once, within an hour
of being written.

## Notes for packaging

- `manifest.json` → `externally_connectable.matches` must list the real
  dashboard origin, or pairing silently fails.
- Manifest V3 forbids inline `<script>`. The options page had one and rendered
  empty with only a console warning; that is why `options.js` exists.
- Site selectors in `block.js` are how these four sites lay out cards *today*.
  When one redesigns, that surface stops being hidden — the page-level check is
  the backstop, and the selectors need revisiting.
