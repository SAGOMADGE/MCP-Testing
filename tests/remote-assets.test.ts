import { expect, it } from "vitest";
import { verifyViewAssets } from "../scripts/verify-view-assets.mjs";

const endpoint = "https://shop.example/mcp";
const html = `<script type="module">import('https://shop.example/assets/cart.js')</script>
  <link rel="stylesheet" href="/assets/site.css">`;
const files = {
  "/assets/cart.js": 'import "./shared.js"; export {lazy} from "./lazy.js";',
  "/assets/shared.js": 'import("./lazy.js");',
  "/assets/lazy.js": 'export function lazy(){return import("./shared.js")}',
  "/assets/site.css": "body { color: black }",
};
function fixture(overrides: Record<string, string | null> = {}) {
  const served: Record<string, string | null> = { ...files, ...overrides };
  return async (url: URL) => {
    const body = served[url.pathname];
    return new Response(body, { status: body == null ? 404 : 200,
      headers: { "content-type": url.pathname.endsWith(".js") ? "text/javascript" : "text/css" } });
  };
}
it("verifies inline import(), static imports, re-exports, lazy chunks and CSS once, including cycles", async () => {
  const urls = await verifyViewAssets(html, endpoint, "cart", fixture());
  expect(urls.map(url => new URL(url).pathname).sort()).toEqual(Object.keys(files).sort());
});
it.each(["/assets/cart.js", "/assets/lazy.js", "/assets/site.css"])("rejects missing %s", async path => {
  await expect(verifyViewAssets(html, endpoint, "cart", fixture({ [path]: null }))).rejects.toThrow("404");
});
it("rejects a CSS-only result and external module dependencies", async () => {
  await expect(verifyViewAssets('<link rel="stylesheet" href="/assets/site.css">', endpoint, "cart", fixture())).rejects.toThrow("No JavaScript");
  await expect(verifyViewAssets(html, endpoint, "cart", fixture({ "/assets/lazy.js": 'import("https://other.example/module.js")' }))).rejects.toThrow("origin");
});

it("rejects another view's valid module and HTML served in place of JavaScript", async () => {
  await expect(verifyViewAssets(html, endpoint, "products", fixture())).rejects.toThrow("entry for products");
  const fallback = async () => new Response("<html></html>", { headers: { "content-type": "text/html" } });
  await expect(verifyViewAssets(html, endpoint, "cart", fallback)).rejects.toThrow("MIME");
});
