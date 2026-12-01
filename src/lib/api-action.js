"use client";

import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";

export async function apiAction(url, options) {
  try {
    return await apiRequest(url, options);
  } catch (error) {
    if (options?.signal?.aborted || error?.name === "AbortError") return null;
    toast.error(error.message || "Could not complete this action.", {
      ...(error.requestId ? { description: `Request reference ${error.requestId}` } : {}),
    });
    return null;
  }
}
