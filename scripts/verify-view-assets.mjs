import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import ts from "typescript";

// Inspect module literals without executing any code from the remote server.
function dependencies(source) {
  const file = ts.createSourceFile("view.js", source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  assert.equal(file.parseDiagnostics.length, 0, "Invalid JavaScript in view resource");
  const imports = [];
  function visit(node) {
    let specifier;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier;
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      specifier = node.arguments[0];
      assert(specifier && ts.isStringLiteralLike(specifier), "Cannot verify computed JavaScript import");
    }
    if (specifier && ts.isStringLiteralLike(specifier)) imports.push(specifier.text);
    ts.forEachChild(node, visit);
  }
  visit(file);
  return imports;
}

/**
 * @param {string} html
 * @param {string} endpoint
 * @param {string} view
 * @param {(url: URL, options: RequestInit) => Promise<Response>} fetchAsset
 * @returns {Promise<string[]>}
 */
export async function verifyViewAssets(html, endpoint, view, fetchAsset = fetch) {
  const document = JSDOM.fragment(html);
  const origin = new URL(endpoint).origin;
  const seen = new Map();
  async function verify(reference, base, kind) {
    const url = new URL(reference, base);
    assert.equal(url.origin, origin, "Unexpected asset origin");
    if (seen.has(url.href)) {
      assert.equal(seen.get(url.href), kind, "Conflicting resource types");
      return;
    }
    seen.set(url.href, kind);
    const response = await fetchAsset(url, { redirect: "error", signal: AbortSignal.timeout(20000) });
    assert(response.ok, `Asset HTTP ${response.status} for ${url.pathname}`);
    const mime = response.headers.get("content-type")?.split(";")[0].trim();
    assert(kind === "css" ? mime === "text/css" : /^(application|text)\/(java|ecma)script$/.test(mime ?? ""),
      `Unexpected MIME type for ${url.pathname}`);
    const body = await response.text();
    assert(body.trim(), `Empty asset: ${url.pathname}`);
    if (kind === "js") {
      for (const dep of dependencies(body)) await verify(dep, url, "js");
    }
  }
  const entries = [];
  for (const script of document.querySelectorAll('script[type="module"]')) {
    const src = script.getAttribute("src");
    if (src) entries.push(src);
    else entries.push(...dependencies(script.textContent));
  }
  assert(entries.length, "No JavaScript entry in view HTML");
  // Vite emits <view>-<hash>.js. A valid bundle for a different View
  // must not mask a missing entry for the requested resource.
  assert(entries.some(entry => {
    const file = new URL(entry, endpoint).pathname.split("/").pop();
    return file === view + ".js" || (file.startsWith(view + "-") && /^[-\w]+\.js$/.test(file.slice(view.length + 1)));
  }), `Missing JavaScript entry for ${view}`);
  for (const entry of entries) await verify(entry, endpoint, "js");
  for (const link of document.querySelectorAll('link[rel~="stylesheet"][href]')) {
    await verify(link.getAttribute("href"), endpoint, "css");
  }
  return [...seen.keys()];
}
