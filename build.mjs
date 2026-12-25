import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(dir, "src");
const tpl = fs.readFileSync(path.join(srcDir, "template.html"), "utf8");
const css = fs.readFileSync(path.join(srcDir, "styles.css"), "utf8");
const jsFiles = ["data.js", "compiler.js", "levels.js", "engine.js", "codeview.js", "renderer.js", "labs.js", "stage_review.js", "platform-session.js", "app.js"];
const js = jsFiles
  .map(f => `// ==== ${f} ====\n` + fs.readFileSync(path.join(srcDir, f), "utf8"))
  .join("\n\n")
  .replace(/<\/script>/gi, "<\\/script>");

let out = tpl.replace(
  `<link rel="stylesheet" href="styles.css" />`,
  `<style>\n${css}\n  </style>`
);
out = out.replace(
  /<script src="data\.js"><\/script>[\s\S]*?<script src="app\.js"><\/script>/,
  `<script>\n${js}\n  </script>`
);

if (/<link\b/i.test(out) || /<script[^>]+src=/i.test(out)) {
  throw new Error("Bundling failed: external link/script still present!");
}

const m = out.match(/<script>([\s\S]*?)<\/script>/);
if (!m) throw new Error("No inline script found");
new Function(m[1]);
fs.writeFileSync(path.join(dir, "index.html"), out, "utf8");
const distDir = path.join(dir, "dist");
fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(path.join(distDir, "index.html"), out, "utf8");
console.log(`Built self-contained index.html & dist/index.html (${(out.length / 1024).toFixed(1)} KB)`);
