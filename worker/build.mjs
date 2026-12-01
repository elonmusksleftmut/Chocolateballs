// Wraps index.html (and Hexfield 1's game/index.html with game/core.js) in full documents and embeds them in the Worker: node worker/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const body = readFileSync(join(here, "..", "index.html"), "utf8");
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
</head>
<body>
${body}
</body>
</html>
`;
// Hexfield 1: the game page and its shared simulation core, which the Worker's arena also runs
const core = readFileSync(join(here, "..", "game", "core.js"), "utf8");
const gameBody = readFileSync(join(here, "..", "game", "index.html"), "utf8").replace("/*__CORE__*/", () => core);
const game = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
</head>
<body>
${gameBody}
</body>
</html>
`;
// Channels: the side tab at /tv
const tvBody = readFileSync(join(here, "..", "tv", "index.html"), "utf8");
const tv = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
</head>
<body>
${tvBody}
</body>
</html>
`;
// the Intergalactic Arcade at /arcade
const arcadeBody = readFileSync(join(here, "..", "arcade", "index.html"), "utf8");
const arcade = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
</head>
<body>
${arcadeBody}
</body>
</html>
`;
// the visualiser at /vis
const visBody = readFileSync(join(here, "..", "vis", "index.html"), "utf8");
const vis = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
</head>
<body>
${visBody}
</body>
</html>
`;
// the band's audio-thread module, served at /band-worklet.js
const band = readFileSync(join(here, "..", "band-worklet.js"), "utf8");
const src = readFileSync(join(here, "src.js"), "utf8")
  .replace("const PAGE = __PAGE__;", () => `const PAGE = ${JSON.stringify(page)};`)
  .replace("const GAME = __GAME__;", () => `const GAME = ${JSON.stringify(game)};`)
  .replace("const TV = __TV__;", () => `const TV = ${JSON.stringify(tv)};`)
  .replace("const ARCADE = __ARCADE__;", () => `const ARCADE = ${JSON.stringify(arcade)};`)
  .replace("const BAND = __BAND__;", () => `const BAND = ${JSON.stringify(band)};`)
  .replace("const VISPAGE = __VIS__;", () => `const VISPAGE = ${JSON.stringify(vis)};`)
  .replace("// __CORE__", () => core);
if (src.includes("const PAGE = __PAGE__;") || src.includes("const GAME = __GAME__;") || src.includes("const TV = __TV__;") || src.includes("const ARCADE = __ARCADE__;") || src.includes("const BAND = __BAND__;") || src.includes("const VISPAGE = __VIS__;") || src.includes("// __CORE__") || gameBody.includes("/*__CORE__*/")) throw new Error("page, game or core was not embedded");
writeFileSync(join(here, "..", "game", "dist.html"), game);
mkdirSync(join(here, "dist"), { recursive: true });
writeFileSync(join(here, "dist", "worker.js"), src);
console.log(`worker/dist/worker.js: ${(src.length / 1024).toFixed(1)} KB`);
