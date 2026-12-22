// Run the EXISTING Skybridge app/DevTools with an in-memory backend.
// This entry is never imported by src/ or included in the production build.
import { registerHooks } from "node:module";
import { register } from "tsx/esm/api";
import { fixture } from "../tests/fixtures/supabase.mjs";

Object.assign(process.env, {
  NODE_ENV: "development", __PORT: "4317", SKYBRIDGE_TELEMETRY_DISABLED: "1",
  SUPABASE_URL: "https://example.invalid", SUPABASE_SECRET_KEY: "preview-placeholder",
  DEMO_CART_ID: "isolated-preview-cart",
});
// Prevent accidental network access from any server-side tool handler.
globalThis.fetch = async () => { throw new Error("Network forbidden in isolated preview"); };
register();
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@supabase/supabase-js") return { url: new URL("../tests/fixtures/supabase.mjs", import.meta.url).href, shortCircuit: true };
    if (specifier === "dotenv/config") return { url: "data:text/javascript,export{}", shortCircuit: true };
    return next(specifier, context);
  },
});
const { app } = await import("../src/server.ts");
// Fixture controls and deployment denial exist only in this local test entry.
app.express.use("/__skybridge/deploy", (_req, res) => res.status(403).end());
app.express.post("/__fixture/fail-next-cart-read", (_req, res) => {
  fixture.failNextCartRead = true;
  res.json({ ok: true });
});
await app.run();
console.log("Isolated mock preview: http://localhost:4317/ — memory-only cart; no real Supabase access.");
