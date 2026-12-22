// @vitest-environment jsdom
import { act, createElement } from "react";
import { expect, it, vi } from "vitest";
import CartView from "../src/views/cart.js";
import { cartItem, complete, mock, productA, setupUI } from "./ui-mock.js";

vi.mock("skybridge/web", () => ({ useMcpAppContext: () => mock.result, useUser: () => ({ theme: "dark" }) }));
vi.mock("@/helpers.js", async () => (await import("./ui-mock.js")).helpers);
const ui = setupUI();
function render(quantity = 2) {
  mock.info = { output: { items: [cartItem(quantity)] }, isPending: false };
  ui.render(createElement(CartView));
}

it("renders the standalone cart from the host result without an initial duplicate call", () => {
  render();
  expect(ui.container.textContent).toContain(productA.title);
  expect(ui.container.querySelector(".shop-cart-total")?.textContent).toContain("$50.00");
  expect(ui.container.querySelector("img")?.getAttribute("src")).toBe(productA.image);
  expect(ui.container.querySelector("main")?.getAttribute("data-theme")).toBe("dark");
  expect(ui.container.querySelector(".shop-product-grid, .shop-filters, .shop-detail, .shop-planner")).toBeNull();
  expect(mock.requests).toHaveLength(0);
});

it("renders an empty cart and zero total", () => {
  mock.info = { output: { items: [] }, isPending: false };
  ui.render(createElement(CartView));
  expect(ui.container.textContent).toContain("Корзина пуста");
  expect(ui.container.querySelector(".shop-cart-total")?.textContent).toContain("$0.00");
});

it("waits for the initial host output and handles missing data", () => {
  mock.info = { isPending: true };
  ui.render(createElement(CartView));
  expect(ui.container.querySelector('[role="status"]')).not.toBeNull();
  mock.info = { isPending: false };
  ui.render(createElement(CartView));
  expect(ui.container.textContent).toContain("Не удалось загрузить корзину");
  ui.click("Повторить запрос");
  complete(mock.requests[0], { structuredContent: { items: [] } });
  expect(ui.container.textContent).toContain("Корзина пуста");
});

it("sets the final quantity, blocks immediate duplicates and refreshes the total", () => {
  render();
  act(() => { const plus = ui.button(`Увеличить количество: ${productA.title}`); plus.click(); plus.click(); });
  expect(mock.requests).toHaveLength(1);
  expect(mock.requests[0]).toMatchObject({ name: "update-cart-item", args: { productId: 1, quantity: 3 } });
  complete(mock.requests[0], { structuredContent: { productId: 1, quantity: 3, saved: true } });
  expect(mock.requests[1].name).toBe("get-cart");
  complete(mock.requests[1], { structuredContent: { items: [cartItem(3)] } });
  expect(ui.container.querySelector(".shop-cart-total")?.textContent).toContain("$75.00");
});

it("prevents quantities below one and removes an item with a verification read", () => {
  render(1);
  expect(ui.button(`Уменьшить количество: ${productA.title}`).disabled).toBe(true);
  ui.click("Удалить из корзины");
  expect(mock.requests[0]).toMatchObject({ name: "remove-from-cart", args: { productId: 1 } });
  complete(mock.requests[0], { structuredContent: { productId: 1, removed: true } });
  complete(mock.requests[1], { structuredContent: { items: [] } });
  expect(ui.container.textContent).toContain("Корзина пуста");
});

it.each(["MCP", "transport"])("handles a %s write error without claiming a saved change", kind => {
  render();
  ui.click(`Увеличить количество: ${productA.title}`);
  complete(mock.requests[0], kind === "MCP" ? { isError: true } : new Error("offline"));
  expect(ui.container.textContent).toContain(kind === "MCP" ? "Не удалось изменить количество" : "Изменение количества не подтверждено");
  expect(ui.container.textContent).not.toContain("Изменение сохранено");
  expect(mock.requests).toHaveLength(1);
  expect(ui.container.querySelector(".shop-cart-total")).toBeNull();
  expect(ui.button("Обновить корзину").disabled).toBe(false);
});

it.each(["MCP", "transport"])("distinguishes a confirmed write from a %s verification failure", kind => {
  render();
  ui.click("Удалить из корзины");
  complete(mock.requests[0], { structuredContent: { productId: 1, removed: true } });
  complete(mock.requests[1], kind === "MCP" ? { isError: true } : new Error("offline"));
  expect(ui.container.textContent).toContain("Изменение сохранено, но обновить корзину не удалось");
  expect(ui.container.querySelector(".shop-cart-item")).toBeNull();
  expect(ui.container.querySelector(".shop-cart-total")).toBeNull();
  ui.click("Обновить корзину");
  complete(mock.requests[2], { structuredContent: { items: [] } });
  expect(ui.container.textContent).toContain("Корзина пуста");
  expect(ui.container.querySelector('[role="alert"]')).toBeNull();
  expect(mock.requests.filter(r => r.name === "remove-from-cart")).toHaveLength(1);
});

it("never falls back to the original host snapshot after a refresh failure", () => {
  render();
  ui.click("Обновить корзину");
  complete(mock.requests[0], { structuredContent: { items: [cartItem(4)] } });
  expect(ui.container.textContent).toContain("$100.00");
  ui.click("Обновить корзину");
  complete(mock.requests[1], { isError: true });
  expect(ui.container.querySelector(".shop-cart-total")).toBeNull();
  expect(ui.container.querySelector(".shop-cart-item")).toBeNull();
});

it("provides a fallback for a broken cart image", () => {
  render();
  act(() => ui.container.querySelector("img")!.dispatchEvent(new Event("error")));
  expect(ui.container.textContent).toContain("Нет фото");
});
