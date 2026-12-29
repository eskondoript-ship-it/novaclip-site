# Working on NovaClip and NovaTools

Standing instructions for this repo. They came from the person who owns it, so
follow them rather than a general default.

## Always list the files you changed

Every reply that touches code ends with the files that changed and one line on
why each one changed. Not a summary of the work — the actual paths, so they can
be copied into the repo without hunting through prose for them.

Say plainly when a file is **new** (it will not exist on the server yet) and
when two files have to go together (`nova.js` and `editor.html` did once, and
pasting one without the other broke the editor's buttons).

## Check what is already in the repo before changing it

`git fetch origin main` and diff first. The live site is edited by hand between
sessions, so what is on disk here is not automatically what is deployed.

## Delivery

Pushing is refused — the GitHub App has Contents: Read only, on git and the REST
API alike. Everything ships through the artifact, which is rebuilt with
`scratchpad/build.js`. Binary files cannot go in it; they get their own page of
download links.

## Never put a key in a file that ships to a browser

Anything in this repo is public. API keys belong on the Cloudflare Worker
(`ai-worker.js`), read from an environment secret. This has come up twice.

## Two workers, and they are not interchangeable

- `ai-worker.js` — talks to Gemini, needs the `GEMINI_API_KEY` secret
- `leaderboard-worker.js` — accounts and scores, needs the `DB` KV binding

Deploying the second one at the first one's address is what made every AI
feature answer 500.

## Before making any video, go through this checklist

The owner asked for this on every video, for both channels. Do it before the
script is written, and show the answers in the reply with the video.

1. **Why would someone watch?** Start from the viewer, not from the feature.
   It must entertain, inform, make them curious or solve a problem.
2. **One-sentence test.** The idea fits in one sentence, is understood at once
   and puts a question in the viewer's head ("I made every mob 100x stronger",
   not "Playing Minecraft with mods"). If it fails, change the idea. Editing
   cannot save a boring idea, so spend more time here than on polish.
3. **Research.** Look at what works, outside this niche too. Borrow the
   structure (clear goal, progress, not knowing how it ends), never the content.
4. **Title and thumbnail or first frame before the script.** Keep them simple.
5. **The opening shows, it does not explain.** Premise, stakes and why it
   matters come straight away. A Short has about 2 seconds for this, a long
   video 30. Every second gives a new reason to stay.
6. **Script moment by moment**, with progress and an ending worth waiting for.
7. **One experiment per video.** Name one weakness of the last video and fix it
   in this one. Ask the owner for the YouTube numbers (viewed vs swiped away,
   average time watched) and use them. Never invent them.
8. **No tricks.** No magic hashtags or upload times. Judge by interest, clicks
   and whether viewers were satisfied.

Still true for every video: music, a title and a description, and only claims
the site or game really delivers.
