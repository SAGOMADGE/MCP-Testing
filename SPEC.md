# Shopping Cart MCP — implementation and delivery specification

## Agreed scope

Prepare the existing Skybridge 2.1.0 / React / TypeScript / Supabase demo for Nugzar.
Browse the real catalog, inspect product details, and manage the shared demo cart
through conversation and three independent React views. The assistant interprets intent;
the six MCP tools supply facts and perform explicitly requested cart operations.
Scenario Modeler remains a client-side preview, not a seventh business tool.

Catalog additions track pending requests per product ID: only that product's
button is busy, duplicate in-flight additions are blocked, and other products
can be added concurrently. A confirmed write keeps its lock through the verification
read; write failures and settled verification reads release the product lock.

## Final local delivery (22 December 2026)

The final delivery includes a local Git commit and freshly generated handoff and
source archives. Publication and live writes are outside this acceptance run.
When the host reuses a View, a new invocation replaces the local read and
navigation state. Writes already in flight retain their product locks. Details
must verify an uncertain addition before offering to add that product again,
including after another details invocation. A read reports its current quantity,
including zero. Initial MCP errors end the loading state in all three Views.
The remote checker must follow the executable entry and its module dependencies
for each View. Local verification uses the built assets and an isolated backend.

## Historical authorization (16 December 2026)

Stage 1 has been accepted. The user now authorizes stages 2–7 in one session,
including implementation, focused regression tests, safe local visual checks,
unused mascot cleanup and documentation. No further per-stage approval is needed.

- Preserve the existing backend queries, six tools, endpoint, design and features.
- Do not change dependencies, database/schema/real data, authorization, plugin
  manifests or hosting. No deployment, commit or push.
- Fix implementation regressions within this scope; use mock data for writes.
- Record actual results in `docs/VALIDATION.md`, preserving historical checks.
- Local generated build/check artifacts and an isolated UI test host are permitted;
  they are not a deployment or a replacement production server.

Baseline: branch `main`, commit `d395535457eebdab41692545e3d544d00728bdb8`
(`Polish project README with features, setup and verification guide`); Git was
clean before stage 1. At baseline only `get-products` declared a view, and
`src/views/products.tsx` contained catalog, details and cart UI. Stages 2–7 now
implement the mapping below locally.

## Implemented tool-to-view mapping

Keep the existing six tools, their inputs, business semantics and Supabase backend.

| MCP tool | View component | Entry module | Initial content |
| --- | --- | --- | --- |
| `get-products` | `products` | `src/views/products.tsx` | Product catalog |
| `get-product-details` | `product-details` | `src/views/product-details.tsx` | Requested product and related products |
| `get-cart` | `cart` | `src/views/cart.tsx` | Shared demo cart |
| `add-to-cart` | None | None | Structured and textual action result |
| `update-cart-item` | None | None | Structured and textual action result |
| `remove-from-cart` | None | None | Structured and textual action result |

Each view component belongs to its own tool. Use Skybridge 2.1.0's existing
`registerTool({ view: { component, csp } }, handler)` mechanism and the typed
`useToolInfo` / `useCallTool` helpers. Reuse UI components and local hooks, not
standalone view entry modules that read a different invocation's host context.

## Nugzar's requirements and acceptance criteria

1. Direct calls to the three read tools open only their corresponding views.
   Product Details and Cart must work without a preceding catalog call and must
   not mount the catalog grid, catalog filters or Scenario Modeler.
2. Cart write tools remain without view resources. A write must not reopen the
   catalog. An explicit follow-up `get-cart` may display the Cart View.
3. Product details follow `Supabase -> MCP handler -> structuredContent -> React`.
   Keep `{ product, relatedProducts }`; render the image URL from `product.image`
   inside React together with title, price, description and category. Image, text
   and product actions must refer to the same selected product ID, including
   after selecting a related product. Provide loading, missing-data/error and
   failed-image states. Allow the required image origins in each relevant view's CSP.
4. Keep meaningful textual `content` alongside structured results for clients
   without React UI. The host displays the authored React view; the agent must
   not substitute an invented interface for it.
