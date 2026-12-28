# OpenFrame development notes

Status: steps 0 and 1 are done (2026-12-28). Next is step 2. The audit sections below describe commit `418b550`, before that work.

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
- The desktop editor and AI director still work in version 1. Opening a v2 file in the editor gives an explanatory error.
- One caption, and so one speaker, per shot. One voice per project, so a speaking character sounds like the narrator.
- The director still writes its own story from the prompt, and v1 projects always move the mouth. Both conflict with the script-first decision above; fix in step 8.
- An actor can walk, gesture and carry at once, but plays one gesture at a time. Full channels are step 2.
- Hand-overs switch owner at the midpoint; hands do not reach the exact object. No collision or path avoidance.
- Wide groups or enlarged characters push the camera back, where the sets' fog washes them out. Raised arms can still leave the frame (step 6).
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

Order follows CLAUDE.md section 21. Each step ends with a rendered preview.

| Step | Work | Done when |
| --- | --- | --- |
| 0 ✓ | Fix the `check` failure. Save baseline stills of existing episodes | `npm run check` passes and later changes can be compared |
| 1 ✓ | Versioned v2 schema, v1→v2 migration, pure `evaluate(scene, frame)` runtime | Old projects render unchanged through the new path |
| 2 | Several actors, independent animation channels | Two characters talk while one walks and carries something |
| 3 | Targets, attachment points, ownership carried across shots | A hand-over renders and persists into the next shot |
| 4 | Seeded modular world with anchors and bounds | A street and interior are revisited identically |
| 5 | Character customization, expressions, visemes | Varied cast from data, no per-character components |
| 6 | Subject framing, camera moves, shadows and lighting presets | No cropped limbs in the step 0 cases |
| 7 | Prop registry, NPCs, effects | Props are requested by ID |
| 8 | Asset manifest, semantic validation, repair, single-shot regeneration | A bad field is repaired locally without another call |
| 9 | Audio tracks, music, loudness, caption exports, QA report | QA flags seeded defects |
| 10 | Editor for the above, render concurrency and cancel | A video is made without editing JSON |

### Design constraints for step 1
- Word anchors are only known after narration, so resolve in this order: narrate, fit durations, resolve anchors, evaluate.
- `fitSpeech` changes shot lengths. Store event times relative to their shot or anchor, never as global frames.
- `audioKey` and `cuesFor` read one `action` per shot. Both need to read events.
- The director's schema must stay within what all three providers accept for structured output.
- State at any frame must be computed from the data, not from the previous frame, because Remotion renders out of order.

## Completed and remaining

Completed: audit, step 0, step 1. Remaining: steps 2–10.
