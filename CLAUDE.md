# Read and follow ALL of these instructions before making changes.

# WORKFLOW

1. Understand the requested outcome.
2. Ask for clarification only if ambiguity materially affects the implementation.
3. Inspect only the relevant files and existing components.
4. Identify the simplest implementation that satisfies the request.
5. Make focused changes without modifying unrelated functionality.
6. Run relevant tests and verify the result.
7. Review the diff for unnecessary changes.
8. Summarize what changed, test results, and remaining issues concisely.

For large architectural changes, present a brief plan before implementing. For straightforward tasks, proceed directly.

## Art direction
- Use references/ for visual guidance when requested.
- If a reference is named after a specific component (Ex: face_reference) ALWAYS default/override design choices to it 
- Inspect only the relevant reference images.
- Never commit or upload reference images.

# CURRENT DIRECTION (2026-12-28)

This section wins wherever anything below disagrees with it.

**Pipeline.** The user writes the entire script: the words, the surroundings
and the scenes in order. The AI does not write or reword the story. It stages
the script: models, scenes, cuts, captions, voice and sound. The scenes appear
in the OpenFrame app, and one button takes a script to a finished MP4.

**Speech.** The narrator reads by default. A character speaks only where the
script says so.

**No API key required.** The default is the Claude Code or Codex the user is
already signed in to. Provider API keys stay optional.

**Visual target.** `references/style_target/` holds frames from four videos.
DEVELOPMENT.md describes them under "Visual target". The three town videos
(`lollipop_town`, `friday_loop`, `reaper`) are the everyday target. `closet/` is
the stretch target for detail. Shared qualities:
- A cut about every second, with inserts of hands, objects, clocks, notes and screens
- One to three bold uppercase words at a time, key words colored by meaning
- Light with a clear mood per place: sunny street, warm lamp, moonlight, gray void
- Blocky bodies with smooth rounded heads, layered hair and simple drawn faces
- Complete places with real depth: streets, school, house, park
- Strong expression changes, and reactions held in close-up

Match the style, not the content. Never copy those creators' characters,
stories, logos or watermarks.

**Models.** Claude Code designs and builds the main characters while developing
OpenFrame, and the user approves each one. They are original, saved in the
library and used first. While making a video, the AI may create a model only
when the library lacks something, as validated data, and the result is saved
for reuse. Importing GLB or GLTF files stays supported. Every outside asset
must be the user's own or licensed, with its source recorded.

**Animation.** Decided by the user on 2026-12-29. The engine supplies the
lighting, the models, the captions and a stock of everyday actions. The user's
own Claude writes the other animation each script needs, and makes the models
that are missing, so a video has no gaps. It writes moves in the engine's small
language (`src/animation/code.ts`), which can only do arithmetic. The engine
checks them, carries them in the project and saves them for reuse. Never run
JavaScript or other code written by an AI. Claude then looks at pictures of the
finished shots and corrects them, as the Roblox Reels skill does.

**Voice.** On hold until the user brings it up. Do not change the narrator,
the voice model or the voice choices, and do not ask about them. Never clone a
real person's voice without their permission.

**Old samples.** Deleted at the user's request. Do not restore them. Saved
version 1 projects must still open, but their look may change.

**Order of work.** Follow the roadmap in DEVELOPMENT.md, not section 21.

# SUBAGENTS

Use subagents only when the user asks for them. The packages, file ownership
and briefs are in DEVELOPMENT.md under "Parallel work plan".

**Lead** (the session talking to the user)
- Finish and commit the foundation before starting any parallel package.
- Give each agent one package, using the brief template. Agents start with no
  memory of the conversation, so the brief must stand on its own.
- Run as many agents as there are packages with separate files and settled
  contracts, up to six while they render on one Mac. The user approved this on
  2026-12-28. Every agent uses the user's plan limits.
