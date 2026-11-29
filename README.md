# Null Light

A billiard particle sim where the trails are the memory.

Open `index.html` in a browser. No build step.

- **Phase memory:** the table is split into 128×128 cells. Each cell has 12 heading bins of 15°. A particle can enter a cell only on a heading that cell has never seen. If its heading is already used there, it turns to the nearest unused one, and that turn shows up as a kink in the light.
- **Bounce memory:** each wall spot × outgoing heading can happen once. A repeated bounce gets bent to the nearest unused angle.
- **Design memory:** each finished design gets a fingerprint (12×12 regions × 6 headings) and is compared with the archive. If a running design drifts past 40% correlation with an archived one, the particles get jolted onto new headings. If it still echoes at the end, it's rejected. The archive is kept in localStorage, so the rule carries over between visits.
- Tables rotate through circle, Bunimovich stadium, Sinai, mushroom, polygons, ellipse and peanut, with random pegs, seeds and palettes.

Keys: `Space` pause · `N` new design · `M` memory overlay · `R` toggle the no-repeat rule.
