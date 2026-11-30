# Hexfield

A billiard particle sim where the trails are the memory. Live at **https://hexfield.org** (also /sim), with the game Hexfield 1 at /1.

Open `index.html` in a browser to run it solo. No build step.

## How the memory works

- **Phase memory:** the table is split into 128×128 cells, each with 12 heading bins of 15°. A particle can enter a cell only on a heading the cell hasn't used in its current layer. If that heading is taken, the particle turns to the nearest unused one, and the turn shows as a kink in the light.
- **Layers:** once a cell has used all 12 headings, it opens a new layer and they become available again. A heading only repeats after every other heading in that cell has had its turn, so a field can run forever without stalling. Forced passes stay around 1% even past a million steps.
- **Bounce memory:** each wall spot × outgoing heading happens once per layer. A repeated bounce gets bent to the nearest unused angle.
- **Design memory:** skipped fields go to a local archive with a fingerprint (12×12 regions × 6 headings). If a running field correlates more than 40% with an archived one, its particles are jolted onto new headings. A field that still echoes when skipped is rejected.
- **Fields run until you skip them.** The solo field is saved to IndexedDB every few seconds, so a reload resumes it.

## Depth mode (3D)

The default space is **Depth**. The table is extruded into a tunnel and drawn on the GPU (WebGL2). You can orbit it: drag to turn, scroll or pinch to zoom, double-click or press `H` to return to the one-point view.

- **Trails are real lines in space.** The simulation sends a segment wherever a path turns, and the page keeps every segment in a GPU buffer (up to 2.4M on desktops with 8 GB or more).
- **A light buffer, so dense areas don't turn white.** New light is added to a floating-point buffer each frame, faded by the afterglow, and tone-mapped with automatic exposure that keeps each colour's hue. When the camera moves, the buffer is redrawn from the stored geometry.
- **Memory needles.** Each memory cell draws a short line for every heading it has spent in its current layer, so the constraint memory reads as lines in space. They live in their own buffer and combine as "brightest wins", so they can't pile up into white. Density can be every cell, every 2nd or every 3rd. They refresh at most once a second, and less often on slow machines.
- **Depth memory:** 40×40 cells across, 16 undirected headings spread over the sphere, with the same layered no-repeat rule as the flat table.
- **Stills:** "Save still" renders a 4096 px PNG from the stored geometry.
- **Isometric view** (button, or `I`): a true isometric camera, 45° round and 35.26° down, with a parallel projection so depth doesn't shrink anything and parallel paths stay parallel. You can still drag to orbit; `H` returns to the one-point view.

## Layers working together

A field holds 1–4 layers, each with its own table, palette, blend and colour rule. In depth mode they can be stacked as slabs along the tunnel or overlaid in one volume. Each layer follows the no-repeat rules on its own, and on top of that:

- **No two layers may hold the same structure at once.** The layer that formed it later has it banned.
- **Emergent structures** appear only in the combined picture and in no single layer. They're recorded as collaboration discoveries and credited to the layers by ink share.
- **Layers that drift more than 40% alike** (by fingerprint correlation) get pushed apart: the one with less credit is jolted onto new headings.
- **The judge** scores the whole group: (unique structures + 3 × emergent − ½ × shared − ⅕ × cross-bans) × (½ + ½ × diversity) × (1 − forced-pass rate). Each layer's share of the credit is shown in the Collaboration panel, alongside a similarity matrix.

## Performance

- The simulation runs in a Web Worker, so the page only draws, and saving and compression happen in the worker too.
- Speed goes from 0.5× to 256×, plus Max, which steps as fast as the device allows: around 10,000 steps a second for 3 layers × 24 particles in testing.
- Particles go up to 256 per layer. Collisions use sort-and-sweep to stay fast.
- Flat fields whose blends the GPU supports (Additive, Screen, Lighten, Paint over) are drawn on the GPU too. The other eight blends use a 2D canvas fed from a budgeted queue, so a fast field can't freeze the page.

## Structure in the 2D overlay

The picture is everything projected flat on top of itself, so a second memory reads it. It covers 32×32 screen regions × 12 drawn-line directions, holding recent ink that decays by 15% every 300 steps. Every 300 steps each region is labelled:

