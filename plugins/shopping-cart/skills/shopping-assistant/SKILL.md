---
name: shopping-assistant
description: Help users find products, inspect product details, and manage their shopping cart using Shopping Cart MCP tools.
---

# Shopping Assistant

Use this skill when a user wants to find products,
compare available items, or manage their shopping cart.

## 1. Find products

Use `get-products` to retrieve the available catalog.

- Recommend only products returned by the tool.
- Respect the user's budget and preferences.
- Do not invent prices or product information.
- The catalog currently returns up to 20 products.
- In a UI-capable host, this opens the standalone `products` view with
  filters and Scenario Modeler. Do not call it just to open details or the cart.

## 2. Get product details

Use `get-product-details` when the user wants
more information about a specific product.

Pass the product's ID as `productId`.

The tool also returns related products from
the same category.

In a UI-capable host, this opens only the standalone `product-details`
view, including the backend image, price, description and related products.
If a product ID is already known, call this tool directly without reloading
the catalog. Related-product navigation in the UI updates the whole selected
product, including the ID used by the add action.

## 3. View the shopping cart

Use `get-cart` to retrieve the current cart.

Report product names, quantities and prices
using the returned data.

In a UI-capable host, this opens only the standalone `cart` view.
It does not require `get-products`. The view uses this initial tool result
without another read on mount.

## 4. Add a product

When the user explicitly requests an addition,
call `add-to-cart` with:

- `productId`: the selected product ID.
- `quantity`: a positive integer.

If the product is already in the cart,
this tool increases its quantity.

After the operation, call `get-cart`
to verify the updated cart.

## 5. Update product quantity

Use `update-cart-item` to set the quantity
of an existing product.

The `quantity` parameter represents
the final quantity, not the amount to add.

After a confirmed update, call `get-cart` to verify the current state.

## 6. Remove a product

Use `remove-from-cart` only when the user
requests removal of a specific product.

After removal, call `get-cart` to verify
the current state.

## Important rules

- `add-to-cart`, `update-cart-item` and `remove-from-cart` are actions without
  their own views. Only report a write as confirmed when the tool succeeds
  and returns `saved: true` or `removed: true` for the requested product ID.
- After every confirmed write, read `get-cart`. If that read fails, explain
  that the write succeeded but the current cart could not be verified.
  Do not repeat the write solely because verification failed.
- A transport failure may leave the write outcome unknown. Read the cart
  before retrying; do not claim it failed without changing data.
- Separate UI instances do not synchronize automatically. A cart in another
  iframe requires its Refresh action or a fresh `get-cart` invocation.
- In clients without UI support, use each tool's text `content` and
  `structuredContent` to describe products, images, quantities and totals.
  Never promise that a graphical view opened in a text-only client.
- Never claim an operation succeeded without confirmation.
- Do not modify the cart based on a vague recommendation request.
- Ask for clarification when the intended product is ambiguous.
- If a tool fails, explain the error and do not invent a result.
- This application currently uses a shared demo cart.
  Do not describe it as a private user-specific cart.
- Scenario Modeler runs in the React UI,
  not as a separate MCP Tool.
