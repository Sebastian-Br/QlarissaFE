"use client";

import { useEffect } from "react";

export function ContextMenuGuard() {
  useEffect(() => {
    const suppressRightClickMenu = (event: MouseEvent) => {
      if (event.button === 2) event.preventDefault();
    };
    document.addEventListener("contextmenu", suppressRightClickMenu, true);
    return () => document.removeEventListener("contextmenu", suppressRightClickMenu, true);
  }, []);

  return null;
}
