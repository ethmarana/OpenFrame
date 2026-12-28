# OpenFrame

## Try the bakery

Open **Bakery** in the desktop toolbar. Click **Build audio for preview**, then play. This eight-second example uses the local Michael narrator, Bubble words and automatic sound effects. Export also builds the audio. Run `npm run demo:bakery` to render the same example to `output/bakery.mp4`.

**Town** gives the cast chunkier limbs, rounded heads and animated expressions. Choose **Classic** above the storyboard to restore the earlier models. Chef and treadmill shots always use the Town rig. The mouth animation follows spoken word timing. For the moving counter use the **treadmill** action, a starting label such as `$1,245` and automatic effects. The counter resets to the label at each cut. Use a wide camera for the moving dollar popups.

## Try a multi-character scene

Run `npm run scene` to render `episodes/handover.json` to `output/handover.mp4`, or open that file in the app. This version 2 format supports several characters, objects and timed events. The AI director produces it from your script. See [the schema](src/scene/schema.ts) and [development notes](DEVELOPMENT.md).

## Find the file you want to edit

| Change | Open |
| --- | --- |
| Character colors and accessories | [Avi](src/characters/Avi.tsx) · [Echo](src/characters/Echo.tsx) · [Luna](src/characters/Luna.tsx) · [Kit](src/characters/Kit.ts) · [Milo](src/characters/Milo.ts) |
| Town characters | [Body](src/characters/TownActor.tsx) · [Head](src/characters/TownHead.tsx) · [Face](src/characters/TownFace.tsx) · [Chef](src/characters/Chef.tsx) |
| Bakery sample | [Episode](episodes/bakery.json) · [Bakery](src/scenes/Bakery.tsx) · [Treadmill](src/props/Treadmill.tsx) · [Steps and counter](src/animation/treadmill.ts) |
| Classic body, expressions and jackets | [Actor](src/characters/Actor.tsx) · [Head](src/characters/Head.tsx) · [Wardrobe](src/characters/wardrobe.ts) |
| Locations | [Lighthouse pier](src/scenes/LighthousePier.tsx) · [Pine valley](src/scenes/PineValley.tsx) · [Night skyline](src/scenes/NightSkyline.tsx) · [Market, day and dusk](src/scenes/Market.tsx) |
| Light, sky and moving details | [Shared scenery](src/scenes/shared.tsx) · [Atmosphere](src/scenes/Atmosphere.tsx) |
| AI instructions, pacing and API calls | [Director](src/ai/director.mjs) · [Script splitting](src/ai/script.mjs) · [Providers](src/ai/providers.mjs) |
| Character gestures and footsteps | [Movement](src/animation/Movement.ts) · [Walk](src/animation/walk.ts) |
| Narration, download and word timestamps | [Kokoro](src/audio/kokoro.mjs) |
| Cue rules, effects and mix | [Effects](src/audio/effects.mjs) · [Mix and timing](src/audio/score.mjs) |
| Highlighted captions | [Grouping and timing](src/audio/captions.ts) · [Word styles](src/audio/WordCaptions.tsx) |
| Voice and volume controls | [Sound panel](app/Sound.jsx) |
| Scene events, state and cameras | [Schema](src/scene/schema.ts) · [Compile](src/scene/compile.ts) · [Evaluate](src/scene/evaluate.ts) |
| Labels and project settings | [Reel](src/Reel.tsx) · [Timeline](src/timeline.ts) |
| Editable films | [30 seconds](episodes/signal.json) · [2 minutes](episodes/loop.json) |
| Editor and desktop controls | [Interface](app/ui.jsx) · [Styles](app/style.css) · [Desktop](app/main.mjs) · [Export](app/export.mjs) |

In VS Code, press **Cmd + P** and type a name like `Avi`, `NightSkyline` or `director`. Edit the source files above. The app regenerates `build/` when you launch it.

## OpenFrame desktop

