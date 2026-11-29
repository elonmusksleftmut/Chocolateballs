# Null Light

A billiard particle sim where the trails are the memory. Live at **https://hexfield.org**.

Open `index.html` in a browser to run it solo. No build step.

## How the memory works

- **Phase memory:** the table is split into 128×128 cells, each with 12 heading bins of 15°. A particle can enter a cell only on a heading the cell hasn't used in its current layer. If that heading is taken, the particle turns to the nearest unused one, and the turn shows as a kink in the light.
- **Layers:** once a cell has used all 12 headings, it opens a new layer and they become available again. A heading only repeats after every other heading in that cell has had its turn, so a field can run forever without stalling. Forced passes stay around 1% even past a million steps.
- **Bounce memory:** each wall spot × outgoing heading happens once per layer. A repeated bounce gets bent to the nearest unused angle.
- **Design memory:** skipped fields go to a local archive with a fingerprint (12×12 regions × 6 headings). If a running field correlates more than 40% with an archived one, its particles are jolted onto new headings. A field that still echoes when skipped is rejected.
- **Fields run until you skip them.** The solo field is saved to IndexedDB every few seconds, so a reload resumes it.

## Recipes

Each field gets a table (circle, Bunimovich stadium, Sinai, mushroom, polygons, ellipse or peanut, plus random pegs), one of 12 palettes (each with **12 colours**), one of 12 overlap blends and one of 5 colour rules. That makes 5,040 recipes, and new fields pick whichever combination overlaps least with the archive.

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

Keys: `Space` pause · `S` skip · `M` memory overlay · `R` toggle the no-repeat rule.
