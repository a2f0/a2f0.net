import type { DnbmControls, DnbmInstance, DnbmOptions } from "@a2f0/dnbm";
import { useCallback, useEffect, useRef, useState } from "react";

import { useDnbmState } from "./useDnbmState";
import { useDnbmTheme } from "./useDnbmTheme";

// Assets for both dnbm apps, copied into public/ by the copy-dnbm script.
const DNBM_ASSETS_URL = "/dnbm/";

/**
 * Mounts a `@a2f0/dnbm` app into its host container with its own actions hidden,
 * tracks its external state, keeps its shadow-root theme in sync, and reports
 * `onLoad` once ready (guarding against Strict Mode double-mount teardown).
 * `mount` must be a stable reference (such as a module-level function) because
 * changing it destroys and remounts the instance.
 */
export function useDnbmInstance<Command extends string, State>(
  mount: (
    container: HTMLElement,
    options: DnbmOptions,
  ) => DnbmInstance & DnbmControls<Command, State>,
  onLoad: () => void,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [instance, setInstance] = useState<
    (DnbmInstance & DnbmControls<Command, State>) | null
  >(null);
  const state = useDnbmState(instance);
  useDnbmTheme(instance);
  const run = useCallback(
    (command: Command) => {
      instance?.run(command);
    },
    [instance],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const mountedInstance = mount(host, {
      assetsUrl: DNBM_ASSETS_URL,
      actions: false,
    });
    setInstance(mountedInstance);
    // The window fits to the app once it shows, or once it says why it couldn't
    // start. An instance destroyed by then, as React Strict Mode's first mount
    // is, leaves the window to the one that replaced it.
    let mounted = true;
    const loaded = () => {
      if (mounted) onLoad();
    };
    mountedInstance.ready.then(loaded, loaded);
    return () => {
      mounted = false;
      mountedInstance.destroy();
      setInstance(null);
    };
  }, [mount, onLoad]);

  return { hostRef, state, run };
}
