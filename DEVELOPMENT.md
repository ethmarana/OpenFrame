# OpenFrame development notes

Status: the scene runtime and the script pipeline are done (2026-12-28). Next is AI-built surroundings. The audit sections below describe commit `418b550`, before that work.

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
- An actor can walk, gesture and carry at once, but plays one gesture at a time. Full channels are step 2.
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
- **Gaps are reported.** Characters and places without a match appear as "Not in the library yet". Steps 2 and 3 replace that note with real models.
- The plan schema has no optional or union fields, so one schema suits all three providers.

Verified: 44 tests; the real desktop app driven from script to storyboard, save, reopen, edit and 540p export with the real narrator and a **mocked** AI reply; 23 stills of three old projects identical. A live run through Claude Code turned a test script into a finished 1080p video in 67 seconds. Not verified: API-key providers and a full Codex run, whose request reached the service but met the account's usage limit. In that live run a tree partly hid a giant character, and scenery built by the AI could sit out of frame (step 4). The app lists and removes a scene's actions but cannot add or edit them yet.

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

## Roadmap

Reordered on 2026-12-28 to follow the owner's pipeline. It replaces the phase order in CLAUDE.md section 21.

> The user writes the entire script, the surroundings and the scenes in order. The AI turns that into models, scenes, cuts, captions, voice and sound. The scenes then appear in the OpenFrame app.

| Step | Work | Done when |
| --- | --- | --- |
| Runtime ✓ | Checks fixed, version 2 scenes, deterministic runtime | Old projects render unchanged |
| 1 ✓ | Script to scenes, shown and editable in the app | A pasted script becomes a narrated video with its wording intact |
| 2 | AI-built surroundings from reusable parts (walls, roads, furniture, trees), as data | A script set in a place we have no set for gets one, identical on every visit |
| 3 | Character and model library | The owner's main characters are used by name; missing ones are created once, saved and reused |
| 4 | Acting, cameras, lighting: animation channels, framing, expressions | No cropped limbs; characters act together convincingly |
| Later | Music, loudness, QA report, single-scene regeneration, render cancel, NPCs | |

**Library rule (step 3).** The owner designs the main characters. The AI must use those first. It creates a model only when the script needs something the library lacks, and the result is saved for later videos. Still to decide: how the owner authors characters (in-app editor or imported files).

### Design constraints for step 1
- Word anchors are only known after narration, so resolve in this order: narrate, fit durations, resolve anchors, evaluate.
- `fitSpeech` changes shot lengths. Store event times relative to their shot or anchor, never as global frames.
- `audioKey` and `cuesFor` read one `action` per shot. Both need to read events.
- The director's schema must stay within what all three providers accept for structured output.
- State at any frame must be computed from the data, not from the previous frame, because Remotion renders out of order.

## Completed and remaining

Completed: audit, runtime, step 1. Remaining: steps 2–4 and later work.
