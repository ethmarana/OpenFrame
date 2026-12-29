# OpenFrame development notes

Status (2026-12-28): packages A, C, D, E, F and G, object placement (`src/scene/placement.ts`, `defects.ts`, `wear.ts`) and the second set of models, screens, places and cameras are merged. 182 tests pass. The user's one-minute script staged live as 62 shots with nothing reported missing; its 1080p render took about 95 seconds.

Main goal, set by the user on 2026-12-28: solidify the reasoning and physics of the engine, so nothing looks out of place, floats or defies common sense (someone at a laptop looks at its screen). Other models are made with Codex on another computer; this session reviews, connects and merges them. Sophie is made here, by a subagent, at the user's request.

In progress on branches, resume in this order:
1. Done: `quant-mesh`, round 2 (merged 2026-12-28).
2. `quant-mesh`, common sense. Attention, use and support are merged; cameras that choose by what the checks see, paths and continuity are in progress. Each rule is behaviour in the engine plus an independent check in `src/scene/defects.ts`:
   - Attention: eyes, head and shoulders follow what a person uses, talks to or listens to.
   - Use: people face, reach and touch what they use, and sit on their seats.
   - Support: things rest with their centre of mass on what holds them; dropped and thrown things fall, land and stay.
   - Paths: nobody walks through furniture, walls or people, and feet do not slide.
   - Continuity: people and things stay where the last shot left them.
3. Restage and render the quant script with sound effects on, and inspect it.

- Sophie (curls, face, tiered dress that lies flat on any seat) is merged. Known: a small gap in the parting from above, the skirt stands out when she lies down, an arm corner through Dino's sleeve in a hug.

Polish phase, asked for by the user on 2026-12-28, after the steps above. The user likes the lighting; its standard is the reference videos in `references/style_target/`. Change it only to get closer to them.
4. Write at least five sample scripts of different kinds in `tests/samples/` (original stories; home, school, street, shop, office, outdoors; dialogue, crowds, held, worn and carried things, sitting, eating, giving, vehicles, screens, a giant). Stage each live, run `defects.ts` on it, and render it.
5. The review agent goes through every sample video shot by shot. Each error is traced to its cause and fixed in the engine, never in the sample, with a test. Render and review all samples again. Repeat until a full round finds no blocker or obvious error, then try new scripts that were not used for fixing.
6. While anything looks wrong in the test videos, keep polishing: find the underlying cause and fix it in the engine (repeated by the user on 2026-12-28). Then continue the roadmap below with the next unfinished steps: importing and saving models in the app, regenerating one scene, the automatic quality report, background people, music and loudness. Narration stays on hold.

What the plan lacks is added in `src/ai/sense.mjs`: chairs for people who sit at a table, a laptop within reach of whoever types, unplaced things in the hands of whoever uses them first, and held things only in scenes that need them (judged per scene). `callers()` in `src/ai/director.mjs` keeps people on a video call or a phone out of the room. A custom object's `text` is written on its largest box.

Samples: five scripts are in `tests/samples/`; the first drafts are in `output/for-review/samples/` and their findings went to `quant-mesh`.

Arcade, laundromat and train platform (merged on `fisheye`, 2026-12-29, made with Codex): built in like the earlier deliveries. Books are read from the front, and machines are filmed from the front.

Kingdom and City models (branch `models/kingdom-and-city`, made with Codex on another computer) were reviewed and merged on 2026-12-28:
- The entries in `public/library` are built in through `src/library/files.ts`, and the places in `models/places` through `src/places/data/delivered.ts`. A new delivery must be added to those two files and to `locations` in `src/timeline.ts`, or nothing uses it.
- The castle and the mansion are props that `withLandmarks()` in `src/ai/manifest/places.mjs` puts in their places. The AI is not offered them, the crawling figure or the demo laptop.
- The two chains were rebuilt in `src/library/props.ts`, because the delivered rings cut through the chest.
- Limits: the knights' faces are part of their model, so they always smile. The dragons' wingbeat and the crawl loop in the GLB files are not played.

Fisheye camera (`fisheye`, asked for by the user on 2026-12-28): with targets it rushes up to a face or object, without it looks down on the whole town or room. `fisheye()` in `src/render/camera.ts` places it; `Pipeline.ts` draws the scene flat at 1.6 times the size and the `bend` pass curves it. `View.bend` is half the angle seen; `project()` and `headBoxes()` account for it, so captions stay off faces.

