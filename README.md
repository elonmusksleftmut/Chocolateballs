# Hexfield

A billiard particle sim where the trails are the memory. Live at **https://hexfield.org** (also /sim), with the game Hexfield 1 at /1.

Open `index.html` in a browser to run it solo. No build step.

## What it's for

**The field writes songs, and the page keeps them.** The particles' motion, the heat of their memory and their walk over the chord torus drive a band (see Sound). Each song has one key, scale, tempo and form from its intro to its outro. While the sound is on, each song is recorded from its first bar, and when it ends it goes into the **songbook** (the Songs button) with a cover painted from the field as it was then. Each entry has its key and scale, its length and tempo, its parts in order, its biggest chord and the pedals it used. You can play, save (webm or m4a) or delete each song.

- **Each song's title comes from the field:** the biggest thing the field found while the song was being written names it, for example "Knot of Crossing Light in the South-West". A song written while the field found nothing new is just numbered.
- **MIDI:** each song is also kept as a standard MIDI file (the MIDI button), so you can take it into any music program and change the sounds. It has a track per instrument: lead, keys, arp, the layers, tick, bass, gears, events, and drums on channel 10 (kick, snare, hats, ghost notes). The sustain pedal is the keys' CC64 and the mute pedal is CC67 (the soft pedal), each lifted just before the next chord. Each part is a marker, each bar's chord is a text event, and the tempo is the song's. The band is tuned to A = 420, so each note is rounded to the nearest key from there.
- **Chords:** each song's chord chart, bar by bar and grouped by part (for example `verse: B13 F♯m(maj13) D♯ø13 G♯m13 …`), opens under it. Chords are named from their own stacked thirds in the song's scale: the quality from the third, fifth and seventh, and the top extension from how many notes the chord has. A chord from an invented scale that has no usual name shows its intervals in semitones.
- **Play all** plays every kept song, oldest first, one after another.
- **The line above the buttons** says what is being written right now: the song number, key and scale, the part and bar (for example verse 12/48), how many notes the chords have, the pedal, and whether it is recording. With sound off it says which song the field is on; tap it to listen. With sound on, tap it to open the songbook.
- **It doesn't run out.** A new song starts as soon as one ends, in a new key a fifth, fourth or step away, with a new scale cut from the twelve notes and a new form. So the longer it runs, the more songs you have. The newest 24 stay on the device, and the count of songs written carries across visits. A song cut short by Next is kept if it got past 8 bars, and marked as cut short. If the sound goes off mid-song, that recording is dropped.
- **Is there a max?** The phase memory never fills: when a cell has used all its headings it opens a new layer. Layer counts used to be 16-bit, so a cell would have wrapped back to 0 after 65,535 layers. A long-running field at about 2,570 layers deep was about 4% of the way there. The count is now 32-bit (about 4.29 billion layers per cell), which no field reaches. Saves from before the change load as before: their 16-bit counts are widened as they're read.

## Supply: the tables as a supply chain

**Supply** (in More) runs a supply chain on three tables, with the real engine's particles:

| Table | Plays |
|---|---|
| circle | the chip fab |
| octagon | the car plant |
| mushroom | the car dealer |

**What the pieces mean:**