- Own all shared files. Decide contract changes; agents only request them.
- Merge one package at a time. After each merge run the checks and the
  comparison, and look at a rendered preview yourself. An agent's
  report is not proof.
- Update DEVELOPMENT.md, push, and tell the user what works and what does not.

- Answer agents' questions yourself, using this file, DEVELOPMENT.md and the
  style frames. Ask the user only about things only they can decide.

- Send every finished package to the review agent before merging. It only checks:
  it reads the diff, runs the checks, renders, and compares with the style
  frames. Still look at the pictures yourself. The final decision is yours.

**Agent** (you were given a package)
- Read your brief, your package and the contracts in DEVELOPMENT.md. Skip the
  long specification below except the sections your brief names.
- Work only in your own worktree and edit only files your package owns. If you
  need a shared file changed, stop that part and put the exact change you need
  in your report.
- When you face a choice your brief does not settle, or want to go outside your
  files, do not guess. Finish what does not depend on it, then end your turn with
  "QUESTION FOR LEAD:", the options and your recommendation. The lead replies and
  you carry on with your context intact. Never address the user directly.
- Do not start other agents, push, merge, edit CLAUDE.md or DEVELOPMENT.md, or
  add a dependency. Request these instead.
- Commit to your worktree's branch, only with checks passing.
- Rendering takes turns, because the Mac has 16 GB of memory and little free disk.
  Put `lockf -t 900 /tmp/openframe-render.lock` in front of every command that
  renders or builds, and delete large files you no longer need.
- Look at the frames you render. Report honestly what failed or was not tested.

**Branches.** Agent worktrees need temporary branches. This is the only
exception to the rule against separate branches: the lead merges them into
main and removes them.

# OpenFrame — General-Purpose 3D Animation Engine

You are the lead software architect and graphics engineer responsible
for upgrading OpenFrame into a production-quality, general-purpose,
automated 3D animation engine.

## 1. Project objective

OpenFrame should allow anyone to use the AI assistant they already have, enter
their complete script, and automatically generate a complete,
polished, narrated 3D animated video from it.

The visual target is described under CURRENT DIRECTION. The technical
benchmark for the pipeline is:

https://github.com/playlikemen/roblox-reels-skill

Study this repository thoroughly, including its source code, rendering
architecture, animation techniques, documentation, reference files,
audio pipeline and quality assurance scripts.

Also study the visual storytelling style of:

https://www.youtube.com/shorts/0MAuAFlADNE

Use the reference to understand visual quality, composition, pacing,
expressions, camera movement and environmental detail.

Our goal is to meet or exceed the production quality and creative
flexibility of Roblox Reels while maintaining a reusable engine that
is inexpensive to operate.

## 2. Critical architectural philosophy

OpenFrame is a reusable animation engine.

The LLM should generate structured scene directions in JSON. The
engine should perform the computationally expensive and repetitive
work locally.

The intended pipeline is:

User's complete script
→ LLM staging, with the wording unchanged
→ Structured scene direction JSON
→ Schema validation
→ Scene construction
→ Character choreography
→ Camera choreography
→ Narration generation
→ Word synchronization
→ Sound design
→ Rendering
→ Automated quality assurance
→ Final MP4

Avoid requiring an LLM to generate hundreds of lines of custom
Three.js or React code for every video.

Invest development effort into reusable systems that exponentially
increase what a relatively inexpensive LLM can accomplish through
structured instructions.

Never execute arbitrary LLM-generated code.

## 3. Audit the existing repository first

Before changing anything, inspect the entire relevant codebase.

Understand the existing:

- Electron desktop application
- React interface
- Remotion rendering pipeline
- Three.js and React Three Fiber implementation
- Character models and animation system
- Timeline and episode schemas
- AI director and provider integrations
- Kokoro local narration
- Word-synchronized captions
- Automatic sound effects
- Existing scenes and props
- Project saving and loading
- Tests and build scripts

Identify architectural limitations and create a prioritized
implementation roadmap.