Known flaws, not started:
- Scenery can block a wide shot: in the test video a park sign covers the top of the first shot.
- A flash can white out an insert, captions can cover a held object in an insert, and the last wide shot may show someone from behind.
- Some shots are under 0.8 s, and conversations do not return to the same angle.
- The AI may pick an older character (luna) over the new cast when the script uses that name.
- The AI sometimes leaves out a worn item the script names: in one of two stagings Dino had no chain in the mansion scene.
- Notes from `compile()`, such as nothing in hand to drink, do not reach the user.
- The app saves the models and moves made for a script, but cannot yet import a model file; the library code for it exists in `src/library/store.ts`.
- The Electron window: making scenes from a script was run in the real app on 2026-12-29; the export button was not.

The old sample projects, their demo scripts and the example compositions were deleted on 2026-12-28. Tests use the small projects in `tests/fixtures.mjs`; `episodes/handover.json` is the test scene. Results below that name old episodes predate this.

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

**Audited in full and integrated on 2026-12-29; see "Reels directing, missing models and written animation" below.**

**Gaps named at the first look:** keyframed gliding cameras, much faster cutting (about one shot per second against our one per three), word-anchored events, toon shading with ink outlines, stickers, music bed, loudness mastering, frame-level QA with contact sheets, separate caption clips.

## Reels directing, missing models and written animation

Made on the branch `fisheye` on 2026-12-29, from the skill's method. No renderer, model, place, music or other asset was copied; `THIRD_PARTY_NOTICES.md` credits the rules and timings.

**What was already there:** word-anchored events, cuts and captions; several shots per sentence; inserts; captions that avoid faces; key words by color; sound effects; narration with word times; object and character continuity. **What was missing:** a readable first picture, a reveal followed by a held reaction, contrast between neighbouring shots, gliding and whipping cameras, a kick or snap on the word, stickers, waiting only as long as the words need, making what the library lacks, animation written for the story, and looking at the result.

| Part | Where |
| --- | --- |
| Preset `reels` (the default in the app; `classic` is the director as before) | `src/ai/manifest/presets.mjs`, hooks in `src/ai/director.mjs` |
| Glide, whip, kick, snap, stickers | `src/render/camera.ts`, `src/Reel.tsx`, `src/graphics/`, `src/captions/place.ts` |
| Missing characters, props and moves: asked for, measured, looked at, corrected once | `src/ai/maker.mjs`, `src/ai/mover.mjs` |
| The language of moves, and moves as data | `src/animation/code.ts`, `src/animation/moves.ts` |
| Review of the staged shots, twice at most | `src/ai/review.mjs`, `src/ai/watch.mjs` |
| All of it in order, from script to scenes | `src/ai/studio.mjs`, called by `app/main.mjs`; pictures by `app/pictures.mjs` |

**Written animation.** A move is one assignment per line, such as `claw.y = -1.1 * smooth(0.2, 0.9, t)`. The parser knows numbers, helpers, a list of functions and the names of what may move, so a script cannot make it do anything else. Two events play moves: `perform` for a body and `play` for a thing, whose parts move by their `group` around `joints`. Moves are carried in the project as `moves`, so a saved project needs no AI, and are kept in `library/moves` in the app's data folder. `mode` is `once`, `hold` (stays as it ended, also in later shots) or `loop`. Hovering goes on under a gesture until the body stands.

**The checker.** Measured first: unknown parts, jumps from one frame to the next, not starting or ending at rest, a seam in a loop, going into the ground, hands through the chest, moving too little to be seen. Then the assistant sees six moments of every move and corrects them once. A move that is still broken is left out. `showMoves` keeps the camera on a move when it begins, and a move that outlasts the words gets the extra shot. In the review a shot with a move is shown in three moments, and the reviewer may rewrite the move. A correction is kept only if it plays and adds no measured mistake.

**Also added:** things that are ridden, trays that carry something, costume parts on a character's head and torso.

**Comparison** (same excerpt, characters, café and light; `episodes/reels-baseline.json` and `episodes/reels-improved.json`; words in `tests/reels/script.txt`):

