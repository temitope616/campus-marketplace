"use client";

import { useEffect, useRef } from "react";
import { ditherBurst } from "./dither-burst";

/** Fires one dither burst when it mounts (e.g. after a listing is submitted). Renders nothing. */
export function Celebrate() {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const id = window.setTimeout(() => ditherBurst({ x: window.innerWidth / 2, y: window.innerHeight / 3 }), 250);
    return () => window.clearTimeout(id);
  }, []);
  return null;
}
