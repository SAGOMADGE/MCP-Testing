import { useLayoutEffect, useRef, useState } from "react";
import type { ToolOutput } from "skybridge/server";
import type { AppType } from "@/server.js";
import { useCallTool } from "@/helpers.js";

type Cart = ToolOutput<AppType, "get-cart">;
type ReadState = { status: "loading" | "success" | "error"; items?: Cart["items"]; error?: string };
type Operation = "add" | "update" | "remove";
type WriteResult = { isError?: boolean; structuredContent?: { productId?: number; saved?: boolean; removed?: boolean } };
const failures: Record<Operation, string> = {
  add: "Не удалось добавить товар.",
  update: "Не удалось изменить количество.",
  remove: "Не удалось удалить товар.",
};
const unconfirmed: Record<Operation, string> = {
  add: "Добавление не подтверждено.",
  update: "Изменение количества не подтверждено.",
  remove: "Удаление не подтверждено.",
};

/** Local to one mounted view. No shared cache or cross-iframe synchronization. */
export function useCart(initial?: Cart, initialPending = false, generation = 0) {
  const { callTool: getCart } = useCallTool("get-cart");
  const { callTool: addToCart } = useCallTool("add-to-cart");
  const { callTool: updateCartItem } = useCallTool("update-cart-item");
  const { callTool: removeFromCart } = useCallTool("remove-from-cart");
  const [read, setRead] = useState<ReadState | null>(null);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const locks = useRef(new Set<number>());
  const [pendingProductIds, setPendingProductIds] = useState<ReadonlySet<number>>(() => new Set());
  const readVersion = useRef(0);
  const snapshotUnavailable = useRef(false);
  const alive = useRef(true);

  const context = useRef(generation);
  const verificationNeeded = useRef(new Set<number>());
  const [notice, setNotice] = useState("");

  useLayoutEffect(() => {
    alive.current = true;
    return () => { alive.current = false; readVersion.current++; };
  }, []);

  useLayoutEffect(() => {
    if (context.current === generation) return;
    context.current = generation;
    readVersion.current++;
    snapshotUnavailable.current = false;
    // A new catalog/details result says nothing about an uncertain cart write.
    if (Array.isArray(initial?.items)) verificationNeeded.current.clear();
    setErrors({});
    setNotice("");
    setRead(null);
    // Pending writes retain their locks and verify against the current invocation.
  }, [generation]);

  function readLatest(afterWrite = false, onSettled?: () => void, verifiedId?: number) {
    const current = ++readVersion.current;
    const readContext = context.current;
    snapshotUnavailable.current = true;
    setRead({ status: "loading" });
    const isCurrent = () => alive.current && current === readVersion.current;
    const error = afterWrite
      ? "Изменение сохранено, но обновить корзину не удалось. Обновите корзину; не повторяйте запись только из-за этой ошибки."
      : "Не удалось загрузить корзину. Повторите запрос.";
    function readFailed() {
      if (!isCurrent()) return;
      if (verifiedId === undefined) {
        setRead({ status: "error", error });
        return;
      }
      verificationNeeded.current.add(verifiedId);
      setErrors(previous => ({ ...previous, [verifiedId]: `Товар ${verifiedId}: ${error}` }));
      setRead({ status: "error" });
    }
    getCart({
      onSuccess: (result) => {
        if (!isCurrent()) return;
        if (result.isError || !Array.isArray(result.structuredContent?.items)) {
          readFailed();
        } else {
          snapshotUnavailable.current = false;
          setRead({ status: "success", items: result.structuredContent.items });
          if (!afterWrite) {
            const items = result.structuredContent.items;
            const lines = [...verificationNeeded.current].map(id => {
              const quantity = items.find(item => item.product_id === id)?.quantity ?? 0;
              return `Товар ${id}: сейчас в корзине ${quantity} шт.`;
            });
            setNotice(lines.join(" "));
            verificationNeeded.current.clear();
            setErrors({});
          }
        }
      },
      onError: readFailed,
      onSettled: () => {
        if (onSettled && alive.current && readContext !== context.current) {
          // This read belongs to a previous invocation. Keep its write locked
          // until a read started after the new host snapshot has settled.
          readLatest(afterWrite, onSettled, verifiedId);
        } else {
          onSettled?.();
        }
      },
    });
  }

  function mutate(productId: number, operation: Operation, quantity = 1) {
    if (!Number.isInteger(productId) || productId < 1 || locks.current.has(productId)) return;
    if (operation !== "remove" && (!Number.isInteger(quantity) || quantity < 1)) return;
    // Updates depend on displayed quantities. Do not write from a stale/loading snapshot.
    if (operation !== "add" && (snapshotUnavailable.current || locks.current.size > 0 || initialPending)) return;
    if (operation === "add" && verificationNeeded.current.has(productId)) return;
    const writeContext = context.current;
    setNotice("");
    locks.current.add(productId);
    setPendingProductIds(new Set(locks.current));
    readVersion.current++; // Any read begun before this write is no longer authoritative.
    snapshotUnavailable.current = true;
    setRead({ status: "loading" });
    setErrors((previous) => {
      const next = { ...previous };
      delete next[productId];
      return next;
    });
    const release = () => {
      locks.current.delete(productId);
      if (alive.current) setPendingProductIds(new Set(locks.current));
    };
    const fail = (transport: boolean) => {
      if (alive.current) {
        if (operation === "add" && transport) verificationNeeded.current.add(productId);
        if (context.current !== writeContext) {
          readLatest(false, release);
          return;
        }
        readVersion.current++;
        snapshotUnavailable.current = true;
        setRead({ status: "error" });
        setErrors((previous) => ({
          ...previous,
          [productId]: `Товар ${productId}: ${transport ? unconfirmed[operation] : failures[operation]} Обновите корзину перед повтором.`,
        }));
      }
      release();
    };
    const effects = {
      onSuccess: (result: WriteResult) => {
        if (!alive.current) { release(); return; }
        const output = result.structuredContent;
        if (result.isError) {
          fail(false);
          return;
        }
        if (output?.productId !== productId || (operation === "remove" ? output.removed : output.saved) !== true) {
          fail(true);
          return;
        }
        // Keep the product locked until verification settles, including a read error.
        readLatest(true, release, operation === "add" ? productId : undefined);
      },
      onError: () => fail(true),
    };
    if (operation === "add") addToCart({ productId, quantity }, effects);
    else if (operation === "update") updateCartItem({ productId, quantity }, effects);
    else removeFromCart({ productId }, effects);
  }

  return {
    // Once a local request starts, never fall back to the original host snapshot.
    items: read ? read.items : initial?.items,
    isLoading: (read ? read.status === "loading" : initialPending) || pendingProductIds.size > 0,
    pendingProductIds,
    needsVerification: verificationNeeded.current as ReadonlySet<number>,
    notice,
    error: [...Object.values(errors), read?.error].filter(Boolean).join(" ") || undefined,
    refresh: () => { if (locks.current.size === 0) readLatest(); },
    add: (productId: number) => mutate(productId, "add"),
    update: (productId: number, quantity: number) => mutate(productId, "update", quantity),
    remove: (productId: number) => mutate(productId, "remove"),
  };
}
