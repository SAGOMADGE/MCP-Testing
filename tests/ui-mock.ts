import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, vi } from "vitest";

export type Result = { isError?: boolean; structuredContent?: unknown };
type Effects = {
  onSuccess?: (result: Result) => void;
  onError?: (error: Error) => void;
  onSettled?: (result?: Result, error?: Error) => void;
};
export type Request = { name: string; args: Record<string, unknown>; effects: Effects };
export const mock = {
  info: { input: undefined, output: undefined, isPending: false } as {
    input?: { productId: number }; output?: Record<string, unknown>; isPending: boolean;
  },
  result: null as null | { isError?: boolean; _meta?: { viewUUID: string } },
  requests: [] as Request[],
};
export const helpers = {
  useToolInfo: () => mock.info,
  useCallTool: (name: string) => ({
    callTool: (first: Record<string, unknown> | Effects = {}, effects: Effects = {}) => {
      const noArgs = "onSuccess" in first || "onError" in first || "onSettled" in first;
      mock.requests.push({ name, args: noArgs ? {} : first as Record<string, unknown>, effects: noArgs ? first as Effects : effects });
    },
  }),
};

export const productA = { id: 1, title: "Backpack", price: 25, category: "bags", image: "https://fakestoreapi.com/img/bag.png", description: "A roomy backpack" };
export const productB = { id: 2, title: "Small bag", price: 10, category: "bags", image: "https://fakestoreapi.com/img/small.png", description: "A small bag" };
export const detailsA = { product: productA, relatedProducts: [productB] };
export const detailsB = { product: productB, relatedProducts: [productA] };
export const cartItem = (quantity = 2) => ({ product_id: 1, quantity, products: productA });

export function complete(request: Request, result: Result | Error) {
  act(() => {
    if (result instanceof Error) {
      request.effects.onError?.(result);
      request.effects.onSettled?.(undefined, result);
    } else {
      request.effects.onSuccess?.(result);
      request.effects.onSettled?.(result);
    }
  });
}

export function setupUI() {
  let root: Root;
  let container: HTMLDivElement;
  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    mock.result = null;
    mock.requests.length = 0;
    mock.info = { isPending: false };
    vi.stubGlobal("fetch", () => { throw new Error("Network forbidden in UI unit tests"); });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  return {
    get container() { return container; },
    render: (element: ReactElement) => act(() => root.render(element)),
    button: (name: string) => {
      const button = [...container.querySelectorAll<HTMLButtonElement>("button")].find(b => !b.closest("[hidden]") && (b.getAttribute("aria-label") ?? b.textContent) === name);
      if (!button) throw new Error(`Button not found: ${name}`);
      return button;
    },
    click: (name: string) => act(() => {
      const button = [...container.querySelectorAll<HTMLButtonElement>("button")].find(b => !b.closest("[hidden]") && (b.getAttribute("aria-label") ?? b.textContent) === name);
      if (!button) throw new Error(`Button not found: ${name}`);
      button.click();
    }),
  };
}
