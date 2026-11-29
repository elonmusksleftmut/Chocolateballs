// Wraps index.html in a full document and embeds it in the Worker: node worker/build.mjs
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
<meta name="description" content="A billiard light sim where trails are memory and no path is ever drawn twice.">
</head>
<body>
${body}
</body>
</html>
`;
const src = readFileSync(join(here, "src.js"), "utf8").replace("const PAGE = __PAGE__;", () => `const PAGE = ${JSON.stringify(page)};`);
if (src.includes("const PAGE = __PAGE__;")) throw new Error("page was not embedded");
mkdirSync(join(here, "dist"), { recursive: true });
writeFileSync(join(here, "dist", "worker.js"), src);
console.log(`worker/dist/worker.js: ${(src.length / 1024).toFixed(1)} KB`);