| | Baseline | Reels preset |
| --- | --- | --- |
| Length, shots | 12.9 s, 13 | 11.8 s, 11 |
| Longest shot | 1.93 s | 1.47 s |
| Time without words | 2.7 s | 2.1 s |
| Name on the cup | turned away, shown by a label | readable, snaps closer on the word |
| Reaction to it | none; a wide shot follows | held close-up, surprised |
| Measured mistakes | 3: face hidden twice, cup before the face | 4: face hidden once, cup before the face, cup touching the body, Ruby cut off beside Dino |

The preset is better at pacing, the reveal and acting, and not better in measured framing mistakes.

A third saved project, `episodes/claw-story.json`, shows written animation: a claw that misses, a hovering wizard, a shaking machine and a backflip.

Render them again without AI: `npm run scene -- "$PWD/episodes/reels-improved.json" --full`, written to `output/`.

**Limits**
- One script takes about 3 to 8 minutes with Claude, for four to nine questions. With an API key nothing is looked at, only measured.
- Two people in a shot can still hide one another, and one-word shots are too short for a move to finish.
- A character's move cannot bend elbows or knees by itself; hands and feet are placed and the joints follow. A four-legged animal is a prop: its parts can move, but it does not walk by itself.
- The parts of a GLB model cannot move, only the whole. Camera moves come from the engine's list.
- Codex with pictures was tested only with a stand-in. Loudness is not mastered. The narrator is unchanged.
- The final MP4 is not looked at: the review sees stills of the shots before the export.

## Visual target

Set by the owner on 2026-12-28 from four videos. Contact sheets are in `references/style_target/` (local only, never committed). Timings come from an automatic cut count, so treat them as approximate. Audio was not assessed.

| File | Length | Cuts | Median shot | What it shows |
| --- | --- | --- | --- | --- |
| `lollipop_town.png` | 109 s | 74 | 1.3 s | Sunny street and crossing, school corridor, canteen, classroom, office |
| `friday_loop.png` | 119 s | 107 | 0.9 s | Park with a blossom tree, corridor, library, bedroom; a repeating day |
| `reaper.png` | 110 s | 79 | 1.3 s | Shopping street, house, stairs, night, a gray afterlife; giant and skeletal characters |
| `closet/` | 100 s | 85 | 0.9 s | Dark, warm interior with dense textured detail |

**The three town videos are the everyday target.** Their characters and sets are simpler than the closet video and suit this engine better. The closet video is the stretch target for hair, fabric and room detail.

| | Target | OpenFrame now |
| --- | --- | --- |
| Captions | One to three bold uppercase words with a dark outline, usually just below the middle and moved when they would cover the subject. The key word is colored | Up to 3 words, spoken word in yellow, fixed height |
| Caption colors | White by default. Yellow for quotes and numbers, pink for romance, red for danger or refusal, light blue for time and atmosphere, orange or green for objects | One highlight color |
| Characters | Blocky bodies, smooth rounded heads, layered spiky or long hair, printed shirts, uniforms, hats, glasses | Blocks with simple hair and faces |
| Faces | Flat drawn eyes, brows, blush and small mouths, with large changes: wide-eyed, smug, happy-closed, red with anger | Neutral, surprised, eyes closed |
| Places | A connected town, school rooms, a house with stairs, a park; furniture, signs and readable boards | Six simple open sets |
| Light | A mood per place: sun and tree shadows, window glow, lamp light, moonlight, fog | Flat and bright; shadows only in the bakery |
| Shots | Over the shoulder, first person with hands in frame, close reactions, inserts of a clock, note, phone or prop, very low angles for giants | Mostly full characters |
| Graphics | Day counter, rewind with faded color, comment cards, sound words, hearts, an end card with choices | One label, flash and shake |
| Story | One rule or hook, first-person narrator, the same places revisited with changes | Supported by the script; places repeat |

The color meanings are inferred from frames. `friday_loop` returns to an identical wide shot many times, so exact repeatability and reuse of accepted shots matter.

**Limits.** An exact match is not promised. The target uses detailed sculpted models. Characters built in code can have layered hair, drawn faces and fabric textures, but may fall short of it; judge that on the first finished character before building more. Copy the style, never those creators' characters, stories or logos.

## Roadmap

Reordered on 2026-12-28 around the owner's pipeline and the visual target. It replaces the phase order in CLAUDE.md.

