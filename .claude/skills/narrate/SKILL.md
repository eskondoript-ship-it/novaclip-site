---
name: narrate
description: Turn a written script into a narration track using NovaClip's own /tts endpoint, and lay it over a video. Use when a demo, submission or explainer video needs a voice-over and the person does not want to record themselves. Covers splitting a script into takes, calling the worker, assembling the audio against real timecodes, and muxing it onto the picture.
---

# Narrating a video with NovaClip's own voice

NovaClip can read text aloud: `POST /tts` on **novaclip-ai**, which answers
with a WAV. This turns a timed script into a finished narration track and
puts it on the video.

Doing it with NovaClip rather than an outside tool is the point — the
narration on a NovaClip video was made by NovaClip.

## 0. Before anything, check the endpoint is alive

`/tts` answered **400 on every call** from the day it shipped until
2026-11-26, because `generationConfig.audioConfig` is not a field this API
has. The fix is in the repo. **Workers do not deploy from git.** If the
person has not deployed `ai-worker.js` by hand since then, this will fail.

```bash
curl -s -o /tmp/tts-probe.wav -w "%{http_code} %{content_type} %{size_download}\n" \
  -X POST https://novaclip-ai.eskondori-pt.workers.dev/tts \
  -H 'Content-Type: application/json' \
  --data '{"text":"Checking the voice route."}'
```

- `200 audio/wav` and a few thousand bytes — good, carry on.
- `400 ... audioConfig` — not deployed. Say so and stop; do not work around it.
- `429` — out of quota. Images and speech are metered separately from text,
  so text working proves nothing. Say so and stop.

## 1. Write the script against real timecodes, not guesses

Measure the picture first. Never write to an imagined structure:

```bash
ffprobe -v error -show_entries format=duration -of csv=p=0 video.mp4
```

Split the script into one block per section of the video, each with the
timecode it starts at. Budget **about 2.4 words per second** and aim under
that — narration read to the edge of the shot sounds rushed, and the person
reading it is usually not a professional.

## 2. One call per block

`TTS_MAX_TEXT` in `ai-worker.js` is **2000 characters** and the worker
returns 413 past it. Blocks are better than one long take anyway: a block
can be regenerated without redoing the rest.

```bash
curl -s -o block1.wav -X POST https://novaclip-ai.eskondori-pt.workers.dev/tts \
  -H 'Content-Type: application/json' \
  --data '{"text":"...","voice":"Orus"}'
```

Voices the worker accepts, and nothing else: `Orus` (calm, low), `Charon`,
`Zephyr`, `Puck`, `Kore`, `Fenrir`, `Aoede`, `Leda`. An unlisted name is
silently replaced with Orus, so a typo is a wrong voice, not an error.

Rate limit is 20 requests a minute per connection. Seven blocks is fine; a
loop with no pause over thirty is not.

## 3. Check every block before assembling

A block that came back short is a truncated read, and it is easy to miss
once it is buried in a mix.

```bash
for f in block*.wav; do
  printf "%s %s s\n" "$f" "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")"
done
```

Compare each against its word count at ~2.4 words/second. Anything under
half of what you expect was cut off — generate it again.

## 4. Place each block at its timecode

Do not concatenate. Blocks are shorter than their sections, and
concatenating slides every later block out of sync with the picture.
Delay each one to where it belongs and mix:

```bash
ffmpeg -i block1.wav -i block2.wav -i block3.wav -filter_complex \
  "[0]adelay=0|0[a0];[1]adelay=26400|26400[a1];[2]adelay=47300|47300[a2];\
   [a0][a1][a2]amix=inputs=3:normalize=0,alimiter=limit=0.95[out]" \
  -map "[out]" -c:a pcm_s16le narration.wav
```

`adelay` is in **milliseconds, per channel** — `26400|26400` for a stereo
start at 26.4s. `normalize=0` matters: amix lowers every input by default
and the voice comes out faint.

## 5. Mux onto the picture, re-encoding nothing

```bash
ffmpeg -i video.mp4 -i narration.wav -c:v copy -c:a aac -b:a 192k \
  -shortest -movflags +faststart video-narrated.mp4
```

`-c:v copy` leaves the picture untouched. Re-encoding video to add audio
throws away quality for nothing.

## 6. Verify, and actually listen to the numbers

```bash
ffprobe -v error -show_entries stream=codec_type,codec_name,duration \
  -of default=noprint_wrappers=1 video-narrated.mp4
```

Both streams present, durations within a second of each other. Then check
the voice is not silent or clipped:

```bash
ffmpeg -v error -i video-narrated.mp4 -af volumedetect -f null - 2>&1 | grep -E "mean|max"
```

`max_volume` at 0.0 dB means it clipped; below −30 dB mean means it is too
quiet to hear under a demo.

## What to tell the person afterwards

- Which voice was used, so they can ask for a different one.
- That synthetic voices mispronounce names and initialisms — **WCAG**,
  **NovaClip**, **Gemini** are the ones that go wrong here. Tell them to
  listen to the whole thing before it is submitted anywhere.
- That the narration was generated by NovaClip's own speech route, if that
  is a claim they want to make.
