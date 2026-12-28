# Experimental Uncertainty Cascade Analyzer (UCA v4.0)

A panel in Hype Lab that follows the questions a video opens and checks each
one gets answered. It reports promises that are not kept, questions left
hanging, confusing parts, too much open at once, and repetition, each with its
time in the video.

## What may and may not be said about it

**May be said:** "The scores are worked out by a published formula in code, the
same way every time, and the formula is covered by tests."

**May not be said:** that it is proven science, that it predicts views or watch
time, that it measures dopamine or attention, or that it is the first of its
kind. Nobody has tested the model against real viewers. NovaClip holds no
viewing data, so the part that would estimate when people stop watching is
switched off and nothing on screen is a retention figure. Every result is
labelled **uncalibrated theoretical score**.

## The three files

| File | Job |
|---|---|
| `uca-core.js` | The maths. No AI, no network, no clock, no randomness. Version `uca-core-4.0.0`. |
| `hype-uca.js` | The panel: takes the title and the words, shows what will be sent, asks the AI for a table, hands the table to the maths, draws the result. English and Indonesian. |
| `hype.html` | Holds the panel (`#stepUca`) and loads the two files after `hype.js`. |

`uca-core.js` must load before `hype-uca.js`. The AI button Hype Lab already
had (words from four frames) is unchanged.

## Who does what

The AI reads the words and fills in a table: which questions, where raised,
where answered, with scores from 0 to 1. It does no sums. `uca-core.js` checks
every field of that table and refuses it with a reason if anything is out of
range, missing an id, or circular. Then it does all the sums. Text from the AI
is cut to 300 characters and only ever shown as text.

## The equations

For segment *k* and question *i*, every score in [0, 1]:

```
g = e·a·s·n                           how strongly the segment raises the question
b = u' + (1 − u')·g                   activation before any answer   (u' = previous u)
u = (1 − c)·b·exp(−λ·age)             what is still open afterwards
r = clip(w + ζ·Σj A(i,j)·w(j)·u(j))   relevance, lifted by questions it depends on
U = Σ r·u·(1−q)·(1−τ)                 constructive curiosity
D = Σ r·u·(1−q)·τ                     threat-related uncertainty
C = Σ r·u·q                           confusion
B = U + D + C                         total open burden
R = Σ r·b·c                           answering done in this segment
O = softplus(γ·(B − B*)) / γ          overload past the threshold B*
F = exp(−μ·Δt)·F' + Δt·(φ1 + φ2·O + φ3·J)        fatigue (J = repetition)
```

Stopping model (in the code and tested; **off** unless fitted coefficients are
passed with `calibrated: true`, which nothing in NovaClip does):

```
z = α + f(t/T) + βC·C + βD·D + βO·O + βF·F + βJ·J − βU·U − βR·R + βH·H + b_genre
h = 1 − exp(−Δt·exp(z))       S = Π(1 − h)       E[W] ≈ Σ Δt·(S' + S)/2
```

`math.logLikelihood(rows)` is the censored likelihood from the spec, for
whoever one day has consented viewing data to fit it with.

## Where it departs from the written spec

1. Two reports about the same question in one segment are joined by taking the
   larger *g* and the larger *c*. They are never added, so a duplicate cannot
   count twice.
2. If a question's dependency weights add to more than 1 they are scaled to
   add to 1.
3. A missing optional score is filled with a neutral 0.5 and listed in
   `assumed`; the panel says how many were filled.
4. The spread shown in brackets is a **sensitivity range**: the same sums with
   forgetting halved and doubled, and with the AI's scores scaled by the
   confidence it gave. It is not a confidence interval. Random sampling was
   left out so the same input always gives the same answer.
4b. Time between two segments that nothing covers still counts: open questions
   fade across it, and the gap is listed as a warning.
4c. "Answered" means at least half of the question was closed over the whole
   video (1 − Π(1 − c) ≥ 0.5). A promise that is 1% answered is still reported.
4d. A quote the AI gives is shown only if those words are in what was typed.
5. Fitting, held-out validation and the baseline comparisons in section 6 of
   the spec are **not done**. They need real viewing data collected with
   consent, which does not exist here.
6. Only the words are analysed. Scene changes, visible actions and audio
   character from the spec's evidence list are not sent to the AI.
7. NovaClip cannot hear a video on this page, so the words are typed or pasted.

## The assumptions (all in `DEFAULTS`, none of them measured)

| Name | Value | Meaning |
|---|---|---|
| `lambda` | 0.02 /s | forgetting: an open question halves in about 35 s |
| `zeta` | 0.5 | how much a question borrows from those that depend on it |
| `bStar` | 2 | "too much at once" starts near two full-strength open questions |
| `gammaO` | 4 | softness of that threshold |
| `mu`, `phi1..3` | 0.05, 0.01, 0.05, 0.05 | fatigue recovery and build-up |
| `missing` | 0.5 | stands in for a score that was not given |

## Privacy

Nothing is sent until "Ask the AI to find the questions" is pressed. Then the
title, the typed words and the video's length go to the AI worker through
`ncAiHeaders()`, the same gate as every other AI button (age rules, a parent's
"AI off"). The video, its sound, its frames and its filename are not sent. The
panel shows the exact text first. Nothing is stored.

## What it will not suggest

It never suggests holding an answer back, adding a cliffhanger, or making
viewers anxious to keep them watching. Worry and confusion are counted in their
own channels and reported as problems.

## Tests

- `tests/uca-core.test.mjs` — the maths: states stay in [0, 1], duplicates do
  not double count, a full answer gives 0, forgetting never raises a score,
  zero time gives zero hazard, hazards stay in [0, 1], survival never rises,
  missing values are reported, bad input is refused, same input same output.
- `tests/browser/uca.cjs` — the panel at 360px in English and Indonesian with a
  stand-in AI: nothing sent before the button, only the words sent, numbers
  come from `uca-core.js`, a bad table shows no numbers, no retention figure.

Not tested, and cannot be here: whether the AI's reading of a real video is any
good. That needs a person comparing its list with real videos.