> The user writes the entire script, the surroundings and the scenes in order. The AI turns that into models, scenes, cuts, captions, voice and sound. The scenes then appear in the OpenFrame app.

| Step | Work | Done when |
| --- | --- | --- |
| Runtime ✓ | Checks fixed, version 2 scenes, deterministic runtime | Old projects render unchanged |
| 1 ✓ | Script to scenes in the app, one-button video, Claude Code or Codex instead of a key | A pasted script becomes a narrated video with its wording intact |
| 2 ✓ | Captions, cutting and close-ups: one-to-three-word colored captions, on-screen graphics, several shots per line, inserts of hands and objects, phone and photo screens | A test script averages about one cut per second and captions never cover a face |
| 3 (on hold) | Narration: full-quality voice model, more voices, optional ElevenLabs. The user will return to this | The owner approves a voice |
| 4 ✓ | Lighting and materials: shadows everywhere, warm and dark presets, glow, shallow focus, fabric and wood | The same scene next to a target frame reads as the same style |
| 5 ✓ | Main characters and library: original characters built by Claude Code, props, GLB/GLTF import, saved and reused by name | The owner approves the characters; one walks, holds, talks and reacts through a whole video |
| 6 ✓ | Places assembled from the library: first a connected town with street, park, school and house, then others from the script | A place described in a script is built, and is identical on every visit |
| 7 ✓ | Acting: gripping hands, expressions, reactions, eye direction, more actions such as typing | Hands meet objects and faces carry the emotion |
| Later | Crowds, city-scale views, music, loudness, QA report, single-scene regeneration, render cancel | |

**Library rule.** Claude Code designs and builds the main characters, and the owner approves them. The AI must use those first when making a video. It creates a model only when the script needs something the library lacks, and the result is saved for later videos.

**Architecture note.** One sentence can now span several shots (`continues`). Package D makes the director use it.

**Voice findings**
- The app uses `model_quantized.onnx` (92 MB), a compressed Kokoro model. The full model is 325 MB. It offers 2 of 28 English voices and speaks each shot separately.
- Samples comparing them are in `output/voices/` (local only). On hold at the owner's request.
- The target's narrator is unidentified. The clip mixes music and several voices, so a pitch comparison was inconclusive, and web searches found nothing.

## Main character

`dino`, in `src/characters/Dino.tsx`: a teenage boy with messy black hair, a green shirt and a green dinosaur hat. First version built 2026-12-28; **waiting for the owner's approval**, and he has no name yet. The hat follows `references/main_hat_reference.png` and the face follows `references/face_reference.jpeg` (both local only). It is modeled from scratch in code, with no outside files or textures.

He uses the Town rig, so every existing action works, and the director casts him as the lead unless the script describes someone else. Package E should keep his look when it moves characters into the library.

## Parallel work plan

How the roadmap splits between subagents. Rules for the lead and the agents are in CLAUDE.md under SUBAGENTS. Nothing here has started.

```
Foundation (lead) ✓
   ├─ A Captions and graphics       ┐
   ├─ C Light and materials         │
   ├─ E Characters and library      │ running in parallel,
   ├─ D Shots, cutting, director    │ each in its own files
   ├─ F Places                      │
   └─ G Acting                      ┘
Integration (lead): open the shared enums, connect the parts, live run in the app
```

B Narration is on hold and blocks nothing.

### Foundation (done 2026-12-28)

| # | Result |
| --- | --- |
| F1 | A shot marked `continues` carries on the sentence of the shot before it. The narrator records the sentence once and each cut lands on a word. Such shots may be as short as 6 frames |
| F2 | `Reel.tsx` only assembles layers. `src/render/` holds `camera.ts`, `CameraRig`, `Light`, `Stage`, `Captions` and `Overlay` |
| F5 | `npm run sheet -- file.json` makes a contact sheet in `output/sheets/`. `npm run compare -- --save`, then `npm run compare`, shows every still that changed. `episodes/story.json` is the test story and `tests/story.txt` its script |
| F6 | `schema.ts` has the shared fields: `mood`, `keywords`, `graphics`, extra camera types, `continues`. The snapshot has `subjects`, `heads` (screen boxes) and `graphicsAt` |

F3 (AI manifest files) moved into package D, which owns the director. F4 (editor panels) is left until a package needs it.

### Packages

Paths marked * are created by the foundation or the package. Each package also owns its tests in `tests/<package>.test.mjs`.

