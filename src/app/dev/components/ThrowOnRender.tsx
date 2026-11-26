"use client";

// Preview only: throws so the route error boundary can be checked.
export function ThrowOnRender(): never {
  throw new Error("Preview failure");
}