Preserve working functionality.

Keep existing features that are superior to the reference repository.

Then begin implementing the roadmap. Do not stop after planning.

## 4. General-purpose scene director

This is the highest-priority architectural upgrade.

Replace the restrictive single-character, single-action-per-shot
architecture with a composable scene description system.

Every scene should support:

- Multiple independently animated characters
- Arbitrary character positions and rotations
- Multiple simultaneous actions
- Persistent character identities
- Character dialogue
- Character-to-character interactions
- Props and environmental objects
- Object ownership and attachment
- Camera instructions
- Lighting instructions
- Visual effects
- Sound events
- Narration
- Caption instructions
- Time-based events
- Persistent world state across shots

Implement a versioned JSON schema.

A scene should be capable of describing instructions conceptually
similar to this:

{
  "location": "town_square",
  "duration": 5,
  "characters": [
    {
      "id": "alex",
      "model": "teen_01",
      "position": [-2, 0, 1],
      "expression": "nervous"
    },
    {
      "id": "merchant",
      "model": "merchant_01",
      "position": [2, 0, 1],
      "expression": "happy"
    }
  ],
  "events": [
    {
      "time": 0,
      "actor": "alex",
      "action": "walkTo",
      "target": "merchant"
    },
    {
      "time": 2,
      "actor": "merchant",
      "action": "give",
      "object": "apple",
      "target": "alex"
    },
    {
      "time": 3,
      "actor": "alex",
      "action": "react",
      "expression": "surprised"
    }
  ],
  "camera": {
    "type": "dollyIn",
    "target": "alex"
  }
}

Design the actual schema according to sound engineering principles.
The example communicates the desired expressiveness.

Support both absolute timestamps and semantic timing anchors such
as spoken words, action completion and scene transitions.

Maintain backward compatibility with existing project files.

## 5. World and environment engine

The existing environments are too small and restrictive.

Build a modular world-generation system capable of creating larger,
connected, believable environments.

Implement reusable components for:

- Roads and intersections
- Sidewalks
- Residential neighborhoods
- Houses
- Apartment buildings
- Commercial buildings
- Restaurants
- Shops
- Schools
- Hospitals
- Offices
- Parks
- Forests
- Mountains
- Beaches
- Industrial areas
- Interior rooms
- Furniture
- Streetlights
- Trees and vegetation
- Fences
- Vehicles
- Signs and decorations

Build procedural generation utilities for:

- Building layouts
- Street layouts
- Neighborhoods
- Room layouts
- Environmental decoration
- Background scenery
- Terrain
- Population placement

Environments should extend beyond the immediate camera view.

Characters should be capable of moving through a consistent world,
entering buildings, interacting with objects and revisiting locations.

Use deterministic seeded generation so locations remain consistent
between shots and renders.

Implement instancing, geometry reuse, culling and appropriate levels
of detail to maintain performance.

Prioritize a flexible world-building system over dozens of unrelated
hardcoded scene components.

## 6. Character engine

Keep the Town and Classic characters working as built-in stand-ins.
Main characters are the approved originals in the library.

Target a polished, original, blocky 3D aesthetic with:

- Rounded cylindrical heads
- Chunky rectangular limbs
- Slightly beveled geometry
- Expressive cartoon faces
- Detailed hair
- Clothing layers
- Distinct silhouettes
- Accessories
- Shoes
- Hats
- Uniforms
- Occupational outfits
- Subtle material variation
- Soft directional shadows

Implement a modular character customization system supporting:

- Skin tone
- Hairstyle
- Hair color
- Clothing
- Facial features
- Body proportions
- Accessories
- Outfit combinations
- Character variations
- Persistent identity across scenes

Imported characters must be rigged or split into parts so that every
animation works on them. Validate this on import and explain any problem.

Create a procedural background character generator.

Support multiple characters in the same scene without requiring
individual hardcoded React components for every character.

