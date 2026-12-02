import {
  createOpfsDesktopStateStorage,
  DesktopIcons,
  DesktopWallpaper,
  RoutedPane,
  useRoutedLayoutTier,
  useWindowingApp,
  useWindowStateData,
  type WindowingAppConfig,
  WindowingAppLauncher,
  WindowingAppProvider,
} from "@tearleads/windowing";
import { useRouter } from "next/router";
import { type PropsWithChildren, useEffect } from "react";
import { MINI_APP_DESKTOP_ICONS } from "../mini-apps/catalog";
import { MiniAppBoundary } from "../mini-apps/MiniAppBoundary";
import { MiniAppWindow } from "../mini-apps/MiniAppWindow";
import { MINI_APP_LAUNCHERS } from "../mini-apps/registry";
import { isMiniAppId, type MiniAppId } from "../mini-apps/types";
import { placeMiniAppWindow } from "../mini-apps/windowPlacement";
import { DesktopSurfaceWithMenu } from "./DesktopMenu";
import { trackInputModality } from "./inputModality";
import StartIcon from "./StartIcon";
import { WebsiteScreensaverProvider } from "./screensaver/WebsiteScreensaverProvider";
import Taskbar from "./Taskbar";
import {
  DEFAULT_WEBSITE_THEME,
  THEME_STORAGE_KEY,
  WEBSITE_THEMES,
  type WebsiteThemeId,
} from "./themes";
import {
  SYSTEM_TRAY_STORAGE_KEY,
  WEBSITE_SYSTEM_TRAY,
  WebsiteSystemTray,
  type WebsiteTrayAppId,
} from "./WebsiteSystemTray";
import {
  DEFAULT_WEBSITE_WALLPAPER,
  WALLPAPER_STORAGE_KEY,
  WEBSITE_WALLPAPERS,
  type WebsiteWallpaperId,
} from "./wallpapers";

// The desktop: its mini-apps, where each window opens, the layout, and the
// visitor's display choices. The layout is the one for the screen the page
// loaded on, or the visitor's choice where windows suit that screen. Resizing
// does not change it, since a switch remounts every app (stopping audio, for
// one); the switch does. The routed tiers differ only in their home app, so
// the start menu's preferences list the phone's.
const WEBSITE_APP: WindowingAppConfig<
  MiniAppId,
  WebsiteThemeId,
  WebsiteTrayAppId,
  WebsiteWallpaperId
> = {
  launcher: MINI_APP_LAUNCHERS.mobile,
  navigation: {
    followScreen: false,
    preferredMode: "windowed",
    storageKey: "website.navigationMode",
  },
  startMenu: { storageKey: "website.startMenu" },
  theme: {
    defaultTheme: DEFAULT_WEBSITE_THEME,
    storageKey: THEME_STORAGE_KEY,
    themes: WEBSITE_THEMES,
  },
  tray: {
    definition: WEBSITE_SYSTEM_TRAY,
    storageKey: SYSTEM_TRAY_STORAGE_KEY,
  },
  wallpaper: {
    defaultWallpaper: DEFAULT_WEBSITE_WALLPAPER,
    storageKey: WALLPAPER_STORAGE_KEY,
    wallpapers: WEBSITE_WALLPAPERS,
  },
  windows: { placeWindow: placeMiniAppWindow },
};

const LAUNCHER_PLACEMENT_STORAGE_KEY = "website.launcherPlacement";

// Where the desktop keeps its icon layout: a file in this origin's private
// file system. Reads and writes only run in the browser, after mount.
const DESKTOP_STATE_STORAGE = createOpfsDesktopStateStorage({
  directory: ["website"],
  fileName: "desktop-state.json",
});

function DesktopSurface() {
  const { windows } = useWindowStateData();
  return (
    <DesktopSurfaceWithMenu>
      <DesktopWallpaper />
      <DesktopIcons
        appIds={MINI_APP_DESKTOP_ICONS}
        storage={DESKTOP_STATE_STORAGE}
      />
      {windows.map((entry) => (
        <MiniAppWindow key={entry.id} windowId={entry.id} />
      ))}
    </DesktopSurfaceWithMenu>
  );
}

// The routed shell names apps by their string ids; anything that is not one
// of these mini-apps renders bare.
function RoutedMiniAppBoundary({
  appId,
  children,
}: PropsWithChildren<{ appId: string }>) {
  if (!isMiniAppId(appId)) return children;
  return <MiniAppBoundary appId={appId}>{children}</MiniAppBoundary>;
}

const ROUTED_MENU_ICON = <StartIcon className="desktop-start-icon" />;
// The taskbar's corner, as on the desktop.
const ROUTED_TRAY = <WebsiteSystemTray />;

/**
 * Windows on a desktop wide enough for them, with a mouse: the windowing
 * package's routed shell, one app at a time, on phones, tablets, and narrow
 * windows. The visitor's choice from the switch in the taskbar's corner wins
 * wherever windows suit the screen. The routed shell's root route shows the
 * resume on a tablet and the artwork on a phone.
 */
function DesktopLayout() {
  const { mode } = useWindowingApp();
  const tier = useRoutedLayoutTier();

  return (
    <WindowingAppLauncher
      definition={MINI_APP_LAUNCHERS[tier]}
      // Switching back to the desktop restores the windows the visitor left open.
      routeWindowEnabled={false}
    >
      <main className={`desktop desktop--${mode}`}>
        <h1 className="visually-hidden">a2f0</h1>
        {mode === "routed" ? (
          <RoutedPane
            AppBoundary={RoutedMiniAppBoundary}
            launcherPlacementStorageKey={LAUNCHER_PLACEMENT_STORAGE_KEY}
            menuIcon={ROUTED_MENU_ICON}
            taskbarTray={ROUTED_TRAY}
          />
        ) : (
          <>
            <DesktopSurface />
            <Taskbar />
          </>
        )}
      </main>
    </WindowingAppLauncher>
  );
}

export default function Desktop() {
  useEffect(() => trackInputModality(document), []);

  // The routed shell keeps its own browser history. Next.js would otherwise
  // treat its entries as its own and route back to this page's URL.
  const router = useRouter();
  useEffect(() => router.beforePopState(() => false), [router]);

  return (
    <WindowingAppProvider config={WEBSITE_APP}>
      <WebsiteScreensaverProvider>
        <DesktopLayout />
      </WebsiteScreensaverProvider>
    </WindowingAppProvider>
  );
}
