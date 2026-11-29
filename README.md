# Null Light

A billiard particle sim where the trails are the memory. Live at **https://hexfield.org**.

Open `index.html` in a browser to run it solo. No build step.

## How the memory works

- **Phase memory:** the table is split into 128×128 cells, each with 12 heading bins of 15°. A particle can enter a cell only on a heading the cell hasn't used in its current layer. If that heading is taken, the particle turns to the nearest unused one, and the turn shows as a kink in the light.
- **Layers:** once a cell has used all 12 headings, it opens a new layer and they become available again. A heading only repeats after every other heading in that cell has had its turn, so a field can run forever without stalling. Forced passes stay around 1% even past a million steps.
- **Bounce memory:** each wall spot × outgoing heading happens once per layer. A repeated bounce gets bent to the nearest unused angle.
- **Design memory:** skipped fields go to a local archive with a fingerprint (12×12 regions × 6 headings). If a running field correlates more than 40% with an archived one, its particles are jolted onto new headings. A field that still echoes when skipped is rejected.
- **Fields run until you skip them.** The solo field is saved to IndexedDB every few seconds, so a reload resumes it.

## Depth mode (3D)

The default space is now **Depth**. The table is extruded into a tunnel, from the near face (z = 0) to the far face (z = 1), with pegs becoming columns. It's drawn in one-point perspective with the vanishing point at the centre of the screen: the camera sits 1.2 units in front, so the far face shows at 0.55 scale. Trails get thinner and dimmer with depth.

- **Depth memory:** 40×40×40 cells, each with 16 undirected headings spread over the sphere (a Fibonacci hemisphere). That's about 1M states per layer, against 196k on the flat table. The same layered no-repeat rule applies. A refused particle turns toward the nearest unused heading axis, and the latest-move line says whether it turned deeper, back toward the viewer or across the tunnel.
- **Wall memory:** each end-face patch, or each side-wall angle × depth band, can send a given heading out only once per layer.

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

Each field gets a space (depth or flat), a table (circle, Bunimovich stadium, Sinai, mushroom, polygons, ellipse or peanut, plus random pegs), one of 12 palettes (each with **12 colours**), one of 12 overlap blends and one of 5 colour rules. That makes 10,080 recipes, and new fields pick whichever combination overlaps least with the archive.

Colour rules: *Shared memory* (any light blocks every colour), *Own lane* (each colour only avoids its own light), *Pairs* (a path can carry two colours at most, never one twice), *Dye* (a blocked particle may take the colour that blocked it), *Swap* (colliding particles trade colours).

The "latest move" line shows the most recent thing the field did that was new to it: a refused heading and the turn it forced, a cell opening a new layer, a dye or a swap.

## Shared fields (hexfield.org)

- One person runs a shared field at a time on a 2-minute lease. Everyone else watches the picture update.
- The runner saves the full constraint memory (about 80 KB compressed) and the picture every 45 seconds.
- When the runner leaves or goes idle, anyone can take over.
- The board ranks people by steps contributed. The server adds the steps itself and caps them by elapsed time, so counts can't be inflated.

Pieces:

- `supabase/migrations/…_null_light_shared_fields.sql`: tables `nl_fields` and `nl_checkpoints`, with RLS. Browsers can read but never write tables directly: all writes go through `nl_create_field`, `nl_claim`, `nl_checkpoint` and `nl_release`, and the lease token can't be read.
- `worker/`: a Cloudflare Worker that serves the page and passes `/api/*` through to Supabase, so the key stays server-side. Build with `node worker/build.mjs`, then deploy with `npx wrangler deploy -c worker/wrangler.toml`.
- The Worker needs `SUPABASE_URL` (in `wrangler.toml`) and a `SUPABASE_KEY` secret (the project's publishable key): `npx wrangler secret put SUPABASE_KEY -c worker/wrangler.toml`.

Keys: `Space` pause · `S` skip · `M` memory overlay · `T` structure overlay · `R` toggle the no-repeat rules.