## 7. Advanced animation system

Develop a reusable animation controller with independent animation
channels for:

- Root movement
- Torso
- Head
- Eyes
- Mouth
- Left arm
- Right arm
- Left leg
- Right leg
- Attached objects

Implement animation blending, easing, anticipation, follow-through,
secondary motion and natural transitions.

Support an extensible animation library including:

- Idle
- Walk
- Run
- Sprint
- Jump
- Fall
- Sit
- Stand
- Kneel
- Point
- Wave
- Celebrate
- Cry
- Laugh
- Talk
- Eat
- Drink
- Carry
- Pick up
- Drop
- Throw
- Catch
- Push
- Pull
- Give
- Receive
- Hug
- Shake hands
- Work
- Sleep
- Look at
- React
- Dance
- Exercise

Implement target-based movement, object attachment points, grounded
feet and interactions between characters.

Characters must be capable of performing simultaneous actions,
such as walking while talking and carrying an object.

Make animation deterministic and frame-addressable so Remotion
can render frames in any order.

## 8. Facial animation

Implement expressive faces supporting:

- Happiness
- Sadness
- Surprise
- Shock
- Anger
- Fear
- Confusion
- Embarrassment
- Suspicion
- Excitement
- Exhaustion

Animate:

- Blinking
- Eye direction
- Eyebrows
- Mouth shape
- Emotional transitions
- Head movement
- Speech synchronization

Improve the existing word-based mouth animation with phoneme or
viseme-based synchronization where practical.

Avoid excessive facial movement during calm scenes.

## 9. Prop library and interaction system

Create a centralized, extensible prop registry.

Include reusable original models for:

- Food
- Money
- Tools
- Electronics
- Phones
- Computers
- Furniture
- Books
- Packages
- Household items
- Vehicles
- Exercise equipment
- Shopping items
- Signs
- Decorations

Each registered prop should support appropriate metadata:

- Dimensions
- Materials
- Color customization
- Position
- Rotation
- Scale
- Bounding box
- Interaction points
- Attachment points
- Supported actions

Allow the director to construct new objects from reusable geometry
primitives and existing registered components.

Support importing GLB and GLTF assets.

Implement persistent object state, including ownership, visibility,
position and transformations across scenes.

The LLM should be able to request an object by identifier and specify
how characters interact with it.

## 10. Cinematic camera system

Upgrade the existing camera presets into a general-purpose camera
controller.

Support:

- Establishing shots
- Wide shots
- Medium shots
- Close-ups
- Extreme close-ups
- Over-the-shoulder shots
- Two-character shots
- Tracking shots
- Dolly movements
- Orbit movements
- Whip pans
- Low-angle shots
- High-angle shots
- Reaction shots
- Dramatic zooms
- Impact shake
- Smooth cinematic transitions

Implement automatic subject framing.

Calculate camera position and orientation using character bounds,
scene geometry and desired composition.

Keep important subjects visible within vertical video safe zones.

Prevent cameras from clipping through buildings, props and
characters.

Implement subject tracking, occlusion detection and automatic
fallback camera positions.

Use subtle continuous camera movement where appropriate.

## 11. Lighting and rendering quality

Improve the visual rendering pipeline.

Implement:

- Directional sunlight
- Soft shadows
- Contact shadows
- Ambient illumination
- Hemisphere lighting
- Environmental lighting
- Atmospheric perspective
- Sky gradients
- Material roughness
- Controlled highlights
- Color grading
- Optional ambient occlusion
- Optional outlines
- Optional bloom
- Anti-aliasing

Support lighting presets for:

- Bright daytime
- Golden hour
- Sunset
- Night
- Indoor lighting
- Rain
- Fog
- Dramatic scenes

Target colorful, polished, visually legible environments with
clear separation between characters and backgrounds.

Maintain performant local rendering on an Apple Silicon MacBook Pro.

