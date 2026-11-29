# Null Light

A billiard particle sim where the trails are the memory.

Open `index.html` in a browser. No build step.

- **Phase memory:** the table is split into 128×128 cells. Each cell has 12 heading bins of 15°. A particle can enter a cell only on a heading that cell has never seen. If its heading is already used there, it turns to the nearest unused one, and that turn shows up as a kink in the light.
- **Bounce memory:** each wall spot × outgoing heading can happen once. A repeated bounce gets bent to the nearest unused angle.
- **Design memory:** each finished design gets a fingerprint (12×12 regions × 6 headings) and is compared with the archive. If a running design drifts past 40% correlation with an archived one, the particles get jolted onto new headings. If it still echoes at the end, it's rejected. The archive is kept in localStorage, so the rule carries over between visits.
- **Recipes:** every design gets a table (circle, Bunimovich stadium, Sinai, mushroom, polygons, ellipse, peanut, plus random pegs), one of 12 palettes, one of 12 overlap blends (additive, screen, lighten, difference, exclusion, XOR, hue, colour dodge, hard light, paint over, underlay, multiply) and one of 5 colour rules. That's 5,040 recipes, and new designs pick whichever combination overlaps least with the archive.
- **Colour rules:** *Shared memory* (any light blocks every colour), *Own lane* (each colour only avoids its own light), *Pairs* (a path can carry two colours at most, never one twice), *Dye* (a blocked particle may take the colour that blocked it), *Swap* (colliding particles trade colours).

Keys: `Space` pause · `N` new design · `M` memory overlay · `R` toggle the no-repeat rule.
