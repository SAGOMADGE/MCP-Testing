// @vitest-environment jsdom
import { act, createElement } from "react";
import { expect, it, vi } from "vitest";
import ProductDetailsView from "../src/views/product-details.js";
import { useProductDetails } from "../src/hooks/useProductDetails.js";
import { complete, detailsA, detailsB, mock, productA, productB, setupUI } from "./ui-mock.js";

vi.mock("skybridge/web", () => ({ useMcpAppContext: () => mock.result, useUser: () => ({ theme: "light" }) }));
vi.mock("@/helpers.js", async () => (await import("./ui-mock.js")).helpers);
const ui = setupUI();
function render() {
  mock.info = { input: { productId: 1 }, output: detailsA, isPending: false };
  ui.render(createElement(ProductDetailsView));
}

it("renders standalone backend product fields without a catalog or duplicate request", () => {
  render();
  expect(ui.container.querySelector("img")?.getAttribute("src")).toBe(productA.image);
  expect(ui.container.textContent).toContain(productA.title);
  expect(ui.container.textContent).toContain("$25.00");
  expect(ui.container.textContent).toContain(productA.description);
  expect(ui.container.textContent).toContain(productA.category);
  expect(ui.container.querySelector(".shop-product-grid, .shop-filters, .shop-planner, .shop-cart")).toBeNull();
  expect(mock.requests).toEqual([]);
});

it.each(["empty", "failed"])("shows a fallback for an %s image", kind => {
  mock.info = { input: { productId: 1 }, output: { ...detailsA, product: { ...productA, image: kind === "empty" ? "" : productA.image } }, isPending: false };
  ui.render(createElement(ProductDetailsView));
  if (kind === "failed") act(() => ui.container.querySelector("img")!.dispatchEvent(new Event("error")));
  expect(ui.container.querySelector("img")).toBeNull();
  expect(ui.container.textContent).toContain("Нет фото");
});

it("switches all product fields and adds the related product ID, verifying the cart", () => {
  render();
  act(() => ui.container.querySelector("img")!.dispatchEvent(new Event("error")));
  ui.click(`Изучить товар: ${productB.title}`);
  expect(mock.requests[0]).toMatchObject({ name: "get-product-details", args: { productId: 2 } });
  expect(ui.container.querySelector('[role="status"]')).not.toBeNull();
  expect(ui.container.querySelector(".shop-detail")).toBeNull();
  complete(mock.requests[0], { structuredContent: detailsB });
  expect(ui.container.querySelector(".shop-detail")?.getAttribute("data-product-id")).toBe("2");
  expect(ui.container.querySelector("img")?.getAttribute("src")).toBe(productB.image);
  expect(ui.container.querySelector(".shop-product-price")?.textContent).toBe("Цена: $10.00");
  expect(ui.container.querySelector(".shop-detail-description")?.textContent).toBe(productB.description);
  act(() => { ui.button("Добавить в корзину").click(); ui.container.querySelector<HTMLButtonElement>(".shop-button--primary")!.click(); });
  expect(mock.requests.filter(r => r.name === "add-to-cart")).toHaveLength(1);
  expect(mock.requests[1]).toMatchObject({ name: "add-to-cart", args: { productId: 2, quantity: 1 } });
  complete(mock.requests[1], { structuredContent: { productId: 2, quantity: 1, saved: true } });
  expect(mock.requests[2].name).toBe("get-cart");
  complete(mock.requests[2], { structuredContent: { items: [] } });
  expect(ui.button("Добавить в корзину").disabled).toBe(false);
  expect(mock.requests.some(r => r.name === "get-products")).toBe(false);
});

it.each(["MCP", "transport", "wrong product"])("handles %s detail errors without reverting to the original product", kind => {
  render();
  ui.click(`Изучить товар: ${productB.title}`);
  complete(mock.requests[0], kind === "transport" ? new Error("offline") : kind === "MCP" ? { isError: true } : { structuredContent: detailsA });
  expect(ui.container.querySelector('[role="alert"]')).not.toBeNull();
  expect(ui.container.querySelector("img")).toBeNull();
  ui.click("Повторить запрос товара");
  expect(mock.requests[1].args).toEqual({ productId: 2 });
  complete(mock.requests[1], { structuredContent: detailsB });
  expect(ui.container.querySelector(".shop-detail")?.getAttribute("data-product-id")).toBe("2");
});

it("accepts an initial host result after loading without fetching it again", () => {
  mock.info = { input: { productId: 1 }, isPending: true };
  ui.render(createElement(ProductDetailsView));
  expect(ui.container.querySelector('[role="status"]')).not.toBeNull();
  render();
  expect(ui.container.querySelector("img")?.getAttribute("src")).toBe(productA.image);
  expect(mock.requests).toHaveLength(0);
});

it("shows missing initial data and can retry using the host input", () => {
  mock.info = { input: { productId: 1 }, isPending: false };
  ui.render(createElement(ProductDetailsView));
  expect(ui.container.querySelector('[role="alert"]')).not.toBeNull();
  ui.click("Повторить запрос товара");
  complete(mock.requests[0], { structuredContent: { product: productA, relatedProducts: [] } });
  expect(ui.container.textContent).toContain("Похожих товаров нет.");
});

it.each(["success", "error"])("ignores late %s responses after a newer product request", outcome => {
  let details: ReturnType<typeof useProductDetails>;
  function Probe() {
    details = useProductDetails(detailsA);
    return createElement("p", {}, details.data?.product.title ?? details.error ?? "loading");
  }
  ui.render(createElement(Probe));
  act(() => { details.load(1); details.load(2); });
  complete(mock.requests[1], { structuredContent: detailsB });
  complete(mock.requests[0], outcome === "success" ? { structuredContent: detailsA } : new Error("late"));
  expect(ui.container.textContent).toBe(productB.title);
});
