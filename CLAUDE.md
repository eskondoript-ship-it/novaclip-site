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

### Five checks for every Short (transcript the owner sent, 1 January 2027)

From "Why My Shorts Got Stuck at 1K Views, Then One Hit 113,000". It is one
creator's 38 Shorts, so a method to test and not a promise (he says so
himself). Answer all five with each Short, next to the checklist above.

1. **Could only we have made it?** Real NovaClip screens or our own game world,
   never a clip that thousands of channels can post.
2. **Does the viewer already know the feeling?** Test: a friend hears the idea
   and says "that happened to me".
3. **Is there something for the viewer to do, inside the story?** The like or
   follow does something in the story ("double tap to press Start"), not a bare
   "like and subscribe". Keep it play: never promise something a like cannot do.
4. **Do the first 5 seconds show something wrong, or two things that cannot
   both be true?** The title asks a question. It does not explain the video.
5. **Is a question still open at the end?** Do not answer it. People guess in
   the comments and ask for part two.

Graphics do not save a weak idea. The first batch of 1 January 2027 failed
checks 3 and 5 on all four videos and was remade the same day.

### What the audience wants (ages 13 to 30, researched December 2026)

The owner rejected feature-led ideas ("How to make...", "This is Hype Lab") and
weak comment questions ("Which style is YOURS?"). Start from this instead.
Mostly US surveys; no good data on what Indonesian teens like to watch was
found, so redo the research when it is more than six months old.

- **Funny first.** 67% enjoy comedy and memes, 44% how-to (Attest, 18-27).
- **Friends, hope, lives like mine.** Top three topics for ages 10-24: beating
  the odds, friendships, "people with lives like mine" (UCLA 2026).
- **Stories with one strange rule or a POV** are what broke out in Roblox
  Shorts ("POV: If I was the missing kid", about 130 million views). Use the
  pattern, never the title, characters or plot.
- **Horror is wanted:** 7th most searched word on Roblox, up 24% (Roblox 2026).
- **They reject AI-made content:** 53% of ages 18-24 refuse it (Bain 2026), and
  mind it most in the creative core. Prefer a real human voice and real
  gameplay or screens; offer the owner a script to record. Never hide AI use.
- **Shape:** the situation in the first sentence, spoken and on screen; a new
  shot or line every couple of seconds; escalation; a twist; an ending that
  loops into the start. The product is part of the story, never the subject.
- **Comment question:** one people can argue about or answer with a story from
  their own life, not a choice between our features.
- **Normal marketing videos** (owner, 30 December 2026; replaces the older "no
  videos set in the game" rule). Show what NovaClip does. No cartoons and no
  film scenes.
- **The Roblox channel shows only the Roblox game.** Site screens and the site's
  tools go on the site channel.
