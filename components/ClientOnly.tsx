"use client";

import { ReactNode, useSyncExternalStore } from "react";

// The app's screens depend on the phone's local date and live data, so they render only in
// the browser. During the build this outputs an empty shell.
const subscribe = () => () => {};

export function ClientOnly({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return mounted ? <>{children}</> : null;
}
