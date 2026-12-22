// @vitest-environment jsdom
import { act, createElement } from "react";
import { App } from "@modelcontextprotocol/ext-apps";
import { McpAppBridge } from "skybridge/web";
import { beforeEach, expect, it, vi } from "vitest";
import Cart from "../src/views/cart.js";
import Details from "../src/views/product-details.js";
import Products from "../src/views/products.js";
import { cartItem, detailsA, detailsB, productA, productB, setupUI } from "./ui-mock.js";

// Use the installed SDK's notification handlers, context stores and typed hooks.
// Replace just the host connection and tool transport.
const ui = setupUI();
let app: App;
beforeEach(async () => {
  vi.spyOn(App.prototype, "connect").mockResolvedValue(undefined);
  app = await McpAppBridge.getInstance().getApp();
});
function deliver(id: string, data: Record<string, unknown>, input = {}) {
  act(() => {
    app.ontoolinput!({ arguments: input });
    app.ontoolresult!({ content: [], structuredContent: data, _meta: { viewUUID: id } });
  });
}
const result = (data: Record<string, unknown>) => ({ content: [], structuredContent: data });
type Reply = ReturnType<typeof result>;
function deferred() {
  let resolve!: (reply: Reply) => void;
  const promise = new Promise<Reply>(done => { resolve = done; });
  return { promise, resolve };
}
async function click(name: string) {
  await act(async () => ui.button(name).click());
}

it("uses quantity 8 from a new host call after a local read of 3, despite an older outstanding read", async () => {
  const slow = deferred();
  const call = vi.spyOn(app, "callServerTool")
    .mockResolvedValueOnce(result({ items: [cartItem(3)] }))
    .mockReturnValueOnce(slow.promise)
    .mockResolvedValueOnce(result({ productId: 1, saved: true }))
    .mockResolvedValueOnce(result({ items: [cartItem(9)] }));
  deliver("cart-a", { items: [cartItem(2)] });
  ui.render(createElement(Cart));
  await click("Обновить корзину");
  expect(ui.container.querySelector(".shop-quantity span")?.textContent).toBe("3");
  await click("Обновить корзину");
  deliver("cart-b", { items: [cartItem(8)] });
  await act(async () => slow.resolve(result({ items: [] })));
  expect(ui.container.querySelector(".shop-quantity span")?.textContent).toBe("8");
  await click("Увеличить количество: " + productA.title);
  expect(call.mock.calls[2][0]).toEqual({ name: "update-cart-item", arguments: { productId: 1, quantity: 9 } });
});

it("keeps related navigation for one UUID, then discards late details and adds the new host product", async () => {
  const slow = deferred();
  const call = vi.spyOn(app, "callServerTool").mockResolvedValueOnce(result(detailsB))
    .mockReturnValueOnce(slow.promise).mockResolvedValueOnce(result({ productId: 3, saved: true }))
    .mockResolvedValueOnce(result({ items: [] }));
  deliver("details-a", detailsA, { productId: 1 });
  ui.render(createElement(Details));
  await click("Изучить товар: " + productB.title);
  deliver("details-a", detailsA, { productId: 1 });
  expect(ui.container.querySelector(".shop-detail")?.getAttribute("data-product-id")).toBe("2");
  await click("Изучить товар: " + productA.title);
  deliver("details-b", { product: { ...productA, id: 3 }, relatedProducts: [] }, { productId: 3 });
  await act(async () => slow.resolve(result(detailsA)));
  expect(ui.container.querySelector(".shop-detail")?.getAttribute("data-product-id")).toBe("3");
  await click("Добавить в корзину");
  expect(call.mock.calls[2][0].arguments).toEqual({ productId: 3, quantity: 1 });
});

it("keeps a pending write locked across host calls and verifies the committed quantity afterwards", async () => {
  const write = deferred();
  const call = vi.spyOn(app, "callServerTool").mockReturnValueOnce(write.promise)
    .mockResolvedValueOnce(result({ items: [cartItem(3)] }));
  deliver("write-a", { items: [cartItem(2)] });
  ui.render(createElement(Cart));
  await click("Увеличить количество: " + productA.title);
  deliver("write-b", { items: [cartItem(8)] });
  expect(ui.container.querySelector(".shop-quantity")).toBeNull();
  await act(async () => write.resolve(result({ productId: 1, saved: true })));
  expect(ui.container.querySelector(".shop-quantity span")?.textContent).toBe("3");
  expect(call.mock.calls.filter(([req]) => req.name === "update-cart-item")).toHaveLength(1);
});

it("rechecks a confirmed write when its verification read predates a new host snapshot", async () => {
  const slow = deferred();
  const call = vi.spyOn(app, "callServerTool").mockResolvedValueOnce(result({ productId: 1, saved: true }))
    .mockReturnValueOnce(slow.promise).mockResolvedValueOnce(result({ items: [cartItem(9)] }));
  deliver("checking-a", { items: [cartItem(2)] });
  ui.render(createElement(Cart));
  await click("Увеличить количество: " + productA.title);
  deliver("checking-b", { items: [cartItem(8)] });
  await act(async () => slow.resolve(result({ items: [cartItem(3)] })));
  expect(ui.container.querySelector(".shop-quantity span")?.textContent).toBe("9");
  expect(call.mock.calls.map(([req]) => req.name)).toEqual(["update-cart-item", "get-cart", "get-cart"]);
});

it("resets catalog navigation only for a new invocation", async () => {
  vi.spyOn(app, "callServerTool").mockResolvedValue(result({ items: [] }));
  const data = { products: [productA] };
  deliver("catalog-a", data);
  ui.render(createElement(Products));
  await click("Посмотреть корзину");
  deliver("catalog-a", data);
  expect(ui.container.querySelector(".shop-cart")).not.toBeNull();
  deliver("catalog-b", data);
  expect(ui.container.querySelector(".shop-cart")).toBeNull();
  expect(ui.button("Посмотреть корзину")).toBeDefined();
});

it.each([Products, Details, Cart])("renders a raw initial MCP failure in %s", View => {
  act(() => {
    app.ontoolinput!({ arguments: { productId: 1 } });
    app.ontoolresult!({ isError: true, content: [{ type: "text", text: "Simulated failure" }] });
  });
  ui.render(createElement(View));
  expect(ui.container.querySelector("[role=alert]")).not.toBeNull();
  expect(ui.container.querySelector("[role=status]")).toBeNull();
});

it.each([0, 5])("shows verified quantity %i after ambiguous add without replaying the write", async quantity => {
  const read = deferred();
  const call = vi.spyOn(app, "callServerTool").mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(read.promise);
  deliver("uncertain", detailsA, { productId: 1 });
  ui.render(createElement(Details));
  await click("Добавить в корзину");
  expect(ui.button("Требуется проверка корзины").disabled).toBe(true);
  deliver("uncertain-again", detailsA, { productId: 1 });
  expect(ui.button("Требуется проверка корзины").disabled).toBe(true);
  await click("Проверить состояние корзины");
  expect(ui.button("Требуется проверка корзины").disabled).toBe(true);
  await act(async () => read.resolve(result({ items: quantity ? [cartItem(quantity)] : [] })));
  expect(ui.container.querySelector("[role=status]")?.textContent).toContain(`сейчас в корзине ${quantity} шт.`);
  expect(ui.button("Добавить в корзину").disabled).toBe(false);
  expect(call.mock.calls.map(([req]) => req.name)).toEqual(["add-to-cart", "get-cart"]);
});