This edition includes a shot editor, a local renderer, a prompt director and two editable short films. Each cut shows one character. Save the project to keep editing or export a vertical H.264 MP4 with optional narration, timed captions and effects. Manual editing and the examples work without an API key.

## Open it on your Mac

1. If you already have a clone, close the running app and run `git pull --ff-only` from your OpenFrame folder on `main`. For a fresh copy, clone the repo or extract the ZIP into a new folder.
2. Open the **OpenFrame** project folder in VS Code. Its top level contains **app**, **src**, **scripts**, **episodes** and **package.json**.
3. Choose Terminal → New Terminal. Use Node 24. Allow internet access for the first dependency and browser downloads.

```sh
npm ci
npm run check
npm run desktop
```

Run `npm ci` again whenever dependencies change. For everyday use, launch with `npm run desktop` or your existing launcher. Close Electron before restarting it after code changes.

## Make your first narrated video

1. Open **30s sample** and click **Voice & sound** beside Preview. The first time you open the panel it suggests Heart, highlighted words and automatic effects. Choose **Build audio** to use them. Press play when the word and cue counts appear.
2. Edit a **Caption** to change the spoken line. A blank caption leaves room for action without speech. Use **Top label** for a time, sign or visual joke. The narrator skips labels. English works best with numbers written out.
3. In **Shot effect**, keep Automatic or choose Pop, Ding, Boing, Thump, Whoosh or None. Automatic follows foot contacts, jumps, reactions, gestures and changes of location. Effects get quieter during speech.
4. For a reveal, type “I found the key!” and put “GOLD” in Top label. Choose Ding and set **Label & effect timing** to **4 · key!**. The label appears and the sound starts on that word. Selecting a word replaces automatic movement sounds with one accent on that shot. Editing the line resets its word selection.
5. Choose **Build audio for preview** after a change, or go straight to **Export MP4**. Export prepares any missing audio first. Save the project to keep the timing and settings. Older projects stay silent until you enable sound.

For a video from your own script, see **Turn a script into a video** below. The editor builds its sound and captions as soon as the scenes arrive.

### What runs locally

- Narration uses Kokoro on the CPU. First use fetches about 93 MB from Hugging Face. A second US English voice needs about 0.5 MB more. Downloads are verified and cached in `~/.cache/openframe/kokoro-v1`. Set `OPENFRAME_VOICE_CACHE` to change the directory. The cached narrator works offline. Only the optional AI director needs a provider key. No Python installation is required.
- **Voice & sound** has two voices, speed from 0.85× to 1.4×, separate volume sliders, and four caption styles. With narration off, visible captions use the full line. Set voice volume to zero to keep word timing without audible speech. Effects-only mode works without any model download.
- Speech generates its own word timings. Captions group up to three words, highlight the active one and pause at sentence breaks. Each line gets 50 ms before speech and at least 120 ms after it. If a line runs long, the editor borrows spare frames from other shots while preserving total runtime. If there is too much text, shorten it, increase speech speed or use **Fit length**. The editor reports the time needed instead of cutting a line.
- The desktop process mixes one 48 kHz stereo WAV, uses it for the preview and encodes it as AAC for the MP4. Changing the camera, costume or caption style can reuse that mix. Project JSON contains settings and shots only. Opening a saved file on another computer can require the model download again.
- The desktop editor and `demo:audio` prepare sound before Remotion renders. Direct Remotion commands such as `npm run draft` use the original visual sample. See [credits and licenses](THIRD_PARTY_NOTICES.md) for the adapted pipeline. Effects are synthesized and there is no background music.

## Make a 60-second film