5. Preserve the current design, themes, responsive behavior, filters, cart actions,
   related-product navigation, per-product add locks and Scenario Modeler.
   Catalog buttons may use local navigation to reusable details/cart components;
   display one primary screen at a time and preserve catalog/planner state on return.
6. Reuse `ToolOutput<AppType, ...>` and typed helpers. Do not introduce a global
   state store, new SDK, dependencies or unnecessary backend restructuring.
7. Remove `src/views/images/mascot/*.png` only after confirming no references;
   verify the production build after removal.

## State and refresh boundaries

- Supabase remains the authoritative source for the shared demo cart.
- A directly opened view initially uses its originating tool result; avoid a
  redundant initial fetch. UI-initiated reads use `useCallTool` and its result.
- Re-read the cart after a confirmed write in the initiating UI; fetch fresh data
  when opening its cart screen and retain explicit manual refresh.
- Handle transport failures and MCP `isError` results separately. Do not claim
  success without confirmation or present an old initial snapshot as a successful
  refresh. Preserve protection against duplicate in-flight additions.
- Polling (including the proposed 15-second interval), Supabase Realtime and
  automatic synchronization between iframes are explicitly deferred until after
  the separate State discussion. Do not implement timers, focus-based automatic
  synchronization or a cross-iframe event bus in this implementation.
- Independent already-open views are not promised automatic updates. A new tool
  call, opening the cart, manual refresh or the initiating UI's post-write read
  obtains current data; local hooks are not shared across iframe instances.

## Implementation and local acceptance

- `useProductDetails` selects one product ID and rejects older success/error
  responses using request versions. Its initial host result causes no extra call.
- `useCart` owns local read state, request versions, errors and per-product locks.
  Different product additions remain independent; quantity-dependent operations
  wait for an authoritative cart snapshot. Write acknowledgments are checked
  against the requested product ID. Refresh failures clear obsolete snapshots;
  a successful write followed by a failed read is reported distinctly.
- Products uses local `catalog | details | cart` navigation. Its hidden catalog
  subtree remains mounted to preserve filters and Scenario Modeler state.
  Standalone views do not import or mount the Products entry.
- `ProductDetails`, `CartPanel` and `ProductImage` are shared presentation
  components. Images come from tool output, with an accessible failure fallback.
- Three resource URIs and three production entry bundles are checked. The source
  and packaged shopping-assistant Skill are identical. Thirteen unreferenced
  mascot PNGs were removed, followed by a successful production build.
- `scripts/preview-mock.mjs` starts the existing app and DevTools on port 4317,
  replacing only the backend module with an in-memory fixture and denying server
  fetch. It is outside the production entry and requires no new dependency.
- Actual checks and the remaining visual-host limitation are recorded in
  `docs/VALIDATION.md`; reproducible steps are in `docs/LOCAL-ACCEPTANCE.md`.

## Architecture and delivery

- One existing endpoint: https://mcp-testing-5679d679.alpic.live/mcp
- Alpic hosts the server and compiled React view; Supabase stays server-side.
- Portable plugin: Agent Plugins 1.0 root plugin.json, mcp.json and bundled Skill.
- Codex compatibility overlay and repo marketplace use the same endpoint/Skill.
- Exclude personal .app.json and all account IDs from distributed artifacts.
- Keep the existing locally edited .app.json untouched as legacy account metadata.
- A ZIP import, plugin installation, MCP connection, tool call, and UI render are
  distinct checks. Record each independently; do not imply cross-account success.
- If direct import does not activate MCP, document recipient-owned MCP registration
  plus Skill attachment as a separate setup route, and manual MCP + Skill as a
  fallback, explicitly not equivalent to full plugin installation.

## Historical delivery verification scope

Build/typecheck, validate manifests and deterministic ZIP contents, test all six
handlers against an isolated mock backend, and run read-only remote MCP checks.
Inspect the real React integration in an available host. No production write tests.
No guarantees of UI in terminal clients, mobile eligibility, or untested accounts.
Provide Russian installation guides, a short handoff README, and evidence/results.

The historical workflow does not authorize deployment, real cart writes or
dependency changes. Current authorization and deferred State work take precedence.
