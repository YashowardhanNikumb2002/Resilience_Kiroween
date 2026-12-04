"use client";
import { useEffect } from "react";
/**
 * Removes `regenerate=1` from the address once the screen has loaded, without a new request, so
 * reloading the page or going back does not make another model call.
 */
export function ClearRegenerateParam() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("regenerate")) return;
    url.searchParams.delete("regenerate");
    window.history.replaceState(window.history.state, "", url);
  }, []);
  return null;
}