| label | test | in depth mode it usually means |
|---|---|---|
| ray | ≥60% of ink within ±15° of the line to the vanishing point | motion into or out of the tunnel |
| arc | the same coherence, but perpendicular to that line | orbits around the tunnel axis |
| bundle | the same coherence at any other angle | parallel paths across the tunnel |
| knot | over 2.2× the average ink, no main direction | crossings piling up |
| void | under 8% of the average ink | an area the field has stopped visiting |

Touching regions with the same label become a structure. Its token is kind, angle (for bundles), compass position and size.

- **Discovery:** a token never seen before. It's logged, shown in the Structures panel and becomes the latest move.
- **Repeat:** a known token forming again while some other token has been seen fewer times. The structure's line directions are banned in its regions for 3,000 steps, and particles steer around the ban the same way they steer around used headings. This is the cell rule applied to structures: rarest first.
- **Stale:** any structure that holds for more than 6,000 steps is banned and dissolved.

Press `T` for the structure overlay. Ticks show ray, arc and bundle directions, circles show knots, squares show voids, and red regions are banned.

## Recipes

Each field gets a space (depth or flat), a table (circle, Bunimovich stadium, Sinai, mushroom, polygons, ellipse or peanut, plus random pegs), one of 12 palettes (each spreads **12 distinct hues**, at least 12° apart), one of 12 overlap blends and one of 7 colour rules. That makes 9,408 layer recipes, and new fields pick whichever combination overlaps least with the archive.

Colour rules: *Shared memory* (any light blocks every colour), *Own lane* (each colour only avoids its own light), *Pairs* (a path can carry two colours at most, never one twice), *Dye* (a blocked particle may take the colour that blocked it), *Swap* (colliding particles trade colours), *Weave* and *Braid* (see Colour combinations).

The "latest move" line shows the most recent thing the field did that was new to it: a refused heading and the turn it forced, a cell opening a new layer, a dye or a swap.

## Bake

"Bake" (key `B`) turns the running field's own trails into isometric blocks, one per layer. Each block has three planes:

- the **up-facing** plane: the trails seen down the field's axis, which shows the layer's table;
- the **left-facing** plane: the trails seen along y;
- the **right-facing** plane: the trails seen along x.

Newer light burns brighter and older light settles deeper. Each plane sets its own exposure from how much light it holds, so a young field and one with millions of steps both sit in the mid-tones. A flat layer is lifted by its memory: cells the field has worked longest stand highest, so the time it has spent becomes the third dimension. The panel shows what went into the bake: steps, particle moves and memory layers opened. The caption is the last thing the field did.

The live bake is derived again from the running field every 12 seconds while it's open, so in the Comp it keeps changing as people run it. Layers other people run get their full saved trails from the server first (fetched again at most every five minutes), with their live trails laid on top, so every block carries its whole history. "Save picture" renders one at 2400 px. Very large fields are thinned evenly to about 70,000 segments per layer, so a bake stays quick, and the main view rests while the bake is open.

### Kept bakes

Every ten minutes, a field that's running keeps a small copy of its bake: each layer's three planes at 96 px, the step, and the last thing the field did. This happens whether or not the bake is open. In a shared field it goes to `nl_bakes` through `nl_add_bake`. Only someone holding a live lease on the field or one of its layers can add one, at most one every ten minutes per field. The record must be under 300 kB, and each field keeps its newest 240. Solo fields keep their newest 120 in the browser.

Under the live bake, the newest 36 kept bakes stand in a row, oldest on the left. Each is one block with its layers' planes laid side by side, as tall as the field had grown when it was kept. Click a block to see its step, time and caption.

## Hexfield 1 (hexfield.org/1)

A portrait wipeout race on a course the Hexfield sim carves fresh every round, with real multiplayer. 

