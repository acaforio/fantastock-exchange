"use client";

import { useEffect } from "react";

/** Un indirizzo come /guida#factor-value apre da solo il riquadro richiudibile con quell'id e ci porta la pagina */
export function OpenOnHash() {
  useEffect(() => {
    const open = () => {
      const el = document.getElementById(window.location.hash.slice(1));
      if (!(el instanceof HTMLDetailsElement)) return;
      el.open = true;
      el.scrollIntoView();
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