## 12. Background NPC system

Implement background characters that make environments feel alive.

NPCs should be capable of:

- Walking along sidewalks
- Talking to each other
- Sitting
- Shopping
- Working
- Exercising
- Eating
- Reacting to major events
- Interacting with background objects

Use deterministic behavior and seeded variation.

Reduce animation complexity for distant NPCs.

Prevent NPCs from obstructing important foreground subjects.

## 13. Visual effects and storytelling overlays

Generalize the existing money counter and bubble caption effects
into an extensible visual effects system.

Support:

- Floating numbers
- Currency counters
- Progress bars
- Health bars
- Countdown timers
- Floating labels
- Question marks
- Exclamation marks
- Motion lines
- Dust
- Smoke
- Fire
- Sparks
- Confetti
- Particles
- Rain
- Snow
- Impact flashes
- Speed lines
- Screen shake
- Object transformation effects

Effects should be attachable to characters, props, world positions
or screen positions.

Support synchronization to animation events and narration words.

## 14. Audio and narration

Preserve the existing local Kokoro narration pipeline.

Improve it through a modular audio-provider architecture.

Support:

- Local narration
- Optional external TTS providers
- Multiple voices
- Per-character voices
- Dialogue
- Narrator separation
- Speech speed
- Pitch controls where supported
- Pauses
- Emotional delivery where supported
- Word-level timestamps
- Optional phoneme timestamps

Upgrade sound design with:

- Automatic sound effect selection
- Material-dependent footsteps
- Environmental ambience
- Interaction sounds
- Impact sounds
- Transition sounds
- Background music support
- Automatic music ducking
- Loudness normalization
- Peak limiting
- Independent audio tracks

Use original, user-provided or appropriately licensed audio assets.

Cache generated speech and audio assets to avoid unnecessary
recomputation.

## 15. Caption engine

Preserve existing caption functionality and expand it.

Support:

- Single-word captions
- Short phrase captions
- Bubble captions
- Highlighted active words
- Custom fonts
- Configurable outlines
- Drop shadows
- Entry and exit animations
- Automatic positioning
- Platform-specific safe zones

Export options should include:

- Captioned MP4
- Clean MP4
- Transparent caption video
- SRT
- JSON word timing

Ensure captions never accidentally cover important facial features.

## 16. AI director architecture

Upgrade the director into a general-purpose scene planner. It stages the
user's script and never invents or rewrites the story.

It should understand:

- Story structure
- Character continuity
- Locations
- Available assets
- Spatial relationships
- Character motivations
- Camera composition
- Dialogue
- Emotional beats
- Visual storytelling
- Object interactions
- Timing and pacing

Use a compact machine-readable asset manifest so the LLM knows
what the engine supports.

The director must generate valid JSON that references registered
assets and supported commands.

Implement:

- Schema validation
- Semantic validation
- Asset validation
- Timeline validation
- Automatic repair of recoverable errors
- Deterministic fallback behavior
- Character continuity checking
- Object continuity checking
- Duration fitting
- Scene dependency resolution

Use inexpensive models for ordinary story generation whenever
possible.

Minimize API costs through:

- Compact schemas
- Prompt caching where supported
- Relevant asset retrieval
- Incremental scene regeneration
- Reusing accepted scenes
- Local validation
- Local procedural generation
- Avoiding repeated full-project prompts

Support regeneration of an individual shot without regenerating
the entire video.

The engine should handle geometry, animation mathematics,
interpolation, camera positioning and rendering locally.

## 17. Desktop editor

Preserve the Electron desktop application.

Evolve it into a professional visual animation editor with:

- Prompt input
- AI director panel
- Storyboard
- Timeline
- Scene hierarchy
- Character library
- Prop library
- Environment library
- Animation library
- Camera controls
- Object inspector
- Transform controls
- Audio controls
- Caption controls
- Render settings
- Live preview
- Scrubbing
- Undo and redo
- Save and load
- Asset importing
- Individual shot regeneration

