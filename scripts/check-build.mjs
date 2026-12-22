import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "dotenv";

assert(existsSync("dist/__entry.js"), "Run npm run build first");
const manifest = JSON.parse(readFileSync("dist/assets/.vite/manifest.json", "utf8"));
const views = ["products", "product-details", "cart"];
const viewFiles = views.map(view => {
  const entry = manifest[`skybridge:view:${view}`];
  assert(entry?.isEntry, `React view absent from build: ${view}`);
  assert(existsSync(join("dist/assets", entry.file)), `Missing bundle for ${view}`);
  return entry.file;
});
assert.equal(new Set(viewFiles).size, views.length, "Views must have separate entry bundles");
assert.deepEqual(Object.keys(manifest).filter(key => key.startsWith("skybridge:view:")).sort(),
  views.map(view => `skybridge:view:${view}`).sort(), "Unexpected view entry (write tools must have no view)");
const env = existsSync(".env") ? parse(readFileSync(".env")) : {};
const secret = env.SUPABASE_SECRET_KEY;
let files = 0;
function check(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) check(path);
    else {
      const content = readFileSync(path, "utf8");
      assert(!secret || !content.includes(secret), `Server key leaked into ${path}`);
      assert(!/SUPABASE_SECRET_KEY|DEMO_CART_ID|sb_secret_[A-Za-z0-9_-]+/.test(content), `Server-only config in ${path}`);
      files++;
    }
  }
}
check("dist/assets");
console.log(`PASS: production entry, 3 independent React views (${views.join(", ")}), ${files} asset files checked for server-only config and key leakage`);
