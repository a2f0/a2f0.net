import { useSyncExternalStore } from "react";

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)");

function subscribe(onChange: () => void) {
  const query = reducedMotion();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const isReduced = () => reducedMotion().matches;

/**
 * Whether the visitor's system asks for less motion, followed as it changes.
 * Desktops that turn their own animations off, as Cinnamon does with its
 * desktop effects, report it too.
 */
export const useReducedMotion = () =>
  useSyncExternalStore(subscribe, isReduced);