- **Balls:** a lit ball carries one unit (stock). A dim ball is empty shelf space.
- **Rim:** cut into **doors** (coloured, and a door's length is its share of the hits) and **closed stretches** (grey). The fab's green door goes to the plant and its blue door to other buyers. The plant's green door goes to the dealer. The dealer's gold door is the market.
- **Wall hit:** a lit ball reaching the rim. Through a door, its unit is **shipped** (or **sold** at the market door). If the other side is full or there's no buyer today, it's **refused** and bounces back. A hit on a closed stretch means **waiting**.
- **Short:** the plant needs 2 chips per car. With no chips, no car gets made, and that is what travels down the chain.

**What it tells you.** Every day the board runs a fast copy of itself forward, using the hit rates its own balls are showing. The mushroom's stem traps balls, so its doors get fewer hits than their length suggests. The header then says one of these:

- the dealer's sales drop on day N unless supply is back by day K;
- the stock in the chain covers the trouble;
- the dealer is short now, and sales recover around day R if supply comes back today.

**Buttons:**

- **Fab fire:** the fab runs at 30%.
- **Port strike:** the plant's door to the dealer shuts.
- **Rush:** demand ×1.6, like peak season.
- **Close.**

Tap the dealer to change its area (US average, California, Texas, New York, Florida, Illinois). That scales demand by the area's GDP.

In a phone test, a fab fire around day 22 got a warning on day 25: sales drop on day 50 unless the fab is back by day 41. Sales actually dropped around day 46. Then it switched to "short now, recovers about 16 days after supply returns".

**Live numbers** come from FRED through the site's own server (`/data/fred`, a short list of series, cached 12 hours):

- chips made (`IPG3344S`) and cars made (`IPG3361T3S`) against their own year set the fab's and the plant's rates;
- this calendar month's share of a normal year of car-dealer sales (`MRTSSM441USN`, not seasonally adjusted, last 3 years) sets demand;
- state GDP (`CANGSP`, `TXNGSP`, …) sets each area's budget.

If the route doesn't answer, the board says so and uses normal rates.

## flow: the board as a supply chain

`flow/` is a Python engine that reads the board as a supply chain. Areas are places that hold stuff, doors are customers, and a wall hit is stuff crossing a boundary: delivered, refused or waiting. It warns before a supply shortfall reaches sales, and gives the deadline by which supply must recover. See `flow/README.md`.

## Controls

The field fills the screen, nothing scrolls, and there are four buttons. The sim starts at 32× (it was 8×).

- **Songs:** the songbook (see What it's for). Picking a track of your own for the field to move to is now **Play a track** in More.
- **Record:** records the view. With a song playing, the song starts again from the top and the recording stops when it ends, so the video is the whole track with its audio.
- **Skins:** the skin lab (see Skins).
- **More:** a sheet with Draw like it, Sound (the field's own band), Bake, Next song, Play a track, Listen (the effects follow the room's rhythms through the mic), Save picture, New field (which also gives a whole new band), Change view (isometric or one-point), Pulse, Illusion, Gears, Channels, Visualiser, Arcade, Supply (see above), and Everything else. Everything else opens the instrument panel with stats, layers, settings and sharing; on a phone it covers the screen and has a Close button. On a keyboard, `P` does the same.

## Your song

- **Kicks:** the low end (up to 160 Hz) rising faster than it has lately counts as a kick, at most one every 200 ms. Each kick pushes a burst of light out: the field draws faster for a moment, and the light and glow flash.
- **Bass and highs:** the bass (30 to 140 Hz) sets how fast the field draws between kicks, and the highs (4 to 12 kHz) brighten it.
- **Drops:** when the song's energy jumps well above where it has been, the layers move to new rules, at most every 12 seconds. This doesn't happen in the Comp, where the layers are shared.
- **Recording:** the song goes straight to the speakers and into the recording, and the band goes quiet while a song plays. In a test with a 120 BPM track, kicks came at two a second, and the 24-second recording held the whole track with its audio.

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

Under the live bake, the newest 36 kept bakes stand in a row, oldest on the left. Each is one block with its layers' planes laid side by side, as tall as the field had grown when it was kept.

- **A kept bake, full size:** click its block in the row to see it in the main view with its step, time and caption. Click it again to go back to the live bake.
- **Play history:** shows the kept bakes in order, oldest first, then comes back to the live one.
- **Save film:** records that play-through as a video, each kept bake held for half a second with its step and date, and the live bake last.
- **Save model:** saves the bake as a 3D model. It's a single self-contained glTF 2.0 file that opens in Blender, game engines and 3D viewers.
  - It saves the bake on screen: the live one, or a kept one you've clicked.
  - Each layer is one block, as tall as in the view. Its top and two side faces carry that layer's planes as textures that also glow (emissive), and its other three faces are dark.
  - The live bake's planes are 512 px; a kept bake's are its stored 96 px.
  - It passes the Khronos glTF validator with no errors or warnings.

### History chain

The server links every checkpoint of a shared field into a chain, so the field's latest link stands for its whole history. Each link is `sha256(previous link || sha256(state as saved) || step || layer || steps added)`, starting from `sha256("hexfield/" + field id)`.

- **Where links are made:** inside the checkpoint functions (`nl_create_field`, `nl_checkpoint`, `nl_layer_checkpoint`), with the field locked, so no browser can write one and two layers checkpointing at once still make one unbroken chain.
- **Stamps:** kept bakes and moments are stamped with the chain's head at the moment they're saved.
- **Exports:** a saved picture (in a PNG `tEXt` chunk named `hexfield`) and a saved model (in the glTF asset's `extras`) carry the field, its step and the chain's head.

The chain has no on-screen part. Fields shared before it existed start their chain at their next checkpoint. Solo fields have none.

## Phases and peaks

Under any set of rules a field organises, peaks, then goes backwards. When its evolving rules move on, it starts again, usually from lower down. In a measured run, the score climbed from 720 to a peak of 5,255 at step 1.86 million, then fell 27% as two layers' rules moved on.

- **Phase:** the Collaboration panel shows the phase (organising, at its peak, going backwards) and the peak so far. The score is smoothed; the field is at its peak within 3% of the best, and going backwards once it has stayed 10% below for three readings.
- **Holding the peak:** while the field rises, each new high is held (at most every 4 seconds): the view as it was, plus the raw trail data behind it. That's cheap to keep, so the peak survives after the live trails move on.
- **Keeping the peak:** once the field has gone backwards, the held peak is baked at double the Bake's detail (1024 px planes, up to 140,000 segments per layer), one layer at a time so the view keeps running, and kept with its step and score, as a 2400 px picture carrying the field's seal. Then the next cycle begins.
- **Switching rules on the way down:** with Evolving rules on, a field confirmed going backwards moves its layers to new rules at once, rather than waiting out a stall. The peak is already held, so it still gets baked. The new rules are ones the layer hasn't used, and your locked choices still hold. Only the layers you run switch; other people's layers in the Comp are left alone. The event log says when it happens.
- **Learning what peaks high:** each layer remembers how high every rule set it ran peaked (up to 300 sets, saved with the field), and the next switch favours what worked.
  - Each ingredient (colour rule, palette and blend) is scored by the average peak of the sets that used it. The colour rule counts for half, palette and blend a quarter each.
  - A candidate's chance grows with that score. An ingredient never tried gets the average plus a little, so the field keeps exploring.
  - In a test where one colour rule always peaked five times higher, it was chosen 48% of the time, against 14% by chance, while the rest went on being tried.
  - The panel shows the best rule set so far and how high it peaked.
- **Pooled across the Comp:** when a shared field you run goes backwards, the rule sets its layers (the ones you run) were using are noted with that peak, at most once a minute per field. Each field's peaks are measured against that field's own average, since fields differ in size. Every browser reads the pool every ten minutes, and each switch weighs it beside the layer's own peaks: a pooled rule set counts up to 1.5 times as much as one of the layer's own peaks, more the more peaks back it. In a test where the pool favoured one colour rule, it was chosen 52% of the time, against 13% without the pool.
- **The peak's view at 3072 px:** the held trails are also projected through the camera the view had (straight on, orbited or isometric, the same matrix the WebGL renderer uses), then drawn at 3072 px. The drawing applies the view's afterglow fade, an exposure shared by all layers, and a soft glow, so it looks like the screen at three times the resolution. Both renders run in their own worker on an offscreen canvas. Clicking a peak opens this view; the small "bake" label on its tile opens the Bake.
- **Where peaks go:** the newest peaks show in the panel, and a click opens one full size. Your browser keeps the newest 12 per field. In a shared field you're running, each peak is also saved as one of the field's moments, so everyone sees it.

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

## The track stream

People watching the Comp never run anyone else's layer. They replay it from what its runner sends.

- **What goes out:** every turn each particle made since the last pulse, at saved-geometry precision (16 bits a coordinate), with the step it happened at and its colour. Each turn is sent as a small move from the one before (zigzag varints), together with:
  - each particle's anchor, its last turn already sent;
  - where each particle is at the moment of the pulse.
  
  A pulse carries up to 48,000 turns (15,000 on phones), against 8,000 plain segments before, and takes about 40% less space per segment. If a pulse would carry more, the oldest turns are left out, and those particles pick up from the last turn left out.
- **Checked on arrival:** each pulse carries a fingerprint (SHA-256) of the values themselves. The viewer decodes the moves, recomputes the fingerprint, and shows the pulse only if it matches, so what's drawn is exactly what the runner's sim made. Each pulse also names the fingerprint of the pulse before, so a missed pulse is noticed. In tests, every segment came back bit for bit (9,574 of 9,574, and 35,987 of 35,987).
- **Replay:** the viewer plays a pulse's turns at the steps they happened, over the gap until the next pulse, and moves the real particles along their real paths. Other people's layers now have moving particles. Seams between pulses are exact, because each pulse starts from the turns the last one ended on.
- **When a pulse is late:** the particles glide on a little along their last heading without leaving light, and the next pulse puts them back on their real paths.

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

Particles are the hot tips of their own trails, not shapes stamped on top. The line a particle is drawing now brightens from its last turn to the particle, and the particle itself is a small white-hot core in its colour inside a soft glow. All of it is added as light, so it sits in the scene with the trails. Particles are smaller and dimmer with depth.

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
- **The weapon and its map:** an original carbine, built from side profiles extruded with bevelled edges, plus turned parts for the barrel, muzzle and buffer tube. The parts are upper and lower receiver with magwell, handguard, toothed top rail, stock, angled grip, curved magazine, trigger and guard, and front and rear sights. Each part unwraps into its own UV islands (two flat sides and the band round its edge, bevels included), packed into one map. The "UV map" view draws the baked skin with every island outlined and named.
- **The simple controls:** the gun preview, a Gun list, and four buttons:
  - **Style:** Illusion or Depth.
  - **New:** a new look.
  - **Wear:** taps through Factory New, Minimal Wear, Field-Tested, Well-Worn and Battle-Scarred.
  - **Get pack:** the Workshop pack.
  
  ✕ closes the lab. Everything else is under "More options".
- **Valve's own guns:** the Gun list holds all 35 of Valve's CS2 weapon models (Valve publishes them for skin makers), and the AK-47 loads the first time the lab opens.
  - Valve's server doesn't let other sites read its file, so hexfield.org reads it for you at the moment you pick a gun: only that gun's compressed bytes (about 0.3 to 1.5 MB), using range requests. Nothing is stored on the site; your browser unpacks the gun and remembers the last one.
  - "From a file…" loads Valve's zip or one `.obj` from your device instead.
  - The skin is baked across the gun's own UVs, which is how Custom Paint Job and Patina finishes map, so the 2048 px colour map export is laid out for that gun.
  - Wear starts on the model's real creases.
  - The "UV map" view draws the gun's own UV layout from its triangles.
  - The machined detail below is only for the built-in carbine.
- **Depth style:** "Depth" paints the pattern from the field's own trails, using the tricks that make a flat picture deep:
  - the newest lines are in front and the oldest furthest back (time is depth, mixed with the layer's own depth);
  - further lines are thinner, softer and lower in contrast, sinking into the base coat's haze;
  - nearer lines cast shadows on the ones behind them;
  - every line is shaded as a tube, with a light side, a shadow side and a highlight, lit from the upper left.
  
  It tiles without seams, as Valve's style guide asks.
- **Procedural finishes:** Style also cycles through six finishes generated on the GPU, sharp at 2048 px and seamless (every noise and cell pattern repeats exactly across the tile). New gives a new seed.
  - **Crystal:** faceted gems (amethyst, sapphire, emerald, ruby), each cell its own stone, with bevelled bright edges, smaller facets inside, and sparkle points.
  - **Fire:** domain-warped flames from deep red through orange to white heat, with embers.
  - **Ice:** deep blue cells under frost, bright cracks and finer ones, streaks, and bubbles.
  - **Munker:** Munker-White that works. Magenta and green stripes, and shards of one yellow test colour. Each shard is about eight rows (four stripe pairs) tall, the three-to-five crossings the effect needs. Half the shards are laid over the magenta stripes and half over the green, so the same yellow reads two ways.
  - **Holo:** Munker-White for foil: magenta and cyan stripes, 96 rows and 12 shards of pale gold a tile, so each shard is still about four stripe pairs tall.
    - **Off-ratio on purpose:** on the gun's map, the pattern is scaled so each stripe falls on a deliberately non-whole number of texels, and kept unrotated so the stripes run along the map. The rows land 2, 3, 2, 3 texels wide, and beat into moiré bands in the skin itself. New cycles the ratio (2.5, 2.25, 1.75 and 3.5 texels a stripe) along with the seed.
    - **The preview is a holographic imprint:** a second grating, a twelfth finer than the stripes, slides over them. Where it lines up with one stripe colour, that colour comes forward, so broad moiré fringes sweep the gun. As each fringe passes, it pulls the shards' test colour from one stripe colour toward the other, so the Munker-White shift strobes. Any point swings about 0.6 times a second, in soft brightness changes of about 20%, under a rainbow foil sheen that shifts with the viewing angle and rides the fringes.
  - **Flesh:** skin with blotches and colour under it, rolls of fat with creases between them, wrinkles running with the surface, faint veins, pores, and fine hairs.
  
  The preview animates: crystal glints and an oil-slick sheen as it turns, fire glowing from within and wavering with heat shimmer, ice shimmering with a cold rim, and skin with light scattering under it, slowly breathing. The finish you export is the still pattern.
- **How it's lit:** physically based (GGX), in a studio.
  - **Paint:** lacquered, with a clear coat.
  - **Steel:** shows wherever the paint has worn. The bevelled edges wear first, more as the wear float rises, and chips step down to the metal.
  - **Detail:** machined into the flat sides with real relief: vent slots along the handguard, an ejection port, pins and a selector, ribs down the magazine, a stippled grip and a lightening cut in the stock.
  - **Studio:** reflections come from soft boxes and drift across each panel. A filmic tone curve, a dark backdrop and a soft shadow on the floor finish it.
- **Wear and pattern seed**, as on CS skins: the seed sets where the pattern lands (offset and rotation). The wear float strips paint from edges and exposed spots first: Factory New below 0.07, Minimal Wear below 0.15, Field-Tested below 0.37, Well-Worn below 0.44, Battle-Scarred above (Valve's ranges). Bare metal renders as metal.
- **Workshop pack with a Valve gun loaded:** besides the tiling pattern, it holds the pattern laid across that gun's own UVs at 2048 px with alpha 128, for a Custom Paint Job fitted to the gun. It's clean, since the game adds wear and grime. With the Depth style, the pattern is the Depth painting.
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

"Sound" (key `A`) plays the field as a band. There are no bells.

- **The instruments are roles:** lead (the tune), keys (the chords), arp, four layers (the field's lights), a tick (the polytempo) and bass. Each role cycles through a few broad **families** of sound, moving every 16 to 22 bars (each role on its own clock), the family it has played least recently first:
  - **tune and layers:** soft keys, saw lead, hollow (odd harmonics), flute, sine blip;
  - **keys:** lofi EP, organ, pad, muted piano;
  - **plucks (arp, tick, layers):** pluck, square pluck, wood;
  - **bass:** sub, pluck bass, mono square, round bass, and the **Reese**. The Reese is only one of the bass's families now, not a constant.
- **A sound is a genome:** the levels of 16 harmonics, two inharmonic partials, attack, length, the filter's cutoff (as a multiple of the note), how fast it closes, detune and how hard the key's click is. It plays as a wavetable: four tables with 16, 8, 4 and 2 harmonics, so high notes don't alias. How hard the key is pressed still shapes every note.
- **Evolving away from dissonance:** two notes each made of many partials clash where partials from the two lie close enough to beat (the Plomp–Levelt curve, summed over every pair of partials, as Sethares does). Every quarter bar one role gets a round:
  1. It takes the notes it actually sounded in the last 12 seconds and every note from any other role that overlapped them.
  2. Sixteen variants of its sound are made.
  3. Each is scored:
     - how rough it is against those overlapping notes, measured against the family's own sound;
     - staying near the family's brightness and spread;
     - not straying far from the family;
     - standing apart from the other roles' sounds.
  4. The best wins if it beats what's playing by a margin. The step grows while it wins and shrinks while it doesn't.
  
  Being smoother only pays until a sound is about a third smoother than its family; past that, character wins. That keeps evolution from turning everything into sines.
- **No bells:** each harmonic stays between 30% and 180% of its family's level, inharmonic partials can't grow where the family has none, and the fundamental is always the loudest partial, so the pitch is the note.
- **Effects chains that adapt live:** each of six buses (lead, keys, arp, layers, drums, bass) runs its own chain of up to three effects: drive, crush, chorus, filter, echo, phaser, tremolo, and a comb tuned to the key.
  - Every two bars one bus tries a change: a new effect, a retuned one, one taken out, or a new level.
  - The next two bars are listened to, scoring:
    - the bus's share of the mix;
    - how much its low, middle and high bands mask the other buses;
    - its crest (squashed is bad);
    - how much motion and lofi it carries against targets the field sets (complex fields want more motion, stuck ones more lofi).
  - It keeps the change if the score holds, and fades back if not.
- **Drum kits:** dusty, punchy, boom and brushes, changing every 32 bars and tuned live the same way. The kick lands on the key's root.
- **The Reese (when the bass plays it):** two saws whose detune breathes over two bars, so their beating slows and quickens, plus a sub an octave down. They go through a resonant low-pass that sweeps once every one or two bars, then get saturated. It plays the bass line, gliding from note to note. The kick ducks the whole bass bus, whatever the bass is.
- **Load governor:** the band times its own audio blocks. If it uses over 45% of each block's time for two seconds, it steps down: first fewer voices (56 → 36), then fewer effects and no evolution, then 16 voices and no effects. After ten seconds under 18% it steps back up. A slow phone gets a thinner band instead of dropouts. The effects run a block at a time, and at most 8 run across all six buses at once.
- **Also:** lofi drums, vinyl crackle and a dark master at about 7 kHz; tape wow and flutter on every pitched voice (0.55 Hz and 6.3 Hz), with the wow deeper when the field is stuck.
- **The arpeggio:** the chord's tones, adding its seventh when the field is complex, over one to three octaves. It plays sixteenths, or triplets over a polytempo, in one of five patterns: up, down, up and down, outside in, or a walk.
- **What the field steers:** once a second the page sends the band a summary of the sim:
  - **complexity:** from how many structures are alive, how different the layers are, and how fast it's finding new things;
  - **how stuck it is:** how often moves are forced;
  - **the kind of structure it finds most.**
  
  These set:
  - the dampers' chaos targets (1.3 to 2.4 bits for the melody);
  - the arpeggio's density, range, seventh and pattern;
  - how far the Reese's filter sweeps and how wide it detunes;
  - how bright the sounds aim to be, and the chains' motion and lofi targets;
  - whether the bass line walks or sits on the root (stuck fields sit);
  - the tape wow.
- **What it learns is global:** every 8 bars the band's two dampers hand their habits (how often each choice followed each other) to one shared pool, `nl_band_brain`. The same pool serves every field and everyone. Each hand-in is blended in at 3%. The pool comes back and is blended into this band at 30%, so what every band has learnt nudges what counts as the most predictable choice here. The journey's bar count is shared as well: a new field carries on from the furthest bar any band has reached. So are the **sounds**: every 8 bars the band hands in each family's, chain's and kit's best evolved version with its score. A version replaces the pool's only if it scores higher, less 0.05 for each day the pool's has gone unbeaten. A band moving to a family starts from the pool's best, and a family it comes back to carries on from where it left off.

- **The torus:** the twelve notes sit on a 3 × 4 grid that wraps at its edges. One way is up a major third, the other up a minor third, so one diagonal is a fifth and the other a semitone. Each section's home note is the anchor.
- **The torus over the memory:** in Everything else, the torus is tiled over the phase memory map, 16 tiles a side, so it's on the same grid as the memory: each memory cell sits on a note, and one copy of the torus (3 × 4 tiles) is outlined. Each tile shows its note, whether it's in the song's scale or pentatonic, the chord playing (filled, in its colour round the circle of fifths) and the home. Under the map: the key, the mode, the bar of the song, the part and the last steps of the walk.
- **The field walks the torus:** the heads of the first three layers' particles move over the map, and the tile under each is a note. Each walker leaves a short trail. The notes they step on go to the band about every 0.4 seconds, so the motion of the field is a walk on the torus. A call (any bar but a section's first) puts its centre on the scale note nearest the walk on the torus, so the tune follows where the field is moving. The log says which note it follows.
- **The donut:** under the map, the same torus is drawn as a ring (a torus in 3D, turning slowly), coloured by the memory's heat on each note, with the walkers on its surface. The flat map is the donut cut open: across one way is up a major third, the other way up a minor third, and both wrap.
- **The memory's heat steers it:** each note's heat is how full its block of the memory is (only cells the field has count; a block that's all outside the table counts as middling). Every 2 seconds the heats go to the band. An answer's key leans toward hot notes (its distance on the torus counts against it, its heat for it), and the drifter gear plays the bar's three hottest scale notes in turn. So where the field is filling its memory is where the music leans. The log says which notes it leans toward at first.
- **Songs:** the band plays one song at a time, start to end. A song keeps one scale, one home key, one tempo, one motif, one drum kit and one set of sounds from its intro to its outro; its parts (eight bars each) are fixed when it starts, from four shapes (for example intro, groove, verse, build, full, break, build, full, outro). Within a section the drum pattern holds, with a fill on the last bar of the louder parts. When the outro ends (its last half drops the drums, then the bass, then the lead), the next song starts. **Next song** in More starts the next one on the next bar (and turns sound on if it's off).
- **Invented scales:** each song cuts the octave's twelve semitones into seven steps of one, two or three, with no two semitones side by side (round the octave too) and a perfect fifth above home. That family holds the seven diatonic modes, the modes of melodic minor, harmonic minor and harmonic major, and scales with no common name, which the band names by their steps (for example "invented 1·2·1·2·1·2·3").
- **Pentatonic:** each song's pentatonic is its scale with two notes taken out (never home or its fifth), the two that leave the fewest semitones side by side. The calm parts (intro, groove, break, outro) keep their melodies to it.
- **Modes of the same melody:** the motif stays the song's own, and each part plays it in a mode of the song's scale: home for most, other modes (ones whose home also has a perfect fifth) for the build and the break, and the last full part lifts the whole song a whole tone.
- **Through all keys:** a new song moves the home key by a fifth, a fourth, a step or a third, avoiding the last three, so over a run of songs it goes through all twelve.
- **Low and high:** the lead sings an octave lower in the calm parts and goes up for the build and the full parts.
- **The log** names each song ("a new song: B lydian dominant, pentatonic B C♯ D♯ F♯ G♯, 100 BPM, 10 parts") and each move ("the song moves on: groove to build, in D harmonic major").
- **Resuming:** songs follow from the field's seed, so a reload works out which song the saved bar falls in and carries on from that section.

  The Reese follows each section's home.
- **Calls:** the motif is made from the colours the light just drew, so it comes from what the field is doing. Calls sit on the four, the six and the five, each in its own mode of the key. Each call bar plays the motif differently:
  - bar 1, plain;
  - bar 3, with thirds stacked on its strong notes;
  - bar 5, counted in semitones instead of scale steps;
  - bar 7, a step higher.
  
  A call ends open, on its second or fifth.
- **Answers:** an answer uses the same key's notes from a different centre, so it is in a different mode from the call, and it ends on its own home. Its path on the torus is the call's path, turned around the anchor:
  - if the call wound round the anchor, the answer winds the other way;
  - if the call ran mostly diagonal, the answer is turned a quarter round;
  - otherwise the answer makes the call's moves again from the far side of the anchor.
  
  It keeps the call's contour: where the call dropped three, the answer drops about three. Its mode is the one (a fifth, fourth or sixth from the call) whose home is nearest on the torus to where the turned path ends. The last answer of a section comes home. Some answers get 2-4-6 stacked on their strong notes, and bar 4's leans into each beat from a semitone below.
- **Big chords, 6 to 10 notes:** the keys stack the bar's chord wide from the scale: root, fifth, third, seventh, ninth, fifth, thirteenth, root, third, then the eleventh last, because it rubs against the third. Builds stack the same tones in fourths instead. How many notes depends on the part: intro, break and outro 6, groove 7, verse 8, build 9, full 10, plus one on the bar before a change. A struggling device drops toward 6, never below. Each chord rolls up from its lowest note, and each note is quieter the more there are, so ten notes are no louder than four. The chord sits where the last one was (voice-led).
- **Sustain pedal (intro, full, break, outro):** each chord rings until the next bar's chord, then the dampers fall: the notes die away in a tenth of a second instead of being cut. On every other bar the top half is struck again over the held notes.
- **Mute pedal (groove, and the first half of each verse):** felt on the strings. Notes are short (about a fifth of a second), darker (the filter at under half) and rolled faster, in the bar's strike pattern: all the notes, then the top or bottom half again on the offbeats. In the second half of a verse, and in builds, both pedals are up and the chords are plain.
- **Three fundamentals per note:** every note is three oscillators: the note itself in the middle and two copies detuned either side. Each sits at its own place in the stereo field, and each has its own send into the reverb, which now takes its input in stereo so the three land at their own places in the room. How far apart they go comes from how surprising the note is: the band reads its melody's transition table backwards from the note before (in bits). The least surprising, most probable notes are detuned about 3 cents, sit near their pan and are mostly dry. The most surprising are detuned up to 17 cents, spread wide and sent well back into the reverb. Most notes land in between. The total level is the same as with one oscillator. On a device that's struggling (the band's governor at level 2 or more), notes go back to one oscillator.
- **Warmer sounds (skin on skin, not cartoon):** the square, blip, hollow, organ and saw sounds are retired. In their place: felt (soft-topped keys), breath reed, hum (a voice-like tone), skin (a hand drum's membrane, with its out-of-tune modes at 1.59 and 2.14 times the note) and warm bass. Breathy sounds carry a little filtered noise under the tone, following the note. Each key press is now a soft thud of low-passed noise, a fingertip on skin, instead of a bright tick. The plucks, wood and muted piano are darker, and the master is darker too (about 5 kHz).
- **High notes:** above A 220 the filter follows the pitch less steeply, so high notes aren't left wide open and fizzy. Above 600 Hz notes are a little quieter, because the ear hears them as louder. They ring a little shorter, their press is softer, and their three fundamentals are detuned less, so they don't beat fast.
- **The effects chain:** after the mix come a phaser (six allpass stages swept by an LFO, with feedback), a pitch delay, a granulator, then the reverb.
  - **The listener:** like a microphone in front of a speaker, it hears the band, or with **Listen** (in More) the room through the mic. The mic is only listened to, never played. It tracks the onsets of the lows and the highs a hundred times a second, and every half second it finds the three strongest rhythms in the last six seconds (from 0.12 to 2 seconds long). The strongest sets the phaser's sweep (one sweep every eight of it) and depth, and the delay's time (a dotted value of it). The second sets the grain size (a quarter of it), the phaser's feedback and the delay's fade. The third sets the grain clock (four grains to it). How clear the rhythms are sets the mixes and how far the grains scatter. In a test at 150 BPM it heard the bar, the half bar and the beat.
  - **The pitch delay:** it echoes the lead and a little of the arp, ping-ponging left and right, with its feedback darkened. **Fade speed** is how long the echoes take to die away (1 to 8 seconds, longer in calm parts). **Pitch** shifts every repeat by the part's interval: none in intro, groove and outro, an octave down in the verse and break, a fifth up in the build and a fourth down in the full part. The interval glides when it changes, plus a slow wobble of a few cents. Half the granulator's grains are cut from the echoes, at the delay's pitch.
  - **Drops:** on the first bar of a full part after a build, the last lead notes still echoing in the delay (within its fade time), shifted by the delay's interval, squeezed into one bar and pulled onto the scale, become the song's motif from there on. The log says so.
  - **The reverb's gate:** in groove, verse, build and full the reverb opens on each beat and shuts after part of it (55%, 40% in builds, 70% in the full part), a gated reverb. In intro, break and outro an LFO breathes it once a bar instead, fullest on the downbeat.
- **One clock for every LFO:** every LFO in the band reads one phase, the master gear's turn every seven bars, and runs a whole number of cycles per turn. The reverb's breath runs 7 (once a bar), its gate 28 (once a beat) and the press accents 3, 7, 14, 28 and 56. The phaser, grains, delay time, the delay's pitch wobble, the tape's wow and flutter and the layers' swell get counts that 7 doesn't divide, and no two share one. So they drift through and across each other, and all line up again on the first beat of every seventh bar. In Everything else, the effects view shows each knob as the listener set it, the rhythms it heard, and the clock: a ring per LFO, with its dot running its cycles a turn.
- **You can see the pedals:** the log says when a pedal goes down or up, and the gears view, the torus key and the line above the buttons show the chord's size and the pedal.
- **The band:** each layer plays the bar's phrase rephrased its own way on the torus (moved, mirrored or turned round the anchor), in its own register and voice. Its light decides when it plays, on the bar's sixteenths, with a little improvising round the line. When the field stops drawing, the layers play their own lines on a rhythm.
- **Tuning and tempo:**
  - **Tuning:** everything on the site is tuned to A = 420 Hz: the band (A2 = 105 Hz), Free Cable's themes, cues and effects, and the Arcade's blips.
  - **Locked tempos:** each eight-bar section is locked to one of the tempos that divide both the 50 Hz mains and A = 420 into whole cycles a beat: 150, 120, 100 or 84 BPM. It changes with the section, so the band doesn't sit at one speed.
  - **Polytempo:** most sections add one, as short bright ticks high up, on their own grid from the section's start so both land together on its downbeat: 150 over 120 (5:4), 105 over 120 (8:7), 100 or 120 over 150 (2:3, 4:5), 105 over 84 (5:4).
  - **The mains beat:** a sub layer plays 50 Hz against 50 Hz plus the beat rate (at 150 BPM, 52.5 Hz, which is A1). Their sum swells at exactly the tempo, timed from the section's start so it peaks on the downbeats. Phone speakers mostly can't reproduce it; headphones and bigger speakers can.
- **How hard each key is pressed:** every note and drum hit has a press, from 0.15 to 1, and it shapes the note before the note's own volume. Everything works as ratios of the note's own lengths, so there are no fixed limits:
  - **Hard:** the note comes in at once, with a click whose loudness is the press squared. It is brighter, rings on up to about 1.6 times its written length, and is louder.
  - **Soft:** the attack is up to four times slower, and the note is darker, shorter (down to about half its length) and quieter.
  - **Drums:** the press scales how loud each hit is and how long its decay rings.
  - **Everywhere:** Free Cable's themes, cues and drums use the same press. Its LFOs are locked to whichever theme is playing, and each octave is offset, so bass, chords and lead lean differently. The Arcade's blips use a simpler version on a 120 BPM grid.
  - **Voices:** when all 40 are in use, the quietest note that has finished its attack gives way, rather than the oldest, so loud notes aren't cut off. Notes that have faded below hearing are freed early.
  - **Where the press comes from:** five LFOs on the bar's subdivisions: two bars, a bar, a half, a beat and an eighth. Sampled on the sixteenth grid, each alternates hard and soft at its own speed. Their depths drift over eight bars, and each layer and drum is offset from the others. So the downbeat layer leans on the ones, the bass on the offbeats, and the hats get their own groove.
- **Drums and bass:**
  - **The drums** are synthesised on the audio thread: a kick (a falling sine with a click), a snare (filtered noise over a 185 Hz body) and closed and open hats.
  - **Their patterns:** a pattern a bar from eight (straight, ghost notes, half-time, running hats, offbeat, a fill, poly hats on the polytempo's grid, sparse), chosen through the damper below. The fact checker keeps the fill to a section's last bar, half-time to quick tempos, and poly hats to sections with a polytempo.
  - **The bass** walks root, root up an octave, the fifth, and a step into the next bar.
- **The self-formant delay:** the sound is split into low, middle and high bands, and each echoes on its own beat-locked time: a beat, a dotted eighth, and an eighth-note triplet. The middle band's echo is on the left and the high band's on the right. The middle echo's loudness sweeps a resonant filter over the live middle band, so the sound shapes its own formant with its echo.
- **The counterweight damper (order against chaos):** the call's melody (the first two statements of each section's motif) is chosen a note at a time.
  1. **Candidates:** the twelve notes start ordered by fifths (the nearer round the circle, the likelier), scrambled a little.
  2. **Ranking:** a model learns what the band itself plays (which note tends to follow which) and ranks them by how predictable they are.
  3. **The fact checker** throws out anything that leaves the context: on a strong beat only a chord tone; anything off the key must step back into it by a semitone next (looking one note ahead); no leap past a sixth; no repeated note.
  4. **The rule:** of what's left, it plays the note at its rank, which leans home to the second most predictable.
  5. **The counterweight:** a chaos meter, the surprise of what it plays (in bits, among what the context allows, smoothed). While it's calm the rank creeps up, pushing variation; when it runs off past the target, the rank is pulled back hard.
  
  It keeps two readings: the edge (how far up the ranks variation got before it ran off) and the self-chaos (how surprising the home rule becomes as the model keeps learning its own output). Both go out with every bar in the band's log.
  
  **A simulation** of 2,000 notes in C major, chords cycling I-vi-IV-V, with the same fact checker:

  | Rule | Repeated 8-note phrases | Chaos (bits) | Off the key |
  |---|---|---|---|
  | Always the most predictable | 99% (a loop) | about 0.3 | 0% |
  | **Always the second most predictable** | **51%** | 1.4–1.8 | 2% |
  | The counterweight (target 1.8 bits) | 5% | held at 1.7–2.0 | 1% |

  So the second-most-predictable rule doesn't run off into chaos: it settles into a pattern of its own, because the model learns its choices and they become the predictable ones. The counterweight keeps it from settling: chaos stays at the target and phrases rarely repeat. The same damper picks the drum pattern each bar.
- **It remembers:** the bar it reached is saved for each field, and next time it carries on in the same song from that section instead of starting the same tune again.
- **On the audio thread:** the band, both its composing and its synthesis, runs in an AudioWorklet (`band-worklet.js`, served at `/band-worklet.js`). The page only sends it what the field does: a pluck when a layer draws, discoveries, bans, rule changes, and which voices the picture has covered. So a busy page (top speed, the most particles) or a hidden one (screen off, another tab, where the page's timers slow to a crawl) can't make it stumble.
  - **Voices:** a pool of 40 voices; when it's full, the oldest gives way. Each voice is an oscillator (sine, triangle or square, with FM where the voice calls for it) through a one-pole filter. Envelopes, FM depth and glide run as per-sample multipliers, and sine comes from a table, so nothing costly happens per sample.
  - **Reverb and limiter:** a light algorithmic reverb (four combs and two allpasses a side) replaces the convolution one. A limiter (fast down, slow up) and a soft knee sit last, so a pile of notes can't clip.
  - **Timing:** light from the field lands on the next sixteenth, at most two notes a step. When the field isn't drawing, each layer plays its line on its own rhythm.
  - **Tested** at top speed and the most particles: up to 36 voices, peaks at 0.65 before the limiter (which never had to act), and the bars kept coming with the page hidden.
- **Screen off:** the band's sound goes out through a media element, with lock-screen controls (play and pause) and the audio session set to playback where the browser has one, so it can keep playing with the screen off or the tab in the background. How long a phone lets it run in the background is up to the phone.
- **Events:** a new structure rings a chord from the bar playing, a ban thuds, a rule change climbs the current mode, and an emergent structure plays chords from the layers that made it.
- **Recording:** with sound on, recordings include it.
- **Off by default, every visit.** It only plays when you press Sound (or `A`); nothing turns it on by itself.

### The song's form

The band no longer has every instrument play every bar. Each eight-bar section is a **part**, and the parts follow each other the way a song's do:

| Part | Lead | Keys | Arp (share of pegs) | Bass | Drums |
|---|---|---|---|---|---|
| intro | from halfway, softly | yes | half | none | none |
| groove | softly | yes | most | yes | kick and hats |
| verse | yes | yes | most | yes | the pattern |
| build | yes | yes | more | yes | the pattern, a snare roll over its last two bars, and no kick in the last half bar |
| full | yes, doubled an octave up | yes | the most | yes | the pattern and open hats; it lands on a kick and open hat together |
| break | softer | long chords | a third | none | none |
| outro | softer | yes | a little | until its last two bars | kick and hats, then none for its last half; the lead stops on the last bar |

- **The parts are fixed per song:** each song picks its shape when it starts (see Songs above) and plays it through, so a song doesn't wander. The field still shapes how each part plays (how many arp pegs engage, whether the bass walks, which gears turn).
- **One tempo per song:** the tempo holds from intro to outro, so a build drops into its full part at the same speed.
- **You can see it:** the log says when the song moves on (for example "the song moves on: build to full"), and the gears view shows the part and the bar of the song.

### The gears

The band keeps time with a gear train, which you can watch: **Gears** in More draws it over the field.

- **The master** has 5,040 teeth: seven bars of 720 ticks each. 5,040 divides by every number from 1 to 10, so any rhythm of 2 to 10 even hits a bar fits it exactly. Each bar's segment has its own pegs: a seeded, evenly spread pattern of 2 to 9 hits in sixteen, each peg with a height. The arp plays the pegs whose height is under the bar's density, so it thins out and fills in with the song.
- **The wheel** meshes with the master. It has one of 240, 144, 560, 1,008, 630, 840 or 360 teeth (all divisors of 5,040, so it comes back round in step), with one to three pegs. It plays chord tones on the left.
- **The drifter** has 137 teeth. 137 is prime, so it never meshes: it comes back round 137 bars apart, and the whole train lines up again only every 959 bars (137 × 7). It plays scale steps that walk on the right, quietly.
- **The sim works the clutches:** the wheel engages when the field is busy (more than 8 live structures, or a lot of change), and the drifter when there's some change and the field isn't stuck. So the sim decides which gears are turning.
- **The view:** the master ring with its 112 sixteenths, bar numbers and pegs, the reader at the top, the two satellites, an arc for where the train is in its 959 bars, and "bar x of 7 · turn y of 137 · z of 959 bars". Round it, the band's six instruments are drawn as nodes sized by how loud each is, each labelled with its current family.
- **The gears belong to the field:** they're cut from the field's seed, so each field has its own pegs and wheel.
- **Cost:** with the gears, the band still runs at 16.5 times realtime in the test harness.

### The song on the canvas

The band doesn't keep its own memory of what it played seven bars ago: the canvas does.

- **The memory is a picture:** a 16 × 7 canvas. Each row is one bar of the gears' seven, each cell a sixteenth, and each cell's colour is the pitch class played there, round the circle of fifths. The band sends each bar's notes with the bar, and the page paints them into the row.
- **It's read back from the pixels:** when the gears reach a bar, the page decodes that bar's row (from colour back to pitch class) and sends it to the band, which plays it as a quiet canon of what it played seven bars ago, snapped into the current key.
- **It's drawn in the gears view** as a ring of coloured sixteenths inside the master, so where the song has been is visible round the dial. It's saved with the page (in local storage), so the canon carries on after a reload.

### New field

**New field** in More now really makes a new one: on a shared field it leaves it and starts a new field of your own (before, it did nothing there), and on your own it skips to a fresh one. Either way the band is reseeded entirely: a new seed, new sounds for every role from their families, new gears, and the log says "a new field: a new band". What the band learnt across fields (the shared sound pool) is kept.

## The hand

The rendering learns its hand from the moments complexity emerges.

- **Catching the moment:** complexity emerges where the score climbs fastest, before it peaks. When the climb is steeper than any before it in the cycle, at most once a minute, the newest 12,000 strokes of every layer are read for how they were drawn, not for what they show:
  - how long the strokes are;
  - how sharply they turn, and how long they run before a big turn (strokes are linked into pen paths where one ends exactly where the next begins);
  - which way they flow across the field, and how organised that flow is, on a 32 × 32 grid;
  - where the ink gathers;
  - which colours keep company, and how often a stroke changes colour when it turns.
  
  Your browser keeps the newest 12.
- **Draw like it** (in More): new pens draw a 2048 px picture with that hand. They start where the ink gathered and take stroke lengths and turns from the moment, leaning into its flow where the flow was organised. Pressure swells and tapers along each stroke. They work in thin glazes, with the colours pulled toward the middle of the value range and made quieter, over a ground made of those colours, so tone builds gently instead of in hard contrast. It wraps without seams.
- **Penmanship:** Draw like it and Moment skins draw only from what they believe the structure is: the moment's ink density, smoothed into a height map with its tones stretched inside the shape, and its flow. The belief goes down first as a faint underdrawing; the drawing is then held to it, in three layers:
  1. **Sfumato:** 14 thin, blurred glazes, one per contour level of the belief. They're built small and scaled up, so tone and edges come up soft.
  2. **Framework:** contour lines round the structure, the way a map draws a hill.
  3. **Cross-hatching** for tone, loose like a sketch. The first layer runs along a steady angle that bends toward the flow only where the flow was organised. Then come layers across it, then the diagonals as the structure gets denser. Each hatch is jittered by the turns the sim actually made, and hatches that run off the structure aren't drawn.
  
  The pen's habits:
  - **Sharp corners:** a curve is a run of straights, each carried past its joint by more than half the pen's width with flat ends, so corners stay sharp.
  - **Order:** strokes go back to front (sparser structure first). Above eye level they work from the top down toward it, below it from the bottom up.
  - **Overlaps:** every stroke first cuts a thin gap of ground, so the lines it crosses read finer, behind it.
  
  A 2048 px drawing takes about 2 seconds.
- **Moment skins:** in the skin lab, Style cycles Illusion, Depth and Moment. Moment is a seamless "Draw like it" pattern; New moves to the next kept moment.
- **The rendering takes it up:** each emergence moves the live drawing 12% further into the hand, and every minute of drawing a little more, until the old way is replaced:
  - colours shift toward a softened palette that leans to the moment's own colours;
  - each stroke lands firm and lifts lighter, by an amount taken from how varied the moment's turns were;
  - lines are laid as thinner glazes, more so the more organised the moment's flow;
  - in the flat view, the stroke lengths the moment favoured are drawn heavier, the rest lighter;
  - highs come down a little and the darks lift into a soft ground.
  
  New strokes are drawn in the new hand while old ones fade, so it takes over the way a habit does. Your browser remembers how far it has come. In a test, a moment's hand gave a 6-colour palette, a warm dark ground, a taper of 0.60 and a glaze of 0.87.

## Pulse

In More, off until you turn it on.

- **Safe by design:** light fades in and out slowly, never faster than 2.5 times a second and always in smooth fades, because fast or hard flicker can trigger seizures. It asks once before the first use, and stays still on devices set to reduce motion.
- **Depth by rate** (flat view): each layer draws into its own canvas while Pulse is on, and the layers are stacked at their own pulse strengths, the back slowest and the front fastest. The eye groups what pulses together into depths. The back layers are composited at half resolution, a little softer.
- **Interrupted rhythm as occlusion:** the back layers keep a steady pulse. Wherever the front layer's structure lies over them, that pulse skips on the front's beat, so the missing beats read as something passing in front.
- **Munker-White twice, behind the lines:**
  - **Still:** alternate rows in two faint colours.
  - **In time:** thin rows hold a strong colour for a bar, then fade to void for a bar, which the eye fills with the complementary afterimage.
  - **Second order:** rows three times as thick run a four-bar cycle that starts a bar later, so their fades overlap the first order's. Where their void lies over the first order's, it's laid on top with a thin gap of ground at its edges, so the first-order edges read finer behind it.
  - **Claimed ahead:** the rows about to go void are claimed first: during the last half of the hold, the lines there come up, so they're already printed when the afterimage arrives.
  
  The stripes stay fixed to the screen, so the afterimage lands where the lines are. In depth mode they're drawn by the final image pass as the background behind the light (per-layer rates need the flat view).
- **Music and picture, both ways:**
  - **One clock:** everything runs on the beat. The front layer pulses every beat (about 1.5 times a second with the band), the middle every two beats, the back once a bar. The first-order stripes hold on the middle layer's peaks and void on its troughs, about 0.8 times a second; the second order runs on the back layer's cycle a quarter out, so their fades overlap. The rows about to go void are claimed in the half-cycle before. Everything lines up at the downbeat. The held colour is the band's key, placed round the circle of fifths, with the second order a fifth away. Faster holds give the eye less time to adapt, so the afterimage is weaker than at slow speeds; full-screen changes stay under 2 cycles a second.
  - **The picture talks back:** when complexity emerges, the band moves to the next key at the next bar. When the front layer covers a back one on its beat, that back layer's voice drops out for the beat. The more of the hand the drawing has adopted, the roomier the band's reverb.
  - **Your song:** with a song playing and no band, the clock follows the song's beat (halved until it's 2 a second or slower).

## Illusion

In More. The scene is drawn as grey masses, and their colour comes from lines of rainbow running through them, not from paint on top.

- **Grey masses are blobs of their own,** not the drawing. Each blob has two anchors, a particle each, on two different layers where there are two, and it sits at their midpoint, so it rides the sim's own motion:
  - **its depth** is the average of its anchors' depths;
  - **its hue** is the hue midway between its anchors' layers' hues, so it conducts between them;
  - **split:** when its anchors drift far apart, it splits in two. Each half keeps one anchor and finds a new partner near it;
  - **merge:** when two blobs at one depth run into each other, they merge into one, keeping an anchor from each, so the new blob has a new rule;
  - **hop:** every 5 to 13 seconds, a blob moves one anchor to the nearest particle on another layer, which changes its hue and depth.
  
  A new blob pairs a particle with the nearest one on another layer, so blobs start all over the picture. There are 10 to 16 at a time. They're drawn as metaballs: the strongest blob's field plus 30% of the others', so blobs flow together where they meet, each part keeping its own rule, without a crowd of them adding up into one mass. Their edges are crisp, and their tops and bottoms fall between lines.
  - **Each blob is an instrument:** with sound on, the blobs take the band's six instruments in turn (lead, keys, arp, layers, drums, bass), and each swells and shrinks with how loud its instrument is right now.
  - **In 3D,** every particle projects into one ball in the middle, so there the blobs follow their particles relative to the cloud's own middle and spread, stretched to fill the frame.
- **A shape made of blobs:** besides the blobs riding the sim, a second set of blobs (up to 132) gathers into a shape: whatever you type under **Illusion shows** in Everything else (up to 4 letters, digits or emoji), or, when that's empty, which bar of the gears' seven the song is on, in the key's colour.
  - **Drawn first, then traced:** the text is drawn into a box most of the frame's size (stretched taller when it's wide, up to twice; a narrow one, like a single digit, keeps its shape). Short text is drawn lighter (one character at weight 600, two at 700, more at 800), so its holes are wider.
  - **Blobs on the strokes' middle lines:** a distance map gives every inked pixel its distance to the edge of the ink, and the pixels at least as far from the edge as all their neighbours are the strokes' middle lines. Blobs are spread along those lines, farthest point first, until every spot is within 0.45 of a radius of one (HEX takes 85 blobs, a single digit about 30). Each blob's radius is its own distance to the edge, so the blobs fill each stroke to its edges and no further, and the letters' holes stay open.
  - **Its own field:** the shape's blobs fall off much faster than the others' (the square of theirs) and share less with their neighbours, so the strokes join smoothly without swelling. The shape is in front of everything: close round it the sim's blobs are cut away, leaving a thin dark halo, so the letters keep a clean outline while the blobs swim past. The sim's blobs also shrink to 60% while a shape is up.
  - **Moving:** each blob glides to its own spot, wobbling (held still with reduced motion). When the shape changes, each blob goes to the nearest spot on the new one; new blobs are born out of the sim's blobs, and spare ones shrink away. The wheel's automaton writes round their rims too, so its spirals wrap the shape.
- **Blobs in a texture:** the flat view's blobs reach the shaders in a small float texture (up to 256 blobs) rather than as uniforms, which phones cap at a few dozen. The depth view still uses uniforms, up to 64.
- **The field is worked out once per row:** the blobs' field (every blob, at every point) is summed in a pre-pass into two small textures, one texel per line row and every other pixel across, then read back while drawing. That's a sixth of the work of summing it at every pixel, so even a shape of a hundred blobs costs little (in software rendering, Illusion with a word up went from 6 to 9 frames a second, with twice the blobs).
- **Lines:** behind the blobs, each depth has its own array of horizontal lines cycling through six hues (red, yellow, green, cyan, blue, magenta). The lines are one pixel of the screen thick and evenly spaced, three pixels apart, and they move in whole pixels so they stay sharp.
- **The wheel behind (flat view):** the back array takes its colour from a full-chroma colour wheel that runs a sim of its own. It's a cyclic cellular automaton on a 128 × 128 torus with six states round the wheel: a cell steps to the next hue when enough of its neighbours already have it, which grows spirals, fronts and worms. The picture blends each cell's hue between its last two steps, and the gaps between lines carry a faint wash of it.
  - **It never repeats itself:** every state is hashed. If one comes round again (the patterns have locked into a cycle) or the field goes still, the rule changes and a patch is scrambled. There are five rules, mixing range 1 or 2, thresholds of 2 to 6, and square or plus-shaped neighbourhoods. The log says why each change happened.
  - **The blobs feed it:** as they move, each blob writes its hue round its rim, so the particle sim keeps putting new information into it.
  - **Timing:** it steps on the band's eighths, or six times a second without the band, and once a second with reduced motion. Each cell goes round the whole wheel at most about once a second. It runs on its own worker thread, so it never stalls the picture.
- **What one colour does to another:** the background rows are what a blob intersects. On every background row a blob crosses, the row's colour (the wheel's, as one of the six) against the blob's hue decides what happens on that row. Where a blob sits in front of another blob, the same table decides between the two. The table covers every ordered pair of the six hues and is the same everywhere. It isn't symmetric, so red may not see blue while blue sees red. The kind of outcome leans on how far apart the two hues are on the wheel. On a background row:
  - **covers it:** the usual, grey with the blob's own hue passing;
  - **can't see it:** the row shows straight through the blob;
  - **pulses with it:** the row pulses at the pair's own rate;
  - **passes information to it:** the row's colour passes through the grey;
  - **makes moiré with it:** the blob's grating, turned 3.5°, samples the row;
  - **teaches it:** the blob paints its colour onto the row, and the wheel under the blob takes the blob's hue there.

  Between two blobs:
  - **covers it:** the usual;
  - **can't see it:** it can't overlap it, so the two push apart, and the one behind shows through;
  - **pulses with it:** the overlap pulses at the pair's own rate, a quarter, half or whole of the beat (3 Hz at most, ±22% brightness, never a flash);
  - **passes information to it:** both colours' rows pass through the overlap;
  - **makes moiré with it:** the front depth's grating, turned 3.5° and 4% wider, beats against the back depth's grating. Each moves at its own depth's speed, so the moiré bands race faster than either: the beat shows the depth difference (parallax);
  - **teaches it:** after 1.2 seconds of overlap, the blob behind takes the front one's hue for 8 seconds and carries it off, where it meets others under its new colour's rules.
  
  **Exceptions, learnt globally:** every meeting of a blob's colour with rows of another colour is counted, here and in the shared pool, by everyone. The more a pair has met, the more exceptions its rule grows: one at about 40 seconds of meeting, then at 120, 280, 600 and 1,240, up to five. Each exception names one of the blob's own row colours, and where that row of the blob crosses, a different outcome happens. Every device works out the same exceptions from the same counts. The blob's rows and the wheel's both keep moving, so a pair with exceptions changes its mind row by row, and the rules animate. The log announces each one, for example "magenta has met yellow rows enough to learn an exception: where its own red row crosses, it can't see it instead".

  The same hue over itself either passes information or covers. Neighbouring hues mostly pulse, hues two apart mostly can't see each other, and complements mostly make moiré. The log names each pair's rule the first time it happens (for example "yellow can't see blue", "green pulses with red (1.25 Hz)").
- **The exclusive rule:** inside a blob, only the lines of the blob's hue pass through, and every other line is grey. The grey takes the colour of the lines running through it (Munker-White assimilation). Without the band, each depth's hue is its layer's leading colour, and no two depths share one. A nearer blob hides the ones behind it.
- **Three directions:** the back array drifts up, the middle one drifts down, and the front one streams out from eye level, up above it and down below, still evenly spaced.
- **Speed is closeness:** each depth's lines move at a speed set by how fast that layer is drawing (1.2 to 10.8 lines a second). The fastest layer is the front, so the line speeds and the depth order follow the sim's own motion.
- **Speed per blob:** where a blob moves faster than the blobs' average, its lines run ahead, and where it moves slower, they lag. Where blobs meet, their lines step, showing which is nearer. The shift relaxes over 2 seconds and is capped at six lines.
- **With the band:**
  - the lines move in a septimal polyrhythm: 7, 8 and 10 lines a bar (back to front), so every array is back on the same hue together every six bars;
  - each depth's blobs swell on its own count of the bar (7, 8 or 10), a polyrhythm you can see (held still with reduced motion);
  - each body swells on the same clock as Pulse (back once a bar, middle every two beats, front every beat), so the stripes and the depth pulses share phases;
  - the six hues start at the band's key, round the circle of fifths;
  - the depths show the chord bar by bar: the front its root, the middle its fifth, the back its third (a blob between two depths shows the hue between theirs).
  
  With a song playing instead, the lines move to the song's beat.
- **What you see is what you hear:** twice a second, each layer's voice in the band is set by how many of the blobs it anchors no nearer blob hides (from a quarter to full).
- **Depth mode** keeps all its light in one buffer, so it gets one array, with every blob at one depth, drawn in its final pass.
- **Every layer from the start:** when Illusion or Pulse comes on in the flat view, each layer is redrawn from its own saved geometry onto its own canvas, so the back bodies are in the picture at once rather than only what they draw from then on.
- **Stripe spacing:** Munker-White needs a line to cross three to five stripe pairs. So the stripes (in Illusion and Pulse) are spaced from the strokes themselves: each layer measures how tall its strokes are as it draws, a stroke is taken as a pen's run between turns (the run the hand learnt, or five segments), and the rows are set so a typical stroke crosses about four stripe pairs (16 to 160 rows across the view). Particles and outlines are hidden while it's on, and recordings capture what's on screen.

## The Intergalactic Collection (hexfield.org/?collection)

Five AK-47 finishes, made in the skin lab on Valve's own AK, each ready to send to the Workshop as a pack.
- **Elemental** (hype price $51,515): Ninth Moon Fire, Comet Ice, Quasar Crystal.
- **Illusion, animated** (hype price $61,616): Holo Static and Holo Interference. Their holographic stripes fall on a deliberately non-whole number of texels on the gun's map (2.5 and 1.75), so they beat into moire in the skin itself, and the preview animates.

The link opens the skin lab in collection mode, with the live 3D gun and four buttons: ◀, ▶, Meme and Workshop pack. Meme makes a 1080 × 1080 picture from the skin's own render: a caption above and below, a price sticker, and "as seen on Free Cable". Each skin has three captions in turn, and the meme opens with a download.

**Selling them:** CS2 skins can't be sold directly. They reach players only through Valve: you submit the pack to the Counter-Strike Workshop, and Valve chooses which go into the game, prices them and pays the creator a share. The Steam Community Market only trades items Valve has released, up to about $2,000 a listing. So the prices here are Intergalactic Cable's hype, and the collection and the adverts say so. The design files themselves could be sold on a storefront that takes digital goods, where the seller sets the price.

**The hype lives on Free Cable:** adverts for the collection in the breaks; a Galactic Market Watch ticker along the bottom of the screen during breaks; and a framed poster on the wall of the TV room that opens the collection.

## Free Cable (hexfield.org/tv)

A cartoon television in a white room, with a tape deck on top. It dreams a live alien game show out of static, runs its contestants' journeys as it goes, and records it all to a tape you keep. It's in More, under Channels.

- **The room and the set:**
  - **The room:** an original white neoclassical room: panelled walls under a cornice, and a floor of square tiles lit from below.
  - **The set:** a cartoon cathode-ray set on tapered legs with brass feet. It has a grained wooden cabinet and a cream bezel in a chrome ring, with a maker's plate. The glass is curved, with scanlines, and the rabbit ears have chrome tips. There's a speaker grille and three knobs ringed with ticks.
  
  Each knob's tabs sit round it. Tap a tab to turn to it, or tap the knob to click it round. Or drag round a knob like a real one: every 35 degrees clockwise clicks it on a tab, and anticlockwise clicks it back.
  - **Camera:** Live, where a director cuts between shots as the show goes, or one camera: Crowd, Close-up, Board or Stage. Turning the dial changes the room and the set too:
    - Live: the white room, with the wooden set.
    - Crowd: a wood-panelled den with an orange shag floor, with an avocado plastic set.
    - Close-up: a purple space lounge with porthole windows and a neon grid floor, with a white space-age set.
    - Board: a mint diner with a checkerboard floor, with a chrome set.
    - Stage: a moon base with the Earth in the window, with a black set trimmed in gold.
  - **Picture:** Dream (the predictor's picture), Colour, Hand (drawn with the pen from what it believes the dream shows, in the hand Hexfield has learnt), or Munker. Munker shows the dream through Munker-White: its bright regions become grey masses, and lines of six hues (one pixel thick, three apart, drifting up) run behind and through them. Inside a mass only the lines of that region's own hue pass, so the grey takes its colour from them; outside, every line shows, dim, on black.
  - **Sound:** Mute, Hiss (tube hiss that quietens as the picture settles), or Voice (hiss, with the show spoken in its own language).
  
  Home goes back to Hexfield. It fits a phone screen without scrolling.
- **Dreaming:** a next-pixel predictor works at 80 × 60. For each pixel it keeps a small sample of the colours that followed its neighbourhood: the pixels to the left and above, the same spot in the frame before, and the pixel's place on screen, matched on coarse colour. The place on screen lets each kind of shot learn its layout. The screen is painted line by line from what it learnt, backing off to smaller neighbourhoods.
- **Shots from static:** each kind of shot has its own predictor: crowd, board, stage, and close-ups of robots, aliens and humans. They're taught from generic shots drawn in the show's own studio light, small and simple:
  - **Crowd:** rows of audience heads and shoulders, nearer rows bigger, each row in its own coloured light, some with antennae.
  - **Close-up:** head and shoulders against out-of-focus studio lights, with a rim light. A robot has a visor and a grille, an alien big dark eyes, a human a suit and tie.
  - **Board:** a scoreboard like a spreadsheet: glowing cells of glyphs, a header row and one lit cell.
  - **Stage:** an arch of bulbs, spotlight cones, a lit floor grid, three podiums and the host's desk.
  
  Close-ups and your room (see below) have the most detail to learn, so they start from 22 generated shots, the others from 12. Then, in the background, the kind of shot that knows least learns another, up to 90 each. Every cut starts from static, and the shot forms out of it from what that kind of shot has learnt. In a test, after 15 seconds a crowd, the board and the stage could be told apart within three seconds of a cut. Close-ups were still loose.
- **Film as style:** public-domain films from the Prelinger Archives on archive.org (old television, commercials, quizzes and game shows, robots, computers, space flight and films about the future; no tobacco ads) arrive a frame at a time. Each frame is sorted by how it looks:
  - busy all over: a crowd;
  - one bright mass in the middle: a close-up;
  - otherwise: the stage.
  
  It's tinted from shadow to light through the studio's three hues, so the colour holds, and taught to that kind of shot. Once there is film, the crowd is made of the people in it: each audience member is cut from the middle of a frame and lit in its row's colour. The film being learnt from is credited and linked under the picture.
- **The formula:** the cable studies real game shows, then directs by what it learnt.
  - **What it watches:** public-domain 1950s shows on archive.org (Name That Tune, Beat the Clock, The Price Is Right…), listed by `/tv/study` and streamed through `/tv/vid` for analysis only. Only shows from before 1978 are used, and the footage is never shown. It watches two and a half minutes of each of up to five, silently, in the background, at double speed.
  - **What it measures:**
    - pacing (cuts, from the picture's histogram jumping), and so how long each kind of shot lasts;
    - the kind of shot (board, crowd, close-up or stage), and which kind follows which;
    - each kind's lighting (brightness and contrast);
    - camera motion (pan, tilt and zoom, frame to frame);
    - applause in the soundtrack (bright broadband noise, held; only with the sound on), how long it lasts and what's on screen;
    - the board's rows and columns;
    - captions in the lower third, and where they sit.
  - **How it uses it:** once it has 15 shots, Live is directed by the formula, strictly:
    - every shot is held for a length drawn from what it learnt for that kind, then cut to the kind it learnt comes next (a close-up of whoever is talking);
    - lines can only cut once half the usual length has passed (a question still cuts straight to the board);
    - each shot is lit and moved like its kind was;
    - applause lasts as long as theirs did;
    - the board has their rows and columns;
    - captions appear where theirs did: a name strap the first time someone speaks, the scores after each answer.
  - **Tested** on the live site, three shows gave 24 shots: close-ups held about 13 seconds and stage shots about 6.4. 1950s television held its shots.
  
  The status line under the picture shows what it's studying, or the formula. The formula is kept in the browser and on the tape.
- **The director:** on Live, without a formula yet, the show's lines call for shots: a question, an answer or the standings cut to the board; applause, bells and gasps to the crowd; the theme, the title, the studio and the journey segments to the stage; each speaker to a close-up of their kind (robot, alien or human). The Close-up camera follows whoever is speaking.
- **Colour:** the dream is in colour from the start. On Colour, the three primaries each come from their own buffer, refreshed at its own rate: red every frame, green every second frame, blue every third. Where the dream holds still they agree, its own colour shows, and it's lifted a little; where it moves they fall out of step and split into fringes. The dream is painted a slice of lines a frame, so the scan beats against the three rates.
- **Hand, as penmanship:** the Hand picture draws a little each frame, and every few seconds starts a fresh drawing from the latest dream over the last one as it fades. A drawing is built in this order:
  1. a soft glaze of the dream's own colours;
  2. contour lines round its light and dark masses (marching squares on the dream's grid);
  3. loose cross-hatching laid along the edges in the picture, with stroke lengths and turns from the learnt hand, and one layer more for each step of tone.
  
  The hatches carry the pen's habits: flat-ended straights carried past their joints, a thin gap of ground cut into the strokes behind, darks first and lights last, and toward eye level from above and below.
- **The show:** one alien game show, the same for everyone. It has a host (a robot or an alien), a prize, and three contestants (robots, aliens or humans). Each contestant has a nature, a journey (to go home to the Ninth Moon, to win the prize for someone, to prove robots can feel…), maybe a secret, and feelings about the others.
- **An episode:**
  1. It opens with "Previously on…", the title card and the theme. The host introduces the prize and the contestants, and gives you two facts to remember.
  2. For each contestant there's a segment following their journey: two scenes where they live, run from who is there, how they feel, how tense things are, and the world's rule. Events are banter, schemes, robot malfunctions, accusations, confessions of secrets, the rule striking, promises about the prize, help, and the feeling of being watched.
  3. Back in the studio, a round asks about what you just saw ("In Lorna's journey, who helped Lorna practise?"), or one of the facts. The contestants answer after you.
  
  It all carries on from episode to episode. Every fifth episode is a finale: the leader wins the prize, the narrator says whether their journey is done, and the last place goes home. A new contestant arrives with a journey of their own, and there's a new prize. All the lines are original; no real show's characters or catchphrases.
- **One world with the arcade:** the show and the Intergalactic Arcade share this browser.
  - **The Arcade Report:** every chess match and egg round you play at the arcade goes in a log, along with what Gary said. The next episode opens with an Arcade Report. Gary Glorp, now the show's arcade correspondent, recaps your latest one or two games and quotes himself; the contestant you played reacts; and the host quizzes you on what you did. A game airs once, and the tape remembers which have aired.
  - **The Egg round:** the second round of every episode. Each contestant has laid an egg on an 8 × 8 field in front of a snake whose next 14 moves are fixed: one egg on its route, two just off it. The board is drawn over the left of the picture, with the counts of the route's squares round each egg, as in the arcade's scans. You call whose egg gets eaten, then the snake runs live while Gary commentates. Surviving eggs score their contestant 100, plus 40 for each square of the route next to them.
  - **The director** cuts to the board for the Egg round and to the crowd for the Arcade Report.
- **Their own language:** every English word has one alien word, the same every time, so you can learn it over the seasons. Names stay as they are. Lines are shown and spoken in it, with the English translation in small type underneath.
- **Logos and title fonts, made on the fly:** titles are drawn in a typeface invented from a seed. Every letter is a skeleton of strokes on a 4 × 6 grid. The seed decides:
  - the weight, slant and width, and round or square caps and joins;
  - an extruded block shadow and an outline;
  - a two-colour or chrome fill and an inline highlight;
  - how far the baseline arches.
  
  A logo sets the title over an emblem: a starburst, a ring, a planet or a bolt. The show's logo comes from the show's seed. It sits in the corner of the screen like a station logo and fills the screen as the title card. Each product in the breaks gets its own logo and typeface.
- **Playing along:** when the show asks a question, the answers come up on the screen with a nine-second timer, and the show waits for you. The answers clear away a moment after you answer. A right answer scores the question's points. Your score shows in the corner and is kept on the tape.
- **Voices** (on Voice): the browser's own speech, a voice for each character. Robots are low and slow or high and thin, aliens are quick and pitched, and the host and the narrator each have their own.
- **The narrator's voice** (on Voice): the browser's own speech can't be filtered, so the narrator speaks through a small formant synthesiser instead. Each syllable is a consonant burst and a vowel (a buzz through two resonances placed for that vowel), the pitch falls at the end of a sentence, and it all goes through a high-pass filter and a presence peak, thin like an old broadcast. Everyone else uses the browser's speech.
- **Theme music, in styles:**
  - the game show: its own key, tempo and tune over one-six-four-five, with bass, chord stabs and a lead;
  - the soap: slow minor organ chords under a piano;
  - Gravity Stage: fast octave-bass synth with hi-hats;
  - the cube final: swung lo-fi;
  - Dr. Glib: a jazzy two-five-one.
- **Sound effects** (on Hiss or Voice): a drumroll before every answer, a rimshot, a sad trombone after a splash, an airhorn for a stage-4 clear, a ka-ching when you pay for Premium, a whoosh, and a record scratch before the ghost breaks in. There are also:
  - applause, laughter, a quick plucked run up for a right answer (no bells), a buzzer, a jingle and a break sting;
  - sparks, static, an ominous hum, floating and a clock running backwards.
- **Sometimes the channel is you:** about one turn of the dial in six (never the first), the room goes dark and aliens watch through the glass. The picture is your room as they see it: a white room, a glowing floor, a television, someone on a sofa watching it, and the reflections of their heads. A docent narrates ("Note how it watches its little screen. It believes it is the one watching."). After three lines, or when you turn the dial, the show carries on from where it was.
- **In the corners:**
  - **Top right:** the show's logo and the episode's title.
  - **Bottom right:** each channel's station logo, generated like the show's (Free Cable Live, KZRP Crowdcast, Channel Zib, The Board Network, Moonbase One, and YOU-TV).
  - **Top left, after the channel:** for nine seconds at the start of each episode and after each turn of the dial, a rating: an invented code (TV-Z, G-9, PG-Ω…) with two warnings, such as Tentacles, Mild gravity, Lasers, Existential dread, Beeping, Sarcasm or Elbows.
- **Adverts:** breaks play a commercial, with its own logo, for something that doesn't exist ("Try new Canned Tuesday, now with real artificial flavour!").
- **The Q-Morse 3000:** every third break is an infomercial for a Morse beeper whose every beep is in every state at once, "all sounding in unison".
  - **The beeps:** each plays as real Morse (dots and dashes on screen). Its quantum reading sits underneath ("On. Which means: not A. Possibly B, C, D… or any of twenty other states.").
  - **The hum:** an annoying hum (a sine wobbling on two slower wobbles) runs the whole time and is drawn as a wave across the picture.
  - **If the hum dies** (about two times in five): the wave goes flat, the announcer realises someone has solved Riemann, and the beeps decode into a conversation ("CAN WE TALK?" … "ORDER NOW."). Otherwise: "Riemann remains unsolved. Conversation is not possible. Order now!"
- **Dr. Glib:** after every fourth episode's break, a daytime talk-show special airs (an original host), alternating two episodes:
  - **"Does P = NP? For the Procrastinator":** a contestant can check any finished to-do list in a second but can't start one, and has spent fifty years waiting for someone to prove the two are the same.
  - **"The Precrastinator: Ready to Solve Life":** the reverse. A contestant finds every answer instantly but can never check one ("I married the first person I found").
  
  Each has a quiz for you. Each then answers the philosophy plainly, with no maths, before a ten-second timer on screen runs out: knowing a good answer when you see it isn't the same as having one; finding takes luck or insight, and nobody has shown insight can be made into a routine; whether finding can always be turned into knowing is the open question. Specials go on the tape too.
- **The schedule:** the channel runs programmes in turn: the game show, Ninth Moon Bay, the game show, Gravity Stage, the game show, the Ninth Moon Open. Dr. Glib follows every fourth game show, and the breaks come between them.
- **Ninth Moon Bay:** a soap that writes itself on "but" and "therefore", with five residents of a beach town on the Ninth Moon.
  - **Each act:** someone goes after what they want, BUT something stops them, THEREFORE they want something new ("Then I'll make Throx pay.").
  - **What stops them:** a rival walks in, a secret comes out, a hover-car crashes outside, someone was listening at the door, or the one they love wakes up in hospital and doesn't know them.
  - **Consequences carry over:** feelings, hospital stays, leaving the Bay (and coming back changed), and new goals.
  - **The cliffhanger:** every episode ends on a BUT with no THEREFORE yet (a slap, a collapse, a stranger claiming to be a twin, a door opening on someone from the past). The next episode opens with what happens.
  - **The pacing:** daytime-soap pacing, with held reaction close-ups ("[a long look]"), a three-note dramatic sting, a freeze frame, and lines given a third more time. Each line carries an emotion (angry, sad, shocked, tender, cold, determined), and on Voice the speech's pitch and speed follow it.
  - **Quiz:** a question about something that happened earlier in the episode.
- **Gravity Stage:** a variety obstacle show with the genre's conventions as they are, just alien. Giant captions pop over the picture ("STAGE 2 CLEAR!!", "SPLASH!!"), a reaction panel shouts from a box in the corner ("Eeeeh?!"), and the host yells, with gongs, boings and splashes. Three of the game show's contestants take on four stages, each harder than the last, and a complete clear is rare. You guess whether the third will clear stage 2.
- **The Ninth Moon Open:** a 3×3 cube final run exactly as cubers run it.
  - **The format:** random 20-move scrambles shown on screen, inspection, five solves each, and the average of five with the best and worst dropped.
  - **The solves:** each one is timed live (a green timer counting, an isometric cube whose stickers settle into place as the solve goes). Finalists have their own pace and spread, so some solves are slow and some are hype: a last-layer skip, a lockup, a +2, a DNF.
  - **Results:** the commentator calls each time like a real stream, and the averages decide the champion (and a "Ninth Moon record" under 7 seconds). You call the winner before the last solves.
- **Orbit Cola:** an original cola is everywhere, as a grounding presence. A can sits on the host's desk, residents of the Bay sip it, Gravity Stage is brought to you by it ("Stay grounded!!"), and its logo fades into a corner for a moment once a programme (never a flash).
- **Interference:** about one turn of the dial in eight, the picture breaks up and there's someone inside the set. An astronaut's ghost presses at the glass from inside and drifts round the room, arguing with MOTHERBOARD, an old ship's computer reduced to one red light, about where all its hardware went ("My logic boards are a toaster now"). Both characters are original. Then the show comes back where it was.
- **Public service announcements and Galactic Premium:** every other break is an Intergalactic Public Service Announcement ("Only you can prevent black holes").
  - **The offer:** (these now take the third of each three breaks, after the Q-Morse 3000 and an advert) each one opens by offering Galactic Premium, "the service that does not run this service", for points from your quiz score. It's never money, and it costs ★150 plus ★50 for each one you've sat through, capped at six.
  - **Pay:** the announcement stops, and the next three breaks are adverts only.
  - **Keep the service:** it runs, threatening that it will run until you pay, and the next one is a part longer each time (up to eight parts).
  
  Your Premium and how many you've sat through are kept on the tape.
- **The tape deck:** it records every episode you watch: the script, when it aired, and four frames of what the cameras dreamt.
  - **◀◀ and ▶▶** step through the tape.
  - **▶** plays it back, with the recorded frames fading one into the next under the subtitles (and the voices), and ■ stops.
  - **The counter** opens the tape's index, searchable by title or any line.
- **The tape is the key:** ⏏ saves the whole tape as a `.tape` file and erases it from the browser:
  - each kind of shot's learnt picture (its neighbourhood samples, colour counts and last real frames);
  - the show: its host, contestants, journeys, feelings, log, scores and season;
  - your score;
  - the full history.
  
  With a blank tape, ⏏ takes one instead: insert a `.tape` file and everything comes back, and the show carries on from the next episode. Nothing is kept on the server. Until you eject, the browser keeps the tape and the learnt pictures between visits.

## Visualiser (hexfield.org/vis)

A music-video maker for your tracks. It's in More, under Visualiser. Four buttons: Source, Look, Format and Record. Tap the picture to play or pause.

- **Source:** your song (any audio file your browser plays), or Hexfield's band, playing its own lines from the audio thread.
- **The scene:** a synthwave night through a fisheye lens:
  - **Sky and sun:** the sim's own picture turns slowly in the sky (the four richest of the shared field's latest moments, which also set the palette). A striped sun sits behind the city.
  - **The equaliser skyline:** forty buildings, one per frequency band from 40 Hz to 14 kHz, low on the left to high on the right. Each rises with its band and has a neon top and lit windows.
  - **The floor:** a grid rolls toward you in time with the beat, faster on the kick.
- **The dancers** (Look): a house, a diner, or both (Block party, dancing in opposite step). Each has cartoon legs and:
  - squashes and stretches on the kick, and hops higher on a drop;
  - leans from beat to beat, and steps its feet in turn;
  - flaps its door on the snare.
  
  **The house** has four windows lit by four bands, the top two with eyes that follow the lean, and a chimney. **The diner** is chrome with six windows, a six-band equaliser. Its neon DINER sign is in a typeface generated for your track, sits on a spring, and brightens with the mids. Sparks fly on every kick.
- **Listening:**
  - **Bands:** six bands feed the windows, and forty feed the skyline.
  - **Kick:** the low end (30–150 Hz) rising faster than it has been lately.
  - **Snare:** the same at 1.5–6 kHz.
  - **Tempo:** the median time between kicks.
  - **Drop:** the energy jumping well above where it has been. On a drop the dancers jump and the sky changes to another of the sim's pictures.
  
  With the band, the beats come from its own clock, exactly. In a test with a 120 BPM track, the tempo read 0.53 s a beat (the true beat is 0.5 s).
- **The lens:** the frame goes through a fisheye. The middle swells toward you with the bass and the kick, and the edges bend round. Colour splits a little at the rim on the snare, and a vignette closes the corners. Flashes stay soft, and with reduced motion on, the dance, the lens and the flashes are all toned down.
- **Title:** your track's name, from its file name, appears for the first five seconds as a logo in a typeface invented for it (the same generator as Free Cable's). A small hexfield.org/vis sits in the corner.
- **Format:** 9:16 (1080 × 1920, for vertical video), 1:1 (1080 × 1080) or 16:9 (1920 × 1080). Phones render at two thirds of that (720 wide for 9:16), so the video keeps up.
- **Record:** with a song, Record starts it from the top and stops at its end, so the video is the whole track, with its audio, as MP4 where the browser can make one (otherwise WebM). It downloads when it's done. With the band, it records until you stop it, ten minutes at most. In a test, a 20-second track made a 4.8 MB MP4.

## Intergalactic Arcade (hexfield.org/arcade)

Two games, skinned entirely from the sim. It's in More, under Arcade. At most four buttons on any screen, and no scrolling on a phone. The generated logos and title typefaces are the same ones Free Cable uses.

- **Textures from the sim:** the arcade reads the thumbnails of the shared field's latest 60 moments and ranks them by colour spread, edges and brightness. It loads the six richest in full (in a test, dense trail fields from the sim's "look" moments).
  - **What they skin:** boards, pieces, the snake, the egg and the commentator are cut from those pictures, tinted toward their own leading hues. A board shows one picture across all its squares, each square its own slice.
  - **Palette and background:** the pictures' colours become the palette. That palette draws more texture with the sim's own billiard rule: particles in a cube that wraps on every side, never leaving a coarse cell along a heading they have already used there, seen from above. One of those is the hall's background.
  - **Credit:** the moments used are listed at the bottom of the screen.
- **Cooked Chess Open:** a three-match tournament (quarter-final, semi-final, final) against alien opponents that search one, two and three moves ahead. The search deepens a move at a time within 0.7 seconds and plays the best move from the deepest search it finished, so a slow phone still gets a quick reply. In a test on a processor slowed six times, the final's opponent reached three moves deep in 27 to 252 ms from the opening. If you've watched Free Cable in this browser, the opponents are this season's contestants, with the show's host in the final. After each match, Watch on TV goes to Free Cable, where the match airs on the next Arcade Report. Lose a match and the tournament starts over. Every match invents its own game:
  - **The board:** 6 to 8 squares a side.
  - **The pieces:** a crown, a row of grunts, and three pieces built from movement atoms. The atoms are steps, slides, short slides, leaps no chess piece makes (2–2, 2 straight, 3–1, 3–2, 3 straight), and a cannon that slides and captures by hopping one piece. Grunts step forward and capture diagonally forward, sideways or straight ahead.
  - **Names and faces:** every piece has an invented name and wears a diagram of its own movement: dots for leaps, lines for slides, dashes for the hop. Tap any piece to read how it moves.
  - **Cooked rules (one to three a match):** edges wrap; captures convert the captured piece to your side instead of removing it; you can swap places with your own piece; every third turn you move twice; grunts promote to the match's strongest piece; crown race (get your crown to the far side to win).
  
  Take the enemy crown to win; a side with no moves loses.
- **The commentator,** Gary Glorp, expects ordinary chess. Moves that look like chess he names, confidently and wrongly ("That, folks, is castling."). Anything else stuns him: odd leaps, wrapping, conversions, swaps, double moves, hops, promotions and crown races. His eyes and mouth widen with each shock. The third time he sees a thing, he claims he saw it coming. He sometimes predicts the opponent's move, never correctly on purpose. With Sound on, he speaks.
- **Egg:** you are the egg.
  1. A snake is about to take its next moves (15 at level 1, three more each level). It heads for the food you can see by the shortest way round its own body, then for food that appears where you can't see it. Its route is fixed before you start, and hidden.
  2. **Scan** a tile to read, like minesweeper, how many squares within one of it the snake's head will cross. A zero opens its neighbours for free. You get 5 scans, plus one every second level.
  3. **Lay** your egg. If the snake's head crosses it, it's eaten and you lose one of three lives. If not, it hatches, scoring 100 a level plus 40 for every square of the route next to it, so closer calls score more.
  
  After each round, the route is shown in red. The snake grows by one each level. Your best score is kept in this browser.

## Keeping it smooth

- **Hidden tab:** the sim and the drawing rest while the tab is hidden, and pick up where they left off when you come back. Peers' pulses wait too. The band keeps playing if it's on, from the audio thread.
- **No readbacks every frame:** copying a WebGL picture back makes the processor wait for the GPU. The look detector does it every 5 seconds (it was 1.5). Holding a peak, which also gathers every trail in the sim, happens at most every 15 seconds (it was 4). Neither runs while recording.
- **Flat view:** the memory map has its own canvas, scaled up by the browser and redrawn only when the map changes. Particles are drawn in one path per colour, with a glow only when there are 200 or fewer. In a 45-second test with 768 particles, idle time on the page's thread went from 1.8 s to 7.6 s, image drawing from 2.7 s to 0.1 s, and long tasks from 11 to 5.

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