1. Start with **30s sample** for ten shots or **2m sample** for forty. **New** starts with a single three-second shot.
2. Click any shot to jump to it. Pick its character, jacket, setting, movement and camera. Type up to 12 characters in the top label and 44 in the caption. Use the on-screen player to check each cut.
3. Use **+ Add shot** to insert a shot after the selection. Duplicate a shot to preserve a character’s outfit and setting. Move it with ↑ or ↓. Delete removes the selected shot.
4. Type **60** under Target (s), then click **Fit length**. The readout should show **1800 frames**. This changes the timing of the existing shots. It never writes new scenes. For more story, add more shots or generate a new storyboard. The 2m example starts at the time limit. Shorten it before adding more shots.
5. Adjust the Seconds field for a single shot and press Enter. This changes the total. Use Fit length once more if needed. Keep at least half a second per shot.
6. Click **Save project** and choose a new JSON file. Reopen it later using **Open project**. The file stores the edited episode, including costume choices and frame counts. It excludes login details and the generation prompt. Save before replacing a storyboard.
7. Choose **540p** to test or **1080p** for a final 1080 × 1920 render. Click **Export MP4** and choose a fresh filename. Leave the app open until it confirms completion.

## Turn a script into a video

Open **AI director**, paste your whole script (up to 12,000 characters) and click **Make my video**. OpenFrame stages it, records the narration, renders a 1080p MP4 and shows it in `Movies/OpenFrame`. **Only create scenes** stops at the storyboard so you can edit first.

No API key is needed if [Claude Code](https://claude.com/claude-code) or Codex is installed and signed in on your computer; it uses that plan. You can also choose OpenAI, Anthropic or Gemini with your own key and a model ID that supports structured JSON output.

Write the scenes in order with the surroundings and what happens:

> Scene 1: a busy market. Kit walks up to a fruit seller.
> Narrator: Kit only wanted one apple.
> (The seller hands him the apple.)
> Kit says: "Thanks!"

Your wording is kept exactly. The narrator reads it unless the script says a character speaks. Labels are optional; plain prose is read as narration. Each scene lasts as long as its line and actions need, up to two minutes in total. Characters and places currently come from the built-in cast and sets, and the notes above the storyboard list anything that had no match or was left out.

Click a scene to change its location, camera, speaker, lighting or line, or to remove an action. The script goes to the assistant or provider you chose. API charges apply only with a key. If the answer is unusable the editor keeps the old project. Clear your key with **Forget key**.

### Add a costume or a set

For a new jacket, add the color name to colors in src/timeline.ts and the matching hex value to palette in [wardrobe.ts](src/characters/wardrobe.ts). The editor builds its menu from that list.

For a new character, add the ID to actors in src/timeline.ts, create a file in [characters](src/characters) with its colors, register it in [wardrobe.ts](src/characters/wardrobe.ts), and connect any custom headgear in [Head.tsx](src/characters/Head.tsx). Keep the shoulder, hip and head pivots intact to reuse all nine actions. Give the director a short description of this character in src/ai/director.mjs.

For a new environment, add its ID and display name to locations and placeNames in src/timeline.ts. Create a component in [scenes](src/scenes) and map the new ID in [Scene.tsx](src/scenes/Scene.tsx). Keep the walking lane around x = 0 clear from z = −2.4 to z = 0. Put the floor at y = 0. Use the frame number for moving lights or weather so seeking produces identical poses. Describe the new set to the director, run the checks and restart the app.

### Other commands

- `npm run demo:audio` renders a narrated 30-second MP4 in `output/narrated.mp4` alongside the project JSON, WAV and `narrated.timing.json`. Word times use seconds, cues use frames and shot indexes start at zero. Pass `-- 120` for the full two-minute sample.
- `npm run check:voice` runs the real two-minute speech and timing check and verifies both voices. The first run downloads the model. The regular test suite runs offline.
- `npm run demo` renders the 30-second sample into output/demo.mp4 and writes its JSON.
- `npm run demo -- 120` renders the 40-shot sample. Both demo commands reuse the same output paths.
- `npm run studio` opens the sample in Remotion Studio for scene development.
- `npm run validate -- episodes/loop.json` lists the frame range of each shot.
- `npm run check` runs TypeScript checks on src and the Node tests. Run `npm run build` to bundle the desktop code.

The original example JSON files are included and retain their default actor and location unless a shot specifies its own.