| Package | Roadmap | Owns | Finished when |
| --- | --- | --- | --- |
| A Captions and graphics | 2 | `src/audio/captions.ts`, `WordCaptions.tsx`, `src/render/Captions.tsx`, `Overlay.tsx`, new `src/render/captions/`, `graphics/` | One to three bold words at a time, key words colored by meaning, never over a face; the graphics in the contract render |
| B Narration (on hold) | 3 | `kokoro.mjs`, `score.mjs`, `effects.mjs`, `app/Sound.jsx` | |
| C Light and materials | 4 | `src/render/Light.tsx`, new `src/render/light/`, `Blocks.tsx`, `src/scenes/` | Every mood in the contract looks like the style frames: shaped light, soft shadows, glow, shallow focus. Render time is measured |
| D Shots, cutting, director | 2 | `src/render/camera.ts`, `CameraRig.tsx`, `src/ai/director.mjs`, `script.mjs`, new `src/ai/manifest/` | The test story averages about one cut per second with inserts, subjects stay in frame, and the AI uses what A, C and E built |
| E Characters and library | 5 | `src/characters/`, `src/props/`, new `src/library/` | Dino has shorter hair and is ready for approval; a varied supporting cast matches him; created or imported models are saved and reused by name |
| F Places | 6 | new `src/places/` | A connected town with street, park, school and house, built from reusable parts as data, with named spots to stand and sit, looks complete from every normal camera |
| G Acting | 7 | `src/animation/` | Sitting, running, typing, drinking, reading, phone use, falling, hugging and more read clearly; hands reach targets; feet do not slide |

**Shared, lead only:** `src/scene/`, `src/timeline.ts`, `src/Reel.tsx`, `src/render/Stage.tsx`, `src/ai/providers.mjs`, `assistants.mjs`, `app/`, `scripts/`, package files, `episodes/`, the docs, and existing tests. A package may update an existing test only for behavior it was asked to change.

### Contracts

Agents build against these. Only the lead changes them.

- **Frames are pure.** Everything visible comes from the project and the frame number. No clocks, unseeded randomness or state kept between frames.
- **Words** are `{ line, w, s, e }` in seconds, where `line` is the shot index. A sentence joined by `continues` has words in several shots.
- **Subjects:** `evaluate()` returns `subjects` (who the camera is on) and `heads` (screen boxes for everyone). A uses it to clear faces, D to frame, C to focus.
- **Rig:** a character model exposes named joints and attachment points (head, eyes, both hands, seat). E guarantees them for every character; G animates only through them.
- **Library item:** id, kind, source and license, size, attachment points, supported actions, and file or primitive parts. E defines it; F and D read it.
- **AI data only.** The AI returns validated JSON. It never supplies code, paths or URLs.
- **Old files** in version 1 must still open and play. Their look may change. `npm run compare` shows what changed so that each difference is deliberate.

### Practical limits

- A new worktree has no `node_modules`, `output/`, `build/` or `references/`, because git ignores them. Link `node_modules` to the main folder's. Style frames are read from the main folder by absolute path.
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

1. Merge one at a time, in this order where possible: E, G, F, A, D, then C, because C changes how everything looks.
2. After each merge: `npm run check`, `npm run compare`, `npm run build`, and the test script's contact sheet beside the target frames.
3. After all are merged: one live script-to-MP4 run in the real app, shown to the user.
4. A package that fails its "finished when" goes back to its agent with the evidence. It is not merged half-working.

### Needed from the user

| Before | Decision |
| --- | --- |
| E builds more than one character | Approval of the first one, and who the main characters are |

### Design constraints for step 1
- Word anchors are only known after narration, so resolve in this order: narrate, fit durations, resolve anchors, evaluate.
- `fitSpeech` changes shot lengths. Store event times relative to their shot or anchor, never as global frames.
- `audioKey` and `cuesFor` read one `action` per shot. Both need to read events.
- The director's schema must stay within what all three providers accept for structured output.
- State at any frame must be computed from the data, not from the previous frame, because Remotion renders out of order.

## Completed and remaining

Completed: audit, runtime, step 1. Steps 2 and 4–7 followed on 2026-12-28. On 2026-12-29 the Reels directing, missing models, written animation and shot review. Remaining: narration (on hold), the known flaws above and later work.
