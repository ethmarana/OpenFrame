# OpenFrame development notes

Status: the scene runtime and the script pipeline are done (2026-12-28). Next is the foundation in the parallel work plan, then roadmap step 2. The audit sections below describe commit `418b550`, before that work.

## Scene runtime (step 1)

```
v1 storyboard ─ migrate() ─┐
                           ├─ compile(project, words) ─ evaluate(scene, frame) ─ Reel.tsx
v2 scene JSON ─ checkScene ┘        once per project          pure, any order
```

| File | Role |
| --- | --- |
| `src/scene/schema.ts` | Version 2 format: cast, objects, shots, events, anchors |
| `src/scene/compile.ts` | Resolves anchors, applies events in time order, carries state between shots, reports impossible events |
| `src/scene/evaluate.ts` | Poses, positions, ownership, effects and camera for one frame |
| `src/scene/migrate.ts` | Draws v1 projects through the same runtime, in memory only |
| `src/scene/project.ts` | `checkAny` accepts either format for audio and export |

Render a project with `npm run scene -- episodes/handover.json` (add `--full` for 1080p).

**Events:** `act`, `move`, `face`, `take`, `give`, `put`, `set`, `sound`, `effect`. **Anchors:** seconds, spoken word, `after` another event, `fromEnd`. Words are estimated from the caption until narration is timed.

**Persists across shots:** character scale and expression, position per location, object owner, position, location, scale and visibility. Gestures reset at each cut.

