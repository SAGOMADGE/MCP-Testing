// @vitest-environment jsdom
import { act, createElement } from "react";
import { expect, it, vi } from "vitest";
import Products from "../src/views/products.js";
import { cartItem, complete, detailsA, detailsB, mock, productA, productB, setupUI } from "./ui-mock.js";

vi.mock("skybridge/web", () => ({ useMcpAppContext: () => mock.result, useUser: () => ({ theme: "light" }) }));
vi.mock("@/helpers.js", async () => (await import("./ui-mock.js")).helpers);
const ui = setupUI();
function render() {
  mock.info = { output: { products: [productA, productB, { ...productA, id: 3, title: "Headphones", category: "electronics" }] }, isPending: false };
  ui.render(createElement(Products));
}
function input(selector: string, value: string) {
  const element = ui.container.querySelector<HTMLInputElement>(selector)!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("starts with only the catalog and performs no redundant tool calls", () => {
  render();
  expect(ui.container.querySelectorAll(".shop-product-card")).toHaveLength(3);
  expect(ui.container.querySelector(".shop-detail, .shop-cart")).toBeNull();
  expect(mock.requests).toHaveLength(0);
});

it("preserves filters, budget and planner selections across details and cart navigation", () => {
  render();
  input('.shop-filters input[type="text"]', "Back");
  input('.shop-filters input[type="number"]', "30");
  const category = ui.container.querySelector<HTMLSelectElement>(".shop-filters select")!;
  act(() => { category.value = "bags"; category.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(ui.container.querySelectorAll(".shop-product-card")).toHaveLength(1);
  ui.click("Спланировать покупки");
  input(".shop-budget input", "123");
  const checkboxes = ui.container.querySelectorAll<HTMLInputElement>('.shop-planner input[type="checkbox"]');
  act(() => checkboxes[1].click());
  ui.click("Подробнее");
  expect(ui.container.querySelector(".shop-product-grid")?.closest("[hidden]")).not.toBeNull();
  complete(mock.requests[0], { structuredContent: detailsA });
  ui.click(`Изучить товар: ${productB.title}`);
  complete(mock.requests[1], { structuredContent: detailsB });
  expect(ui.container.querySelector(".shop-detail img")?.getAttribute("src")).toBe(productB.image);
  ui.click("Добавить в корзину");
  expect(mock.requests[2]).toMatchObject({ name: "add-to-cart", args: { productId: 2 } });
  complete(mock.requests[2], { structuredContent: { productId: 2, saved: true, quantity: 1 } });
  complete(mock.requests[3], { structuredContent: { items: [] } });
  ui.click("Назад к каталогу");
  expect(ui.container.querySelector<HTMLInputElement>('.shop-filters input[type="text"]')?.value).toBe("Back");
  expect(ui.container.querySelector<HTMLInputElement>('.shop-filters input[type="number"]')?.value).toBe("30");
  expect(category.value).toBe("bags");
  expect(ui.container.querySelector<HTMLInputElement>(".shop-budget input")?.value).toBe("123");
  expect(checkboxes[1].checked).toBe(false);
  expect(ui.container.querySelector(".shop-planner-region")?.hasAttribute("hidden")).toBe(false);
  ui.click("Посмотреть корзину");
  complete(mock.requests[4], { structuredContent: { items: [cartItem()] } });
  expect(ui.container.querySelector(".shop-detail")).toBeNull();
  expect(ui.container.querySelector(".shop-cart-total")?.textContent).toContain("$50.00");
  expect(ui.container.querySelector(".shop-planner")?.closest("[hidden]")).not.toBeNull();
  ui.click("Назад к каталогу");
  expect(ui.container.querySelector<HTMLInputElement>(".shop-budget input")?.value).toBe("123");
  expect(mock.requests.some(r => r.name === "get-products")).toBe(false);
});

it("fetches a fresh cart on every opening without displaying the catalog at the same time", () => {
  render();
  ui.click("Посмотреть корзину");
  complete(mock.requests[0], { structuredContent: { items: [cartItem()] } });
  ui.click("Назад к каталогу");
  ui.click("Посмотреть корзину");
  expect(mock.requests.map(r => r.name)).toEqual(["get-cart", "get-cart"]);
  expect(ui.container.querySelector(".shop-cart-total")).toBeNull();
  complete(mock.requests[1], { structuredContent: { items: [] } });
  expect(ui.container.textContent).toContain("Корзина пуста");
  expect(ui.container.querySelector(".shop-product-grid")?.closest("[hidden]")).not.toBeNull();
});