- **Controls:** you run forward on your own. On phones, hold the left or right half of the screen to steer and double-tap to jump. On desktop, use ← → or A D, and Space, W or a click to jump.
- **The course:** billiard painters bounce across the strip, never giving out a heading twice in a coarse cell, and cut gaps where they pass. The course is then made fair: along any line up it, no gap is longer than a jump, and every gap has 150 units of solid landing after it. Pillars stand where the painters crossed most. There are sweeper bars, jump pads and bands of floor: ice (slippery steering), moss (slow), ember (fast). Rails on both sides mean only the gaps drop you. A fall sets you back to your last checkpoint.
- **The lava** rises from behind, starting slow and speeding up. If it reaches you, you're out.
- **The doors:** five at the finish, set in a wall. Whoever goes through a door disappears from everyone else's view. One door, secret and chosen at random, is the winner, and the first runner through it wins. At the end everyone sees which door won but is told privately only about themselves ("Right door, but someone got there first · maybe a bot"), so nobody knows who won, and it could have been an NPC.
- **Diodes** on the course quietly cross off a wrong door, for whoever touches them only.
- **Isometric:** the grid is turned 45°, so its cells are true isometric diamonds and the course runs straight up a portrait screen. Course point (x across, y along, z up) is drawn at u = x, v = −y/2 − 0.82·z.
- **Planes and deep-sim textures:** every surface is one of three planes: up-facing (tops), left-facing (a cell's low-X side) and right-facing (its low-Y side). For each floor material, a small 3D Hexfield billiard runs in a cube that wraps on every side, using the no-repeat rule with 26 headings. Its trails are rendered three ways: from above for up-facing planes, along one axis for left-facing planes and along the other for right-facing planes. Each plane is wrapped with its view through an affine map, so blocks read as slices of one volume. New textures every round.
- **Characters:** seven 16×16 pixel elements, each with a passive perk: Ember (lava has to get closer), Tide (moss doesn't slow you), Gale (a little faster), Stone (barely pushed), Volt (longer jumps), Frost (no ice slide), Shade (back faster after a fall).
- **Multiplayer:** each arena is a Cloudflare Durable Object running the race at 20 ticks a second as the authority. Each player gets their own view: runners who went through a door are hidden, and diode hints and results are sent only to their owner. Your own runner is predicted in the browser with the same movement code. Bots fill each arena to 8, steering for lanes with jumpable gaps and only jumping when the landing is solid. Offline play runs the same simulation in the page.
- **Code:** `game/core.js` (the shared simulation, inlined into both the Worker and the page by `worker/build.mjs`), `game/index.html` (the client) and the `Arena` class in `worker/src.js`.

## The Comp (hexfield.org/sim)

hexfield.org/sim hosts one permanent shared field, **the Comp**. Every visitor picks it up automatically from where the last session ended: the constraint memory, the structure catalog, the step count and the rendered trails (depth trails arrive as real 3D geometry, so watchers can orbit them).

- **First visitor:** if no Comp exists yet, the first visitor's field becomes it.
- **Visitors after that:** one person runs the Comp while everyone else watches it update live. When the runner closes the tab, the lease is freed at once, and the next watcher takes over automatically. Leases are 90 seconds, so even a crash hands it on quickly.
- **Saving:** progress saves every 20 seconds, or every 10 seconds when the field is running fast. An abrupt close loses at most those last seconds.
- **Live memory:** the panel lists recent sessions: who ran it, how long, steps added, the step reached, the last move and a thumbnail. Thumbnails are kept for the latest 300 saves.
- **Names:** visitors without a name run as `guest-xxxx` and can rename themselves. "Go solo" leaves the Comp for a private field; "Back to the Comp" returns.

## Per-person layers

In the Comp, each person runs one layer, all at the same time.

- **Claiming:** layers are leased one at a time (45 s, renewed by pulses). Arriving with nobody else there, you run every idle layer. When someone new arrives and every layer is taken, a runner holding more than one hands one over.
- **Pulses (every 4 s):** each runner sends a small summary of their layer: screen memory, structure catalog and live structures, counters, a sample of memory needles, the memory map, and the newest trail segments. Peers apply it to their copy of that layer. The cross-layer rules (no shared structures, emergent structures, similarity) therefore run between people, and the other layers' light is drawn out smoothly over the gap between pulses.
- **Full saves (every 20 s):** each layer saves its own memory and trail geometry, and its steps are credited to its runner on the board. Whoever takes a layer over continues from that save.
- **Emergent structures:** merged into one catalog per field on the server. The first finder's entry wins.
- **Bans and jolts** only ever act on your own layers; each runner's browser enforces the rules for theirs.

## More structure kinds

- **Spiral arms:** lines twisted between "toward the centre" and "around it", sweeping at least 35° around the centre, with clockwise and anticlockwise kept apart.
- **Lattices:** two strong, comparable line directions at least 45° apart, crossing in a grid.
- **Pockets** (depth only, found in the 3D memory itself): connected cells spent more than two standard deviations above the mean. A repeated pocket is broken up by knocking the particles inside it onto new headings.
- **Caves** (depth only): connected cells no particle has ever entered.
- **Pocket shapes:** a pocket is classed by the spread of its cells as a tube, a sheet (each running into depth or across it) or a blob, and the shape is part of its token, so a tube and a blob in the same place count as different structures.
- **Emergent structures** need ink from at least two layers, each giving more than 15% of it, and empty space never counts as one.

## Moments and links

- **Moments:** the Comp saves a picture by itself when an emergent structure appears, when the collaboration score passes its best by at least 15% (and at least 8 points), or when a look is kept. Whoever is running a layer captures it from the live view (up to 1280 px). The server accepts one a minute per field for each kind, keeps the newest 240, and accepts them only from someone holding a live lease.
- **Gallery:** the newest 48 show under "Moments" in the Comp panel. Click one to open it full size.
- **Links:** an open moment has a "Copy link" button for `hexfield.org/sim#m=<id>`. A timeline frame's link is `#t=<step>`, which opens the timeline at the frame nearest that step.

## Timeline, recording, phones

- **Timeline** (in the Comp panel): plays the Comp's saved pictures in order, with who ran which layer and the last move at each save. New saves keep 320 px pictures.
- **Record:** captures the live view (up to 1440 px, 5 minutes) as MP4 where the browser supports it, otherwise WebM.
- **Phones and slow connections:** pulses go out and come in every 8 s instead of 4, carry at most 2,500 new segments instead of 8,000, and full saves keep 12,000 segments instead of 25,000.

## Changing settings while a field runs

- **Palette, blend, colour rule and particle count** apply to the running field immediately. In the Comp they apply to your own layers, and reach everyone else through your pulses.
- **A new palette recolours the existing light too.** The GPU redraws it from its buffer; the canvas renderer redraws it from the geometry the simulation keeps, with older light faded as the afterglow would have left it.
- **Flat fields move between the GPU and the canvas** when a blend needs it (Additive, Screen, Lighten and Paint over run on the GPU, the others on the canvas).
- **Space, layers and arrangement** change the field's structure, so a solo field restarts with them at once. In the Comp they apply to your next solo field.

## Particles

Particles are small lit spheres: a diffuse body lit from the upper left, a tight highlight, a coloured rim and a soft halo. They're smaller and dimmer with depth. The GPU draws them in its point shader; the canvas uses one pre-rendered sprite per colour.

## Colour combinations

The no-repeat rules also cover colour combinations, not just headings and shapes.

- **Pair memory:** each of the 32×32 screen regions records which of the 66 colour pairs have crossed in it. Once all 66 have, the region opens again, the same way a cell opens a new layer. Each layer card shows the share of pairs crossed.
- **Weave** (colour rule): two colours cross in a region only once. A particle about to repeat a pair there takes a colour that makes only new pairs.
- **Braid** (colour rule): colours form three groups of four neighbouring hues, and colours in the same group never share a path. The groups rotate every 24,000 steps.
- **Colour chords** (a structure kind, all rules): connected regions where the same two or three colours dominate. They're catalogued like other structures, rarest first. A repeated or stale chord is banned, and particles carrying a banned colour in those regions switch to the colour the region has seen least.

## Looks

The rendered picture is read every 1.5 seconds and scored against six material looks: wrinkled skin, water reflections, flames, wood grain, fur and marble. Each score is the best 2×2 block of a 4×4 grid, from a few measurements:

- creases versus bright lines
- contrast
- direction agreement and spread
- fine versus mid-scale detail
- warm, blue and skin-tone colour shares
- very bright cores

Each look was tuned on synthetic references (crease networks, caustics, flame tongues, wood rings, fur strands, marble veins) so it fires on its own reference and stays low on the others, including ordinary tangled trails.

- **Keeping a look:** when a look peaks above 50% and starts to fade, a sharp 512 px square around where it peaked is saved as a swatch (each look rests 30 s afterwards). Swatches are kept in the browser (the latest 60). In the Comp they're also shared as moments, with the recipe that made them.
- **Aim:** choose a look and the field hill-climbs toward it. Every 30 seconds it compares the average look score with the best rule set so far. If the score is worse it goes back to that set, then tries one change on one of your layers: hue shift, palette, blend or colour rule. Normal evolution pauses while aiming.

## Props

Click a swatch (or a look in the Comp's moments) to wrap it onto a game prop: sphere, crate, barrel, rock or ring.

- The swatch is mirrored 2×2 so it repeats without seams. It's applied with triplanar mapping, so no UVs are needed.
- The swatch's brightness becomes relief, so creases turn into real wrinkles under the light.
- Material presets: skin (soft wrap light), water (glossy reflections), flame (glowing), wood, fur, marble and plain. Relief and tiling are adjustable; drag to turn the prop.
- **More like this** starts a field from the recipe that made the look (same tables, palettes, blends and rules, new seeds). From the Comp it takes you to a solo field.
- **Save picture** renders the prop as a PNG.

## Skins (Munker-White)

The skin lab turns a look into a weapon skin that runs the Munker-White illusion. The pattern is a stripe grating in two colours (A and B), with the look's trails painted in a single test colour. Half the trails replace the A stripes and half replace the B stripes. The same physical colour then sits between different neighbours, so it looks like two different colours. "Proof" swaps the stripes for grey to show the two groups are identical.

- **Measuring it:** every pixel is put in Oklab and blurred at the stripe scale (a simple assimilation model). The two test groups are averaged, and the difference between them is the "Illusion" number. Hue and chroma count more than lightness, so it favours colour shifts over plain White's-illusion brightness.
- **Evolving it:** a (1+1) evolution mutates the three colours, stripe direction and count, how much of the look becomes test colour, and how the trails split into the two groups (by their original hue plus a smooth field). Stripes stay 6–40 px wide at 1024. Designs close to ones already in the catalogue score lower, so the catalogue doesn't repeat itself. "Live field" feeds the running field in as the source every 10 seconds, so the design follows the sim.
- **Tiling:** the source is mirrored 2×2 and the stripes use whole-number directions and counts, so the pattern tiles without seams. The Pattern view shows it 2×2.
- **The weapon and its map:** an original rifle built from boxes and a barrel (receiver, handguard, barrel, stock, grip, magazine, sight). Each part unwraps into its own UV islands, packed into one map. The "UV map" view draws the baked skin with every island outlined and named.
- **Wear and pattern seed**, as on CS skins: the seed sets where the pattern lands (offset and rotation). The wear float strips paint from edges and exposed spots first: Factory New below 0.07, Minimal Wear below 0.15, Field-Tested below 0.37, Well-Worn below 0.44, Battle-Scarred above (Valve's ranges). Bare metal renders as metal.
- **Exports (2048 px PNG):** the tiling pattern; the colour map baked on the rifle's UVs, with alpha 0 where the metal shows; and the UV map with islands.
- **Catalogue:** saved skins keep their design, source, wear, seed, scale and illusion strength in the browser (up to 100). Click one to reopen it.
- **Workshop pack** (one zip, built to Valve's weapon finishes guide on counter-strike.net):
  - `<name>.tga`: the Custom Paint Job pattern (style 7). Square power-of-two, 1024 if the stripes stay sharp, otherwise 2048. 32-bit, with alpha as durability: 72 on the illusion colour so it wears last, 128 (default) elsewhere.
  - `<name>_layers.tga`: a layered pattern for the pattern styles, 24-bit. Red is stripe B's opacity and green is the illusion colour's, over a base coat of stripe A.
  - `<name>_custom.txt` and `<name>_spray.txt`: Workbench settings files with the pattern scale, random offset and 0–360° rotation ranges, wear range and colours.
  - A preview render and a README with the steps: in the game console, `workshop_workbench` opens the Workbench, where you load a settings file, preview and publish.
  - All colours are kept inside Valve's recommended 55–220 albedo range for non-metallic finishes, while evolving too, so the illusion is measured on colours that will light correctly.
- **Selling:** going by Valve's Workshop FAQ, you publish to the Steam Workshop. If Valve picks the item, they add it to a Weapon Case and "split the money with you that your item generates through key sales". Revenue shares between co-authors are set when uploading. Valve won't accept copyrighted or trademarked material.

## Evolving rules

A layer that stops finding new structure changes its own rules. Every 12,000 steps it counts its new structures (emergent credit counts triple). If a window brings fewer than 2.5, it moves to a palette, blend and colour rule it has never used. The new set also can't match another layer's current one, and the palette always changes.

- A set of rules lasts at least two windows and at least a minute. After a set that found little, the next one has to last longer (up to eight windows), so an old field doesn't keep flipping. Layers start 20 seconds apart, so they don't all change at once.
- A palette, blend or colour rule you pick yourself stays locked; evolution only changes the others.
- The layer's history travels with its saves, so in the Comp whoever takes a layer over carries on without repeating it. Each layer card shows which rule set it's on.
- The "Evolving rules" box (key `E`) turns it off.

## Sound

"Sound" (key `A`) gives each layer its own voice.

- **Trails:** the light each layer draws plays notes now and then. The particle's colour picks the note (12 colours on a pentatonic scale, each layer in its own key), its position sets the pan, and in depth mode farther notes are quieter and darker.
- **Events:** a new structure rings a bell whose chord depends on its kind. A ban thuds, a rule change climbs a scale, and an emergent structure plays a chord from the layers that made it.
- **Drone:** a low drone opens up as the layers grow more different. It follows the chord.
- **Rhythm** (in Controls):
  - **Beat** (the default): notes wait for their slot on a sixteenth-note grid with swing, over a full kit, a Reese bass, industrial keys and a sliding lead (all described below).
  - **Grid:** the same clock and chords without drums.
  - **Free:** the original loose timing.
- **A shared clock:** each field sets its own tempo (124–136 BPM), its home chord, and where its extra kick and bass notes fall. The clock runs on wall time, so everyone listening to the Comp hears the same bar and chord at the same moment.
- **The harmony torus (Tonnetz):** lay the 12 notes out with fifths one way and major thirds the other, and the grid wraps into a torus. It has 12 notes, 36 edges and 24 triangles, and every triangle is one of the 24 major and minor chords.
  - Each chord touches three others, one note apart:
    - **P** turns major into minor on the same root.
    - **R** moves to the relative chord.
    - **L** is the leading-tone move.
  - The song walks the torus under the field's own rule: no chord twice until all 24 have sounded, then home. Every walk is a full tour of the torus.
  - **It holds a groove:** four chords of the walk, two bars each, make an eight-bar loop. The loop plays four times (32 bars), then the walk moves on to the next four chords, so a tour is six loops, or 192 bars.
  - **The lock:** the order of moves (a 24-letter string of P, L and R) is the field's lock for that tour. It's drawn from the field's id and the tour's number, so every field has its own and every listener hears the same one.
  - When a tour closes, the lock opens: a crash, and the home chord rings up through three octaves.
  - The rule holds across the seam too. The home chord's three neighbours take turns: lock *c* arrives home from neighbour *c* mod 3 and leaves toward neighbour *c*+1 mod 3. So a new lock never opens by stepping back to the chord the last one came from, and every browser works out the same walk without needing the one before.
  - Every voice plays in the current chord's scale: major pentatonic on a major chord, and a minor pentatonic with the ninth on a minor one. Each layer starts on its own degree of it.
- **The Reese bass:**
  - Two saws detuned against each other, so they beat and phase. They play an octave up, where small speakers can carry them.
  - A second detuned pair harmonises above them. It moves through the 2nd, minor 3rd, 4th, sharp 4th, 5th, minor 6th, 6th and 11th, each interval once in every eight chords.
  - A sine an octave below them for weight.
  - All of it goes through a soft clipper and a resonant low-pass that drifts slowly.
  - The detune widens as the layers grow more different, and widens again in a drop.
  - It plays the bass pattern in a groove and a drop, and holds each chord as a low swell in a break and in Grid mode. The kick ducks it.
  - In a drop the plucks harmonise with themselves at the Reese's interval of the moment, so the whole band moves through the same intervals.
- **The drums:** synthesised once, offline, into samples, then played on the grid through their own bus with a little drive.
  - **The kit:** a punchy saturated kick with a click, a three-slap clap, a ghost snare, metallic hats (six square waves at inharmonic ratios), a shaker, a rim, an industrial clang (hard FM through drive) and a crash.
  - **Patterns:** each section holds one pattern from start to end:
    - **Groove:** a two-step shuffle. The kick lands on one and late in the bar, with claps on two and four and ghost snares; the swing is about 20%.
    - **Drop:** four on the floor with the clang, and less swing.
    - **Break:** a shaker and a single hat.
  - **Minimal hats:** offbeat eighths in a groove, offbeat open hats with a couple of ghosts in a drop, and two-bar patterns that change one hit at most.
    - The hats have their own bus, split into a high band and a low band.
    - The high band rides a rising ramp eight bars long, which opens its cutoff as it rises. The low band rides a sixteen-bar swell.
    - Both start on the shared clock's bar lines, so the high band peaks and resets on every eight-bar line and the low band is lowest on every sixteen-bar line. Every listener hears the same slow rises.
  - **Transitions:** a snare roll builds into a rise, and a few clangs step down into a fall.
- **The horns:** a low brass section. Three detuned saws run through a low-pass that opens with the breath (the brassy swell), with a small scoop up into pitch and vibrato on held notes.
  - **Groove:** they swell root and fifth on every chord change.
  - **Drop:** a wah moving in quarter notes, plus brass hits on the bass rhythm.
  - **Break:** they hold soft chords.
- **The keys:** industrial chord stabs (root, third, fifth and seventh, square and saw).
  - **The chain:** they're crushed to a few levels and driven, then run through a six-stage phaser with feedback. The phaser's sweep is locked to the tempo, one sweep every half bar, so the phasing has its own rhythm. The kick pumps them.
  - **Rhythm:** each 32-bar section picks one stab rhythm and holds it. In a drop the stabs get longer and louder; in a break the keys hold one long chord.
- **The lead:** one mono synth voice (a saw and a square) that slides from note to note, with a resonant low-pass that opens on each note and a little grit. It plays from G3 to E5.
  - **The melody:** composed for each chord from the lock, so everyone in a field hears the same tune.
    - Each chord opens on the one note its P, L or R move just changed.
    - From there it moves mostly by step, answers a leap by stepping back, lands on chord tones on strong beats, and rests on the root or fifth at the end of every four chords.
    - Because it belongs to the chords, it repeats with the loop.
  - **Sections:** in a break only its long notes play.
- **The field's layers hold loops too:** at the start of each 32-bar section, each layer captures one bar of the light it draws as notes (under the no-repeat rule, at most five), then repeats that bar until the next section.
- **Event sounds:** on the grid, structure bells ring at most once every four bars, and softly. Ban thuds play only in Free mode, so neither breaks the groove.
- **Mix:**- **Mix:**
  - The master chain cuts rumble below 30 Hz, compresses firmly, and ends in an oversampled soft clipper, so peaks are rounded off before full scale and nothing can clip.
  - The Reese has its own cut below 38 Hz and a dip at 220 Hz where bass turns to mud. Its drive and resonance are gentle, and the kick ducks it hard.
  - The drone sits an octave above the bass, and at most 44 voices sound at once.
  - The loop capture is shifted back by the chain's 10 ms delay, so bar 1 still starts on the first sample.
- **Harmony panel:** the torus, turning. The notes are labelled and flare as they sound. The tour so far is lit, the chord now is bright and the next is dashed, and the walk is drawn through the chord centres. Under it is the lock, with the moves already made, the next move, and how far through the 24 it is. It runs with the sound off too.
- **No-repeat rhythm:** within an eight-bar phrase, a slot never plays the same colour twice. A repeat turns to a neighbouring note. If every neighbour is used, it's refused and plays as a muted ghost note. Each new phrase starts with a fresh memory. Strong beats keep to the chord's own tones.
- **Delay:** plucks echo in a ping-pong delay three sixteenths long.
- **Song form:** the field's own events steer the song. Energy compares how busy the field is right now (new structures, bans, rule changes, over about 15 seconds) with how busy it usually is (about 2½ minutes). Emergent structures lift it further. Sections change only on four-bar lines:
  - **Groove:** the beat as above.
  - **Drop:** when the field bursts. Four-on-the-floor, open hats, bass octaves, a held pad, and a crash and sub boom on the first beat. It lasts 8 to 16 bars.
  - **Break:** when the field goes quiet, and anyway after 32 bars of groove. The drums fall away to a hush of hats, the mix dips under a low-pass filter, and a pad holds the chords.
  - **Transitions:** before a rise, the last bar builds with a gathering roll, a noise sweep and the filter opening. Before a fall, a short fill steps down.
  - In Grid mode the sections still shape the filter and pads, without drums.
- **Play along:**
  - **Keys:** `1`–`0`, `-` and `=` play the twelve notes; hold Shift for the octave up.
  - **Taps:** tap or click the table to play the note under it. Left is low and right is high, and the upper, middle and lower thirds of the table are three octaves.
  - **Rules:** your notes land on the next sixteenth of the shared clock, keep to the chord on strong beats, and follow the same no-repeat rule as the field. A repeat turns to a neighbouring note (an amber ring) or is refused as a muted ghost note (a red ring). Played notes ring white.
  - **Energy:** every note you play adds a little energy, so playing a lot can push the song into a drop.
  - **Turning on sound:** a tap or key turns sound on if it's off. While sound is on, a double-click no longer resets the camera.
- **Jam** (on hexfield.org, in a shared field like the Comp, with sound on): everyone listening hears each other play.
  - Each shared field has its own jam room on the server (a Durable Object). It passes each note on, stamped with its player's colour.
  - A note carries its slot on the field's shared clock, so every browser plays it in time, or on the next slot if it arrives late. Other players get their own bell-like voice, and their rings show in their colour where they tapped.
  - Their notes add energy to the song too. The lock line shows how many people are playing.
  - Limits: 64 per room and 16 messages a second each. Rooms drop anyone silent for 90 seconds.
- **Loop:** "Loop" captures exactly eight bars of the song from the next eight-bar line and offers it as a WAV.
  - The capture runs on the audio thread, counted in samples on the audio clock. It corrects for the compressor's 6 ms lookahead, so bar 1 starts on the first sample.
  - The 2.5 s still ringing after the last bar is folded back over the start, so the loop repeats without a seam.
  - If the audio thread ever misses a block, it's patched from the block before it.
- **Recording:** with sound on, recordings include it.
- **Off by default.** Once you turn it on, it comes back on with your first click or key on later visits.

## Frame rate

The Time stat shows the frame rate. If frames take 40 ms or more for 3 seconds, the page drops one resolution tier, and once at the lowest it draws fewer memory needles (down to every 3rd cell). It doesn't react while you're moving the camera.

## Brightness

Depth fields, and flat fields using GPU blends, get a glow made from the light buffer's coarser mip levels. It's laid over the sharp lines and tone-mapped with automatic exposure. A soft, hue-preserving shoulder means dense areas never clip to white. Use the Brightness and Glow sliders to tune it. Trail strength scales with supersampling, so higher resolutions don't look dimmer.

## Shared fields (hexfield.org)

- One person runs a shared field at a time on a 2-minute lease. Everyone else watches the picture update.
- The runner saves the full constraint memory (about 80 KB compressed) and the picture every 45 seconds.
- When the runner leaves or goes idle, anyone can take over.
- The board ranks people by steps contributed. The server adds the steps itself and caps them by elapsed time, so counts can't be inflated.

Pieces:

- `supabase/migrations/…_null_light_shared_fields.sql`: tables `nl_fields` and `nl_checkpoints`, with RLS (later migrations add `nl_layers`, `nl_moments` and `nl_bakes`). Browsers can read but never write tables directly: all writes go through `nl_create_field`, `nl_claim`, `nl_checkpoint` and `nl_release`, and the lease token can't be read.
- `worker/`: a Cloudflare Worker that serves the page and passes `/api/*` through to Supabase, so the key stays server-side. Build with `node worker/build.mjs`, then deploy with `npx wrangler deploy -c worker/wrangler.toml`.
- The Worker needs `SUPABASE_URL` (in `wrangler.toml`) and a `SUPABASE_KEY` secret (the project's publishable key): `npx wrangler secret put SUPABASE_KEY -c worker/wrangler.toml`.

Keys: `Space` pause · `S` skip · `M` memory needles/overlay · `T` structure overlay · `R` no-repeat rules · `E` evolving rules · `A` sound · `H` one-point view · `I` isometric view · `D` drift camera.