**Decisions to keep**
- The user writes the whole script and enters it as the prompt. The director builds scenes around it: it splits the script into shots and chooses staging, and keeps the user's wording and order. It does not invent the story.
- The narrator reads by default and mouths stay closed. A character speaks only where the script says so; then `speaker` is set for that line. (Owner's decisions, 2026-12-28.)
- A file without `version` is version 1. Old files are never rewritten, and their audio still uses the original cue rules.
- Event times are relative to the shot, in seconds. Late events are pulled inside a shortened shot so their result is not lost.
- Sound cues come from the same compiled events as the picture.
- The schema contains only what the renderer honors. Add a field together with its rendering.

**Limits of this step**
- One caption, and so one speaker, per shot. One voice per project, so a speaking character sounds like the narrator.
- Version 1 projects always move the mouth, even for narration.
- An actor can walk, gesture and carry at once, but plays one gesture at a time. Full channels are step 7.
- Hand-overs switch owner at the midpoint; hands do not reach the exact object. No collision or path avoidance.
- Raised arms can still leave the frame.
- Expressions are neutral, surprised and eyes-closed. Classic has no spoken mouth movement, as before.

### Test results

| Check | Result |
| --- | --- |
| `npm run check` | Pass, 42 tests (9 new). Step 0 removed the stray empty `node_modules/@types/three 2` |
| Old projects before and after | 66 of 66 stills byte-identical: five episodes, Town and Classic, up to 14 shots each |
| Old sound cues and audio keys | Unchanged for all five episodes, with and without word times |
| `npm run scene` | Narrated 11.5 s, two-character video at 540×960; ten stills inspected |
| `npm run build`, `npm run demo:bakery` | Pass |

Not tested: the Electron window by hand, live AI providers, 1080p and two-minute exports.

## Script pipeline (step 1)

```
script ─ splitScript ─ numbered pieces ─ provider (one call) ─ plan ─ direct() ─ scenes + notes
                                                                        │
                     editor storyboard ◄─ settle() ◄─ narration timing ◄┘
```

- **Wording cannot change.** `src/ai/script.mjs` cuts the script into numbered pieces and the model answers with numbers. `direct()` restores script order, copies the user's own text and reports any piece the model skipped.
- **No key needed.** `src/ai/assistants.mjs` runs the signed-in Claude Code or Codex command-line tool in an empty folder. Claude Code gets no tools and Codex is read-only. API keys in the environment are not passed on, so nothing bills separately. Provider API keys remain an option.
- **One button.** Make my video stages, narrates, renders 1080p and saves to `Movies/OpenFrame`.
- **One call.** Unknown names, bad ranges, impossible actions and missing words are repaired locally (`repair`) and mentioned in the notes.
- **Length follows the script.** Shots marked `auto` last as long as their line and actions need (`settle`, at most four seconds beyond the line). Setting the seconds by hand clears `auto`. The limit is still two minutes and 60 scenes.
- **Gaps are reported.** Characters and places without a match appear as "Not in the library yet". Steps 5 and 6 replace that note with real models.
- The plan schema has no optional or union fields, so one schema suits all three providers.

Verified: 44 tests; the real desktop app driven from script to storyboard, save, reopen, edit and 540p export with the real narrator and a **mocked** AI reply; 23 stills of three old projects identical. A live run through Claude Code turned a test script into a finished 1080p video in 67 seconds. Not verified: API-key providers and a full Codex run, whose request reached the service but met the account's usage limit. In that live run a tree partly hid a giant character, and scenery built by the AI could sit out of frame (steps 2 and 6). The app lists and removes a scene's actions but cannot add or edit them yet.

The earlier director, which wrote its own story from a short idea, was removed.

## Architecture at the audit

```
prompt ─ ai/providers.mjs ─ ai/director.mjs ──┐
editor (app/ui.jsx) ─ saved JSON ─────────────┤
                                              ▼
                        timeline.ts: Episode { shots[] }  (zod, strict)
                                              │
     audio/score.mjs: kokoro → fitSpeech → effects.mjs → one 48 kHz WAV + word times
                                              │
     Reel.tsx: locate(frame) → camera preset + Scene + one actor + overlays + captions
                                              │
                 Remotion Player (preview)  /  app/export.mjs (H.264 + AAC)
```

| Area | Where | What it does |
| --- | --- | --- |
| Desktop | `app/main.mjs`, `preload.cjs`, `export.mjs` | Sandboxed window, validated IPC, key held in memory, atomic save/export |
| Editor | `app/ui.jsx`, `Sound.jsx` | Single-file React shot list, form inspector, preview |
| Schema | `src/timeline.ts` | Unversioned. A shot has one actor, action, camera and location |
| Animation | `src/animation/` | Pure functions of the frame (`pose`, `walk`, `treadmillGait`) |
| Characters | `src/characters/` | Town and Classic rigs, six fixed looks, canvas-drawn Town face |
| Scenes, props | `src/scenes/`, `src/props/` | Six hand-built sets (square and sunset share one), one prop (treadmill) |
| Director | `src/ai/` | OpenAI, Anthropic, Gemini. One structured-output call per story |
| Audio, captions | `src/audio/` | Local Kokoro with word times, synthesized effects, five caption modes |

## Verified at the audit

| Check | Result |
| --- | --- |
| `node --test tests/*.test.mjs` | 33 of 33 pass |
| `npm run check:voice` | Pass: 120 s, 191 timed words, 66 cues, both voices |
| `npm run build` | Pass |
| Bakery export at 540×960, cached voice model | 243 frames in 17 s, H.264 + AAC |
| Stills: harbor, market, roof, bakery | All render |
| `npm run check` | **Fails** before testing: `TS2688 'three 2'` |

The failure is local to this machine. `node_modules/@types/` holds an empty folder named `three 2`. `tsc` passes when the type list excludes it. Removing that folder or running `npm ci` should fix it.

Not verified: live provider calls, the Electron UI by hand, 1080p and two-minute exports.

## Limitations

### Blocks the general-purpose engine
1. One actor per shot, always at the origin. No positions, rotations or second character (`Reel.tsx`).
2. One action per shot from a list of ten. Walking is a fixed 2.4-unit path (`walk.ts`), so nothing combines or targets anything.
3. No events, timing anchors, world state, ownership or schema version (`timeline.ts`). Strict objects mean older builds reject any new field.
4. No prop registry. Scenes are literal JSX coordinates with no anchors, bounds or walkable areas.
5. Cameras are five fixed offsets with no subject framing. Treadmill and bakery wide shots are special-cased.

### Visible in renders
6. Waving, pointing and reacting arms leave the frame (market, harbor, roof stills).
7. Only the bakery casts shadows. Other sets rely on flat blob shadows.
8. Captions sit over the lower body, and the `+$1` popups cover the chef's torso.

### Director
9. A caption over 44 characters, or a wrong shot count, rejects the whole story. No repair or retry, and the error message is generic.
10. It cannot choose effects, jacket colors or character style. The cast and sets are repeated by hand in the prompt text, so there is no asset manifest.
11. The token budget (`2000 + 130 × shots`) is sized for the flat shot format and will need to grow with events.

### Engineering
12. `tsc` covers only `src/`. The UI and `.mjs` files are not type-checked.
13. No render, pixel or UI tests.
14. Export uses a fixed concurrency of 2 and cannot be canceled.
15. Story-specific rules live in shared code, such as the robot's chest lights keying off a label starting `1%`.

## Compared with roblox-reels-skill

Limited comparison: its `SKILL.md`, QA script and part of the pipeline doc and hat-town story file were read. The reference video was not watched.

**Keep (ours is stronger):** validated data-driven episodes (its stories are TypeScript edited per video), desktop editor, offline word timing with no Python or second recognition pass, synthesized audio with no bundled tracks, automated tests.

**Close the gap:** keyframed gliding cameras, much faster cutting (about one shot per second against our one per three), word-anchored events, toon shading with ink outlines, stickers, music bed, loudness mastering, frame-level QA with contact sheets, separate caption clips.

## Visual target

Set by the owner on 2026-12-28. Frames are in `references/style_target/` (local only, never committed). The clip carries the watermark @tsumazi and was posted by @stickman.deadzone.

| | Target video | OpenFrame now |
| --- | --- | --- |
| Cuts | About 85 in 100 s (automatic count), median 0.9 s | One every 2–3 s |
| Captions | One bold uppercase word, dark outline, moved to clear the subject | Up to 3 words, yellow highlight, fixed height |
| Caption color | White by default. Green for objects, red for danger or emphasis, pink for the girlfriend, blue for the second character's lines | One highlight color |
| Characters | Detailed hair, illustrated faces, knitted and stitched clothing | Plain blocks, simple faces |
| Places | Dense textured interiors, plus a street, kitchen and bedroom | Six simple sets |
| Light | Dark, warm, directional; glow, soft shadows, shallow focus | Flat and bright; shadows only in the bakery |
| Shots | Inserts of hands, latch, phone screen, photos; views through a gap | Mostly full characters |
| Acting | Gripping, handing over, reaching, small head and eye moves | Nine gestures, blocky hand-overs |

The color meanings are inferred from the frames.

**Limits.** An exact match is not promised. Hair, clothing and dense rooms at that level need imported assets; primitives and AI-written geometry will not reach it. Copy the style, never that creator's characters or story.

## Roadmap

Reordered on 2026-12-28 around the owner's pipeline and the visual target. It replaces the phase order in CLAUDE.md.

> The user writes the entire script, the surroundings and the scenes in order. The AI turns that into models, scenes, cuts, captions, voice and sound. The scenes then appear in the OpenFrame app.

| Step | Work | Done when |
| --- | --- | --- |
| Runtime ✓ | Checks fixed, version 2 scenes, deterministic runtime | Old projects render unchanged |
| 1 ✓ | Script to scenes in the app, one-button video, Claude Code or Codex instead of a key | A pasted script becomes a narrated video with its wording intact |
| 2 | Captions, cutting and close-ups: one-word colored captions, several shots per line, inserts of hands and objects, phone and photo screens | A test script averages about one cut per second and captions never cover a face |
| 3 | Narration: full-quality voice model, more voices, speech that flows across cuts, optional ElevenLabs | The owner approves a voice; cuts are not audible in the speech |
| 4 | Lighting and materials: shadows everywhere, warm and dark presets, glow, shallow focus, fabric and wood | The same scene next to a target frame reads as the same style |
| 5 | Model import and library: GLB/GLTF characters and props, checks on import, saved and reused by name | One imported character walks, holds, talks and reacts through a whole video |
| 6 | Detailed rooms and places assembled from the library | A place described in a script is built, and is identical on every visit |
| 7 | Acting: gripping hands, expressions, reactions, eye direction, more actions such as typing | Hands meet objects and faces carry the emotion |
| Later | Crowds, city-scale views, music, loudness, QA report, single-scene regeneration, render cancel | |

**Library rule.** The owner supplies the main characters and the AI must use those first. It creates a model only when the script needs something the library lacks, and the result is saved for later videos.

**Architecture note.** A shot currently owns one line of narration. Fast cutting and flowing speech both need narration separated from shots. That is F1 in the parallel work plan.

**Voice findings**
- The app uses `model_quantized.onnx` (92 MB), a compressed Kokoro model. The full model is 325 MB. It offers 2 of 28 English voices and speaks each shot separately.
- Samples comparing them are in `output/voices/` (local only). No default has been chosen.
- The target's narrator is unidentified. The clip mixes music and several voices, so a pitch comparison was inconclusive, and web searches found nothing. Suggested to the owner: ask the creator, or use ElevenLabs' similar-voice search.

**Open questions for the owner**
- Are there existing character models, or can they be made in Blender?
- Which narrator voice?

## Parallel work plan

How the roadmap splits between subagents. Rules for the lead and the agents are in CLAUDE.md under SUBAGENTS. Nothing here has started.

```
Foundation (lead, alone)
   ├─ A Captions ────────┐
   ├─ B Narration        ├─ wave 1, in parallel
   ├─ C Light, materials ┘
   │
   ├─ D Shots and cutting  (after A and B)  ┐ wave 2
   ├─ E Model library      (after C)        ┘
   │
   ├─ F Places             (after E)        ┐ wave 3
   └─ G Acting             (after E)        ┘
```

### Foundation: lead only, before any agent

Today almost every feature touches `Reel.tsx`, `evaluate.ts`, `schema.ts`, `director.mjs` and `ui.jsx`. Parallel agents would collide there, so these come first:

| # | Work | Done when |
| --- | --- | --- |
| F1 | Separate narration from shots: a line of speech can span several shots, and words are addressed by line, not by shot | One line plays unbroken over three cuts; old projects are unchanged |
| F2 | Split `Reel.tsx` into camera, light, stage, caption and overlay files under `src/render/`; split `evaluate.ts` the same way | `Reel.tsx` only assembles them |
| F3 | Let each area register what it offers the AI (actions, shots, places, models, light) in its own file under `src/ai/manifest/`; `director.mjs` assembles the prompt and schema | Adding an action needs no edit to `director.mjs` |
| F4 | Split `ui.jsx` into one file per panel | A panel can change without touching the others |
| F5 | Add `npm run compare` (old projects against saved stills) and `npm run sheet` (contact sheet of any project). Save one real test script | Both run with one command from a worktree |
| F6 | Add the schema fields and types that A–G need, each ignored until its package renders it | The contracts below exist as types |

F6 is a deliberate, temporary exception to "add a field together with its rendering". A field stays out of the AI manifest until it renders.

### Packages

Paths marked * are created by the foundation or the package. Each package also owns its tests in `tests/<package>.test.mjs`.

| Package | Roadmap | Owns | Finished when |
| --- | --- | --- | --- |
| A Captions | 2 | `src/audio/captions.ts`, `WordCaptions.tsx`, `src/render/captions*` | One bold word at a time, colored by meaning, and never over a face in the test script |
| B Narration | 3 | `src/audio/kokoro.mjs`, `score.mjs`, `effects.mjs`, `src/audio/voices/*`, `app/Sound.jsx` | Full-quality model and more voices work; speech flows across cuts; ElevenLabs is optional and off by default |
| C Light and materials | 4 | `src/render/light*`, `src/render/materials*`, `Blocks.tsx`, `src/scenes/shared.tsx`, `Atmosphere.tsx` | Warm and dark presets, shadows, glow and shallow focus render in every set; render time is measured |
| D Shots and cutting | 2 | `src/render/camera*`, `src/ai/manifest/shots*`, `src/ai/script.mjs` | The test script averages about one cut per second with inserts, and subjects stay in frame |
| E Model library | 5 | `src/library/*`, `src/characters/`, `src/props/`, `app/Library*` | An imported character walks, holds, talks and reacts; a created model is saved and reused in a second project |
| F Places | 6 | `src/places/*`, `src/scenes/` except C's files | A room described in a script is built from the library and is identical on each visit |
| G Acting | 7 | `src/animation/`, `src/ai/manifest/actions*` | Hands meet objects, expressions read in close-up, typing works; Town and imported characters both perform them |

**Shared, lead only:** `src/scene/`, `src/timeline.ts`, `src/Reel.tsx`, `src/ai/director.mjs`, `src/ai/providers.mjs`, `src/ai/assistants.mjs`, `app/ui.jsx`, `app/main.mjs`, `app/preload.cjs`, `app/export.mjs`, `package.json`, `package-lock.json`, the docs, and existing tests.

### Contracts

Agents build against these. Only the lead changes them.

- **Frames are pure.** Everything visible comes from the project and the frame number. No clocks, unseeded randomness or state kept between frames.
- **Words** are `{ line, w, s, e }` in seconds, where `line` is the narration line (F1). A and D read them; B produces them.
- **Subjects:** the evaluator reports each character's position, scale and head box. A uses it to clear faces, D to frame, C to focus.
- **Rig:** a character model exposes named joints and attachment points (head, eyes, both hands, seat). E guarantees them for every character; G animates only through them.
- **Library item:** id, kind, source and license, size, attachment points, supported actions, and file or primitive parts. E defines it; F and D read it.
- **AI data only.** The AI returns validated JSON. It never supplies code, paths or URLs.
- **Old projects** must render the same unless the user approves a visual change. C will need that decision before changing how old projects look.

### Practical limits

- A new worktree has no `node_modules`, `output/`, `build/` or `references/`, because git ignores them. Link `node_modules` to the main folder, and give agents the absolute path to `references/style_target/`. Never add the link or the references to a commit.
- Full renders are heavy. Agents check with stills and 540p clips, and only one full render runs at a time.
- Calls to Claude Code or Codex spend the user's plan. Agents use saved replies. The lead does the live runs.
- Installing a package or downloading a model goes through the lead, because it changes shared files and the user's disk.

### Brief template

```
Package: <letter and name>. Worktree: <path>. Base commit: <hash>.
Goal: <the "finished when" text>.
Read first: CLAUDE.md (CURRENT DIRECTION, SUBAGENTS), DEVELOPMENT.md (Visual target,
  Contracts, your package), and CLAUDE.md sections <numbers>.
You may edit: <owned paths>. Everything else is read-only.
Use from other packages: <types and functions, with file paths>.
Out of scope: <nearby work that belongs to someone else>.
Style frames: <absolute path>/references/style_target/
Verify: npm run check, npm run compare, and a contact sheet of the test script that you look at.
Report: commit hash; what works, with evidence; what failed or was not tested;
  shared changes you need, as exact edits; decisions the user must make.
```

### Merge order and gates

1. Wave 1 merges B, then A, then C. Wave 2 merges E, then D. Wave 3 merges F, then G.
2. After each merge: `npm run check`, `npm run compare`, `npm run build`, and the test script's contact sheet beside the target frames.
3. After each wave: one live script-to-MP4 run in the real app, shown to the user before the next wave starts.
4. A package that fails its "finished when" goes back to its agent with the evidence. It is not merged half-working.

### Needed from the user

| Before | Decision |
| --- | --- |
| B finishes | A narrator voice, or approval to try ElevenLabs |
| C starts | Whether old sample projects may change look |
| E starts | At least one character model to import, or a licensed stand-in |

### Design constraints for step 1
- Word anchors are only known after narration, so resolve in this order: narrate, fit durations, resolve anchors, evaluate.
- `fitSpeech` changes shot lengths. Store event times relative to their shot or anchor, never as global frames.
- `audioKey` and `cuesFor` read one `action` per shot. Both need to read events.
- The director's schema must stay within what all three providers accept for structured output.
- State at any frame must be computed from the data, not from the previous frame, because Remotion renders out of order.

## Completed and remaining

Completed: audit, runtime, step 1. Remaining: steps 2–7 and later work.