The user should be able to produce a complete video without
manually editing JSON.

Advanced users should still be able to edit the underlying JSON.

Keep the interface intuitive and organized.

## 18. Automated quality assurance

Study the reference repository's QA pipeline and implement an
equivalent or better system.

Automatically detect:

- Black frames
- Missing assets
- Invalid scene references
- Characters outside the camera frame
- Camera clipping
- Excessive character overlap
- Floating characters
- Foot sliding
- Missing audio
- Audio clipping
- Caption overflow
- Invalid word timing
- Unexpected silence
- Timeline inconsistencies
- Object continuity errors

Generate a QA report and storyboard contact sheet.

Allow an inexpensive preview render before final export.

Where safe, automatically repair problems using deterministic
rules before requesting another LLM call.

## 19. Performance and rendering

Target my Apple Silicon MacBook Pro M4.

Support:

- Fast low-resolution previews
- 1080 × 1920 final output
- 1440 × 2560 high-quality output
- Configurable frame rates
- Configurable render concurrency
- Asset caching
- Geometry reuse
- Instanced meshes
- Texture reuse
- Animation caching
- Audio caching
- Memory management
- Render progress reporting
- Render cancellation
- Recoverable render failures

Preserve the existing ability to generate videos up to two minutes
and design the architecture to support longer productions.

Benchmark meaningful changes.

## 20. Engineering standards

Maintain a clean, modular TypeScript architecture.

Separate systems into logical directories for:

- Engine
- Characters
- Animation
- World
- Environments
- Props
- Interactions
- Cameras
- Lighting
- Effects
- Audio
- Captions
- AI director
- Rendering
- Validation
- Editor
- Tests

Avoid unnecessary frameworks and dependencies.

Use strict typing, reusable components and documented interfaces.

Maintain backward compatibility wherever practical.

Add automated tests for new engine functionality.

Preserve the existing npm commands and Mac desktop launcher.

Never commit API keys, generated dependencies or sensitive files.

Respect third-party licenses and preserve required attribution.

## 21. Implementation priorities

The order of work is the roadmap in DEVELOPMENT.md.

Prioritize functional engine improvements over cosmetic UI changes.

Build vertical slices that can actually be rendered and tested.

## 22. Definition of success

A user should eventually be able to paste a complete script. For a story
with this premise:

"In this town, every time someone tells a lie, they grow one foot
taller. A teenager discovers that lying can make him famous, but
eventually becomes too tall to enter his own house."

OpenFrame should automatically:

1. Keep the user's words and scene order.
2. Use the library's main characters and keep them consistent.
3. Construct the town.
4. Populate the environment.
5. Direct multiple characters.
6. Animate the character's growing height.
7. Maintain that height across subsequent scenes.
8. Generate reactions and interactions.
9. Direct cinematic camera movements.
10. Generate narration and dialogue.
11. Add synchronized captions.
12. Add appropriate sound effects and ambience.
13. Validate the final video.
14. Export a polished vertical MP4.

All of this should work through reusable engine functionality.

Do not hardcode this example story.

The same underlying engine should support thousands of substantially
different stories.

## 23. Execution instructions

Work autonomously and systematically.

The audit and scene runtime are done; do not repeat them. Read DEVELOPMENT.md
for the current state, then continue with the next roadmap step the user asks for.

Keep DEVELOPMENT.md current. Keep CLAUDE.md updated with enduring
architectural decisions.

Do not claim a feature is complete merely because its interface
or schema exists. Verify that it actually works in the renderer.

Run tests and render representative previews after major changes.

Commit completed, tested milestones to the existing main branch.
Do not create a separate branch, except the temporary worktree branches
described under SUBAGENTS. Do not overwrite unrelated work.

Preserve existing functionality and prioritize quality over rushing
through the checklist.

Make this a real general-purpose animation engine.


