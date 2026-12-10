# Mini-Apps

Each window on the website's desktop is a mini-app: a component that runs
inside a window from `@tearleads/windowing` and reaches its window's chrome
(File and View menus, toolbar, status bar) through the package's `useWindow*`
hooks. The layout follows Tearleads'
[`packages/app/src/mini-apps`](https://github.com/a2f0/tearleads/tree/main/packages/app/src/mini-apps).

- `types.ts` lists the mini-app ids. The window layer stores a window's `appId`
  as an opaque string; `isMiniAppId` narrows it back.
- `catalog.ts` holds each app's title, icon label, icon, menu order, and window
  options (where the window first opens, its size as a fraction of the desktop, and
  whether it opens fitted to its content), and the apps the desktop shows as
  icons, the skyline and the resume, without importing any app, so code that
  only labels apps stays light.
- `registry.ts` pairs those titles, icon labels, and icons with components in
  `MINI_APP_LAUNCHERS`, the windowing package's launcher definitions, which
  the routed shell runs and the windows open from. There is one per routed
  shell tier, differing only in the app at the root route: the resume on a
  tablet and the artwork on a phone. Their `defaultWindowAppIds` open, in
  order, when the windowed desktop starts empty, so the resume opens in front
  of the skyline. The other apps open from the start menu or the routed
  shell's launcher, which both list Display Properties last; the desktop's
  context menu opens it too. `MiniAppDefinition.iconLabel` names an app in
  desktop icons and the routed launcher independently of its window title;
  the start menu uses the same catalog label. The artwork uses `Demo` for both
  its launcher label and window title.
- `MiniAppContent.tsx` renders each app with the framework's `MiniAppProps`.
  Its `onLoad` callback tells the window that the app's content has loaded. A
  window that opens with `fitToContent` then fits the size the app reports with
  `useWindowContentSize`, once. Later calls do nothing.
- `MiniAppWindow.tsx` renders a mini-app's window. It fills the window's
  `ContentBoundary` slot with `MiniAppBoundary`, so an app that throws fails
  inside its own window, and turns off the history Back button: these apps have
  no routes.
- `MiniAppTracking.tsx` marks the desktop window with its CT app identifier.
  Its full-size surface preserves the windowing package's parent measurements
  and lets pointer events through to sibling windows. Each app also marks its
  existing content root with `data-ct-app`, which provides routed attribution
  without adding a parent that would change layout or measurement.
- `windowPlacement.ts` places each new window by its app's window options. The
  launcher opens every window through it, or brings an app's open window to
  the front: each app has at most one window.

## Adding a mini-app

1. Add its id to `MINI_APP_IDS` in `types.ts`.
2. Give it a title, an icon, window options, and a place in the menu order in
   `catalog.ts`. To give it a desktop icon, add it to `MINI_APP_DESKTOP_ICONS`
   there; to open it on load, add it to `defaultWindowAppIds` in `registry.ts`.
   Icon labels default to titles in `MINI_APP_ICON_LABELS`; override one there
   when its launcher name should differ from its window title.
3. Create its directory with `<Name>App.tsx`, a component that takes
   `MiniAppProps`, and register it in `registry.ts` through
   `withMiniAppProps`. An app that opens fitted reports its size and calls
   `onLoad` once its content shows.
4. Import its stylesheet, if it has one, from `pages/_app.tsx`: Next.js takes
   global stylesheets only from there.
5. Add `data-ct-app="<app id>"` to the app's existing root element, using its
   registered id. This attributes content and open-shadow-root clicks in both
   layouts. Shared menus, taskbars, and routed chrome keep the website fallback.

## Layout

Each app directory keeps its entry points at the root: `<Name>App.tsx`, its
stylesheet, and the hooks that register its window chrome
(`use<Name>Menus.ts`, `use<Name>Toolbar.tsx`). `shared/` holds helpers used by
several apps.

- `resume/` renders the shared resume as SVG and puts its downloads, printing
  (the PDF, in the light theme), theme, and scale in the File and View menus.
  In the routed shell, which has no menu bar, its theme, downloads, and
  printing sit in the toolbar instead.
  Its page follows the desktop's light/dark scheme by default. The resume's
  own theme controls override the page within that desktop scheme; the choice
  and scale survive layout switches. Paper gives it a pale surround, while
  Graphite keeps the resume site's dark desk. Its light page uses Paper's
  grey ink instead of the shared light theme's black; printing keeps black.
  Its window opens fitted to the page once the SVG has rendered.
- `ascii-art/` runs the graffiti artwork from `packages/demo` inside a
  shadow root. Its controls (the play button, disabled in the static ASCII,
  and a button for each of the three modes, the chosen one pressed) sit in the
  window's toolbar and its View menu.
  Both mirror the site's own toolbar, which stays in the shadow root unseen and
  keeps the site's behavior. Paper inverts the monochrome stage, including its
  lens and animations, into a drawing in grey ink on white; its window
  controls use the desktop palette.
- `skyline/` mounts the 3D Chicago skyline from `@a2f0/skyline`, which
  renders the viewer in the page inside a shadow root, from assets the
  `copy-skyline` script copies into `public/skyline/`. Presses inside it reach
  the window, which comes to the front as for any of its content, and open
  menus close; its keys act only while focus is inside it. Its window opens at
  three quarters of the desktop's width and height, to give the 3D scene room,
  with the scene's control bar open. Paper starts the native sunny-day colour
  mode, with Paper's grey ink in the control bar; Graphite starts in greyscale. The viewer's own colour toggle still works.
  Changing the desktop scheme remounts the viewer with that starting mode and
  resets its camera: the package exposes colour as a mount option, not a live
  setter. The old viewer is destroyed first, releasing its WebGL context, as
  when its window closes or minimizes.
  `mountSkyline` mounts only the viewer; the package's standalone page tracker
  is not started. The host website owns the single CT tracker, including the
  viewer's descriptive `data-ct` labels.
- `dnbm/` mounts the dnbm drum and bass sequencer from `@a2f0/dnbm`, which
  renders it in the page inside a shadow root, from assets the `copy-dnbm`
  script copies into `public/dnbm/`. It mounts with `actions: false`, so the
  window's chrome takes the place of the sequencer's own buttons: the File menu
  has New, Open…, Save, Save As…, and Export WAV…; the toolbar has Play (Stop
  while playing), Undo, and Redo; and the View menu plays or stops too. In the
  routed shell, which has no menu bar, the file commands lead the toolbar. Each
  runs the instance's command and is disabled while the sequencer can't take
  it: until it is ready, and while it asks something in a dialog. The window
  runs a command inside the press itself, so the file pickers that Open…, Save
  As…, and a first Save show keep the press's user activation. The window's
  title names the song, marked with ● while it has unsaved changes, as in
  "● Undertow — dnbm"; minimized or closed, the window and its taskbar button
  show "dnbm" again. The sequencer keeps a slim top bar with the song's own
  fields: its title, play mode, tempo, swing, position, scope, and examples.
  Presses inside it, steps and knobs included, reach the window, which comes to
  the front as for any of its content, and open menus close; its keyboard
  shortcuts act only while focus is inside it. Its window opens fitted to the
  sequencer's 1200 by 800 desktop layout, within the desktop, behind the other
  apps, once the instance reports it ready; a smaller window scrolls. Audio
  starts on the first press inside the app or on Play, and the song autosaves
  to this origin's local storage.
- `dnbm-player/` mounts the dnbm player from the same package and copied
  assets the same way; it plays dnbm's example songs as a playlist through the
  same synthesizer. Its controls sit in the window's chrome too: the toolbar
  has Previous, Play (Pause while playing), Next, and Shuffle and Repeat, shown
  pressed while on; the View menu has Stop, and Shuffle and Repeat, checked
  while on. The routed shell, which has no menu bar, puts Stop in the toolbar
  after play. The player keeps its display, seek, and volume, and the window's
  title names the current song. Its window opens fitted to the player and its
  whole playlist, between the skyline and the artwork, once the player is
  ready with its songs. It stores nothing.
- `display-properties/` shows the windowing package's `DisplayProperties`, the
  desktop's wallpaper and theme choices, with a Reset Defaults button under
  them. It returns to Honeycomb and Graphite and removes the saved choices, even
  ones that match the defaults, so the visitor follows the defaults as a new
  visitor does. Its window opens fitted to the choices and the button.

`shared/useDnbmState.ts` follows a dnbm instance's state for both windows'
chrome, and `shared/useWindowTitle.ts` names what an app shows in its window's
title. `shared/useDnbmTheme.ts` gives both music apps a pale neutral palette in
Paper, with its grey text, including their dialogs, inputs, waveform, and
spectrum. It adopts a
stylesheet inside each app's shadow root without remounting, so changing themes
preserves the song, undo history, playback, and position.
