# Story Studio · Director Lab Extended

This edition includes a shot editor, a local renderer, a prompt director and two editable short films. Each cut shows one character. Save the project to keep editing or export a silent, vertical H.264 MP4. Manual editing and the examples work without an API key.

## Open it on your Mac

1. Extract the ZIP into its own folder. Keep the previous copy of your project, especially if you have modified it.
2. Open the **DirectorLab-Extended** folder in VS Code. Its top level contains **app**, **src**, **scripts**, **episodes** and **package.json**.
3. Choose Terminal → New Terminal. Use Node 24. Allow internet access for the first dependency and browser downloads.

```sh
npm ci
npm run check
npm run desktop
```

Expect 20 passing tests. After the first install, launch with just `npm run desktop`. If Electron is running, close its window before restarting it after code changes. The development window still uses the Story Studio name.

## Make a 60-second film

1. Start with **30s sample** for ten shots or **2m sample** for forty. **New** starts with a single three-second shot.
2. Click any shot to jump to it. Pick its character, jacket, setting, movement and camera. Type up to 12 characters in the top label and 44 in the caption. Use the on-screen player to check each cut.
3. Use **+ Add shot** to insert a shot after the selection. Duplicate a shot to preserve a character’s outfit and setting. Move it with ↑ or ↓. Delete removes the selected shot.
4. Type **60** under Target (s), then click **Fit length**. The readout should show **1800 frames**. This changes the timing of the existing shots. It never writes new scenes. For more story, add more shots or generate a new storyboard. The 2m example starts at the time limit. Shorten it before adding more shots.
5. Adjust the Seconds field for a single shot and press Enter. This changes the total. Use Fit length once more if needed. Keep at least half a second per shot.
6. Click **Save project** and choose a new JSON file. Reopen it later using **Open project**. The file stores the edited episode, including costume choices and frame counts. It excludes login details and the generation prompt. Save before replacing a storyboard.
7. Choose **540p** to test or **1080p** for a final 1080 × 1920 render. Click **Export MP4** and choose a fresh filename. The saved video contains no audio. Leave the app open until it confirms completion.

## Generate a new storyboard

Open **AI director**. Choose a supported provider, enter a model ID that accepts structured JSON, and enter your own API key. Use key keeps the credential for this session. Generate is the first live connection check. Choose a lead, first location and duration of 5–120 whole seconds. Enter a short story and click **Generate storyboard**.

Example prompt for 60 seconds

> Avi hears three beeps from the lighthouse. Luna finds a clue in the pines. Follow them up to the city roof, where Echo is trying to wish the moon a happy birthday. Keep the dialogue short and give the ending a visual punch line.

The director requests roughly one shot per three seconds. Actual model output can vary. The app enforces the chosen runtime. The provider receives your prompt, instructions and selected settings, and API charges may apply. If it refuses, truncates the answer or returns an invalid plan, the editor keeps the old project. Check model access and try a shorter story before spending another call. Clear your key in the director panel with **Forget key**.

## Where to make your own upgrades

| File | What it controls |
| --- | --- |
| src/timeline.ts | Allowed characters, settings, moves, camera names, shot format, 30 fps timing, 60-shot and 120-second limits |
| src/Actor.tsx | Character proportions, outfits, eye shapes, pilot goggles, cat hood and robot console |
| src/Movement.ts and src/walk.ts | Gestures, foot placement, blinks, breathing and jump motion |
| src/Locations.tsx and src/Town.tsx | Pier, mountains, roof, market, light sources and environmental animation |
| src/Reel.tsx | Choosing the set and actor per shot, camera motion and text overlays |
| app/director.mjs and app/providers.mjs | Model instructions, request formats and conversion to a timed shot list |
| app/ui.jsx and app/style.css | Shot controls, editing, preview and the director form |
| app/main.mjs, app/preload.cjs and app/export.mjs | Local file dialogs, key handling and video export |
| episodes/signal.json and episodes/loop.json | The 30-second and two-minute sample films |

### Add a costume or a set

For a new jacket, add the color name to colors in src/timeline.ts and the matching hex value to palette in src/Actor.tsx. The editor builds its menu from that list.

For a new character, add the ID to actors in src/timeline.ts, define its palette in looks in src/Actor.tsx, and branch in Head for a new silhouette. Keep the shoulder, hip and head pivots intact to reuse all nine actions. Give the director a short description of this character in app/director.mjs.

For a new environment, add its ID and display name to locations and placeNames in src/timeline.ts. Add a set function and a matching route in ScenicSet in src/Locations.tsx. Keep the walking lane around x = 0 clear from z = −2.4 to z = 0. Put the floor at y = 0. Use the frame number for moving lights or weather so seeking produces identical poses. Describe the new set to the director, run the checks and restart the app.

### Other commands

- `npm run demo` renders the 30-second sample into output/demo.mp4 and writes its JSON.
- `npm run demo -- 120` renders the 40-shot sample. Both demo commands reuse the same output paths.
- `npm run studio` opens the sample in Remotion Studio for scene development.
- `npm run validate -- episodes/loop.json` lists the frame range of each shot.
- `npm run check` runs TypeScript checks on src and the Node tests. Run `npm run build` to bundle the desktop code.

The original example JSON files are included and retain their default actor and location unless a shot specifies its own. Any local edits in a separate checkout must be merged by you. Start with a separate folder and bring compatible episode files over using Open project. Do not copy old build or node_modules folders into this edition.
