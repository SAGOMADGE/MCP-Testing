import { useLayoutEffect, useRef, useState } from "react";
import type { ToolOutput } from "skybridge/server";
import type { AppType } from "@/server.js";
import { useCallTool } from "@/helpers.js";

type Details = ToolOutput<AppType, "get-product-details">;
type Request = {
  productId: number;
  isLoading: boolean;
  data?: Details;
  error?: string;
};

export function useProductDetails(initial?: Details, initialId?: number, initialPending = false, generation = 0) {
  const { callTool } = useCallTool("get-product-details");
  const [request, setRequest] = useState<Request | null>(null);
  const version = useRef(0);
  const alive = useRef(true);

  useLayoutEffect(() => {
    setRequest(null);
    alive.current = true;
    return () => { alive.current = false; version.current++; };
  }, [generation, initialId]);

  function load(productId: number) {
    if (!Number.isInteger(productId) || productId < 1) return;
    const current = ++version.current;
    setRequest({ productId, isLoading: true });
    const isCurrent = () => alive.current && current === version.current;
    callTool({ productId }, {
      onSuccess: (result) => {
        if (!isCurrent()) return;
        const data = result.structuredContent;
        if (result.isError || data?.product?.id !== productId || !Array.isArray(data.relatedProducts)) {
          setRequest({ productId, isLoading: false, error: "Не удалось загрузить информацию о товаре." });
          return;
        }
        setRequest({ productId, isLoading: false, data });
      },
      onError: () => {
        if (isCurrent()) setRequest({ productId, isLoading: false, error: "Не удалось связаться с сервером. Повторите запрос товара." });
      },
    });
  }

  const selectedId = request?.productId ?? initialId ?? initial?.product?.id;
  const isLoading = request ? request.isLoading : initialPending;
  const data = request ? request.data : initial;
  const validData = data?.product?.id === selectedId && Array.isArray(data?.relatedProducts) ? data : undefined;

  return {
    data: validData,
    isLoading,
    error: request?.error ?? (!isLoading && !validData ? "Информация о товаре недоступна." : undefined),
    load,
    retry: selectedId ? () => load(selectedId) : undefined,
  };
}
