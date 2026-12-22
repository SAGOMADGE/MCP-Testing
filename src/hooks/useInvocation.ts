import { useState } from "react";
import { useMcpAppContext } from "skybridge/web";
import { useToolInfo } from "@/helpers.js";

export function useInvocation<T extends "get-cart" | "get-products" | "get-product-details">() {
  const info = useToolInfo<T>();
  const result = useMcpAppContext("toolResult");
  // Skybridge 2.1.0 attaches a UUID to successful View results. Errors
  // can carry only isError and content; distinguish successive raw results.
  const identity = result?._meta?.viewUUID ?? result;
  const [previous, setPrevious] = useState(identity);
  const [generation, setGeneration] = useState(0);
  if (previous !== identity) {
    setPrevious(identity);
    setGeneration(generation + 1);
  }
  return {
    input: info.input,
    output: result?.isError ? undefined : info.output,
    isPending: !result?.isError && info.isPending,
    generation,
  };
}
