// @vitest-environment jsdom
import { act, createElement } from "react";
import { expect, it, vi } from "vitest";
import { useCart } from "../src/hooks/useCart.js";
import { cartItem, complete, mock, setupUI } from "./ui-mock.js";

vi.mock("@/helpers.js", async () => (await import("./ui-mock.js")).helpers);
const ui = setupUI();
let cart: ReturnType<typeof useCart>;
function Probe() {
  cart = useCart({ items: [cartItem()] });
  return createElement("p", {}, JSON.stringify({ items: cart.items, error: cart.error, loading: cart.isLoading }));
}

it.each(["success", "MCP", "transport"])("ignores a late %s read after a newer read", kind => {
  ui.render(createElement(Probe));
  act(() => { cart.refresh(); cart.refresh(); });
  complete(mock.requests[1], { structuredContent: { items: [cartItem(5)] } });
  complete(mock.requests[0], kind === "success" ? { structuredContent: { items: [] } } : kind === "MCP" ? { isError: true } : new Error("late"));
  expect(cart.items?.[0].quantity).toBe(5);
  expect(cart.error).toBeUndefined();
  expect(cart.isLoading).toBe(false);
});

it("invalidates a pre-write read and keeps the product locked until verification ends", () => {
  ui.render(createElement(Probe));
  act(() => { cart.refresh(); cart.add(1); });
  complete(mock.requests[0], { structuredContent: { items: [cartItem(99)] } });
  expect(cart.items).toBeUndefined();
  complete(mock.requests[1], { structuredContent: { productId: 1, saved: true, quantity: 3 } });
  act(() => { cart.add(1); cart.remove(1); cart.update(1, 7); });
  expect(mock.requests.map(r => r.name)).toEqual(["get-cart", "add-to-cart", "get-cart"]);
  expect(cart.pendingProductIds.has(1)).toBe(true);
  complete(mock.requests[2], { structuredContent: { items: [cartItem(3)] } });
  expect(cart.items?.[0].quantity).toBe(3);
  expect(cart.pendingProductIds.size).toBe(0);
});

it("allows different products to add independently while rejecting conflicting operations", () => {
  ui.render(createElement(Probe));
  act(() => { cart.add(1); cart.add(1); cart.remove(1); cart.update(1, 4); cart.add(2); });
  expect(mock.requests.map(r => r.args.productId)).toEqual([1, 2]);
  complete(mock.requests[1], { structuredContent: { productId: 2, saved: true } });
  complete(mock.requests[0], { structuredContent: { productId: 1, saved: true } });
  complete(mock.requests[3], { structuredContent: { items: [cartItem(4)] } });
  complete(mock.requests[2], { structuredContent: { items: [] } });
  expect(cart.items?.[0].quantity).toBe(4);
  expect(cart.pendingProductIds.size).toBe(0);
  expect(cart.isLoading).toBe(false);
});

it("serializes cart changes that depend on a displayed quantity", () => {
  ui.render(createElement(Probe));
  act(() => { cart.update(1, 3); cart.remove(1); cart.update(2, 4); });
  expect(mock.requests.map(r => r.name)).toEqual(["update-cart-item"]);
  complete(mock.requests[0], { structuredContent: { productId: 1, saved: true } });
  complete(mock.requests[1], { structuredContent: { items: [cartItem(3)] } });
  act(() => cart.update(1, 4));
  expect(mock.requests[2].args).toEqual({ productId: 1, quantity: 4 });
});

it("blocks quantity changes immediately when refresh starts, before React renders", () => {
  ui.render(createElement(Probe));
  act(() => { cart.refresh(); cart.update(1, 3); cart.remove(1); });
  expect(mock.requests.map(r => r.name)).toEqual(["get-cart"]);
  complete(mock.requests[0], { isError: true });
  act(() => cart.update(1, 3));
  expect(mock.requests).toHaveLength(1);
  act(() => cart.refresh());
  complete(mock.requests[1], { structuredContent: { items: [cartItem(4)] } });
  act(() => cart.update(1, 5));
  expect(mock.requests[2].args).toEqual({ productId: 1, quantity: 5 });
});

it.each([{}, { saved: true, productId: 99 }])("rejects unconfirmed acknowledgments %j without verification or a success message", output => {
  ui.render(createElement(Probe));
  act(() => cart.add(1));
  complete(mock.requests[0], { structuredContent: output });
  expect(cart.error).toContain("Добавление не подтверждено");
  expect(mock.requests).toHaveLength(1);
  expect(cart.pendingProductIds.size).toBe(0);
});

it("retains another product's failure when a concurrent addition succeeds", () => {
  ui.render(createElement(Probe));
  act(() => { cart.add(1); cart.add(2); });
  complete(mock.requests[0], new Error("offline"));
  complete(mock.requests[1], { structuredContent: { productId: 2, saved: true } });
  complete(mock.requests[2], { structuredContent: { items: [] } });
  expect(cart.error).toContain("Товар 1: Добавление не подтверждено");
  expect(cart.pendingProductIds.size).toBe(0);
  act(() => cart.refresh());
  complete(mock.requests[3], { structuredContent: { items: [] } });
  expect(cart.error).toBeUndefined();
});

it("does not leave pending locks after a failed write invalidates another verification read", () => {
  ui.render(createElement(Probe));
  act(() => { cart.add(1); cart.add(2); });
  complete(mock.requests[0], { structuredContent: { productId: 1, saved: true } });
  complete(mock.requests[1], { isError: true });
  complete(mock.requests[2], { structuredContent: { items: [cartItem(10)] } });
  expect(cart.pendingProductIds.size).toBe(0);
  expect(cart.isLoading).toBe(false);
  expect(cart.items).toBeUndefined();
  expect(cart.error).toContain("Товар 2");
});

it("does not make invalid quantity or ID requests", () => {
  ui.render(createElement(Probe));
  act(() => { cart.update(1, 0); cart.update(1, 1.5); cart.add(-1); cart.remove(0); });
  expect(mock.requests).toHaveLength(0);
});

it("ignores a write result after its view unmounts", () => {
  ui.render(createElement(Probe));
  act(() => cart.add(1));
  ui.render(createElement("p", {}, "closed"));
  complete(mock.requests[0], { structuredContent: { productId: 1, saved: true } });
  expect(mock.requests).toHaveLength(1);
});

it("keeps separate view instances independent until an explicit refresh", () => {
  const carts: ReturnType<typeof useCart>[] = [];
  function Instance({ index }: { index: number }) {
    carts[index] = useCart({ items: [cartItem()] });
    return createElement("p", {}, carts[index].items?.[0]?.quantity);
  }
  ui.render(createElement("div", {}, createElement(Instance, { index: 0 }), createElement(Instance, { index: 1 })));
  act(() => carts[0].add(1));
  complete(mock.requests[0], { structuredContent: { productId: 1, saved: true } });
  complete(mock.requests[1], { structuredContent: { items: [cartItem(3)] } });
  expect(carts[0].items?.[0].quantity).toBe(3);
  expect(carts[1].items?.[0].quantity).toBe(2);
  expect(mock.requests).toHaveLength(2);
  act(() => carts[1].refresh());
  complete(mock.requests[2], { structuredContent: { items: [cartItem(3)] } });
  expect(carts[1].items?.[0].quantity).toBe(3);
});
