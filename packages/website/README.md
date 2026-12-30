# Website

The a2f0.net website, begun as an experiment in
[a2f0/a2f0.net#1144](https://github.com/a2f0/a2f0.net/issues/1144):
the resume, the graffiti artwork from the demo, the 3D Chicago skyline, and the
dnbm drum and bass sequencer and player in draggable, resizable windows from
[`@tearleads/windowing`](https://github.com/a2f0/tearleads/tree/main/packages/windowing),
deployed to `a2f0.net`.

Each window is a mini-app, defined in [`mini-apps/`](mini-apps/README.md)
in the same shape as Tearleads' mini-apps. The artwork window reads
`packages/demo/public/index.html` for its markup and styles and runs the
demo's own `mountSite` inside a shadow root, so the demo's stylesheet and the
window stylesheets cannot restyle each other. Its controls, a play button and
one for each of the demo's three modes (static ASCII, SVG, and matrix rain),
sit in the window's toolbar and View menu. The skyline window renders the viewer from
[`@a2f0/skyline`](https://www.npmjs.com/package/@a2f0/skyline), and the dnbm
windows the sequencer and the player from
[`@a2f0/dnbm`](https://www.npmjs.com/package/@a2f0/dnbm), in the page itself,
each inside a shadow root that keeps its styles and the desktop's apart, so a
press inside any of them reaches its window like any other and closes open
menus. The dnbm windows drive their apps through the package's commands and
state: the sequencer's file commands sit in its window's File menu, and its
play, undo, and redo in the toolbar; the player's controls sit in its toolbar
and View menu. Each window's title names the song.

The skyline and the resume have icons in a column down the desktop's left
edge, from the windowing package's `DesktopIcons`, and both open on load, the
resume in front; the windows open right of the icons. The other apps open from
the start menu. A double-click or Enter on an icon opens its app, or brings its
window to the front, and a right-click offers Open. Dragging moves an icon, and
the layout persists in a
`website/desktop-state.json` file in the origin private file system (OPFS),
through the package's `createOpfsDesktopStateStorage`. Where a browser lacks
OPFS, icons still move but return to their column on the next load.

The taskbar along the bottom starts with the windowing package's `StartMenu`,
whose button shows the demo's graffiti restacked into a square, "a2" over
"f0", and whose menu initially lists each mini-app except dnbm and the dnbm
player, with its icon, then Display Properties and Start Screensaver, followed
by a button per open window, as in Tearleads' pane footer: a button restores
its window, the front window's button is pressed, and a minimized window's
shows its title muted. Closing a window removes its button. In Display
Properties, the Start menu switches,
stacked in one column as in Tearleads, hide or show individual apps on both
layouts; dnbm and the dnbm player start off. The browser remembers the choices
across visits. Display Properties stays accessible, and Reset Defaults restores
the default menu.

The taskbar's lower-right corner holds the windowing package's system tray,
as in Tearleads' pane footer: the layout switch, then the theme switch, each a
tray app defined in
[`components/WebsiteSystemTray.tsx`](components/WebsiteSystemTray.tsx).
Right-clicking either (or holding a finger on it) offers Disable, which hides
it, and Display Properties, whose System Tray switches turn it back on; the
choice persists. Each click of the theme switch moves to the next of the
desktop's own themes: Graphite, the dark default, and Paper, a light one. The
themes are listed in [`components/themes.ts`](components/themes.ts) and styled in
[`styles/themes.css`](styles/themes.css), each a block of the windowing
package's design tokens plus the desktop's background. The choice persists. The
themes recolor the desktop, its chrome, and every mini-app, and the browser's
own chrome follows through the page's `theme-color`, each theme's desk color.
Paper writes in a grey ink, `#555555` (about 7:1 on its sheets), with emphasis
in `#444444`, rather than black, which is harsher on white than Graphite's
light grey is on black. It gives the artwork an ink-on-white treatment, the music apps pale
surfaces with dark controls, and Skyline its sunny-day colour mode. The resume follows the desktop
by default and keeps its own theme controls for previewing its page.

The desktop starts with Honeycomb. Display Properties, opened from the
desktop's context menu, the start menu, or the routed shell's launcher, also
offers the designed Flux (a flowing ribbon pattern), Aperture, and Isochrome,
plus the original Bricks, Harlequin, Chevron, and None choices. Every
wallpaper is greyscale, dark in Graphite and light in Paper. Previews show the
full height of each tile, while the desktop keeps the artwork's natural scale.
Changing a wallpaper preserves it across visits; an existing saved choice is
kept rather than replaced with the new default. Reset Defaults, under the
choices, returns to Honeycomb, Graphite, and Lasers, turns every tray app back
on, and forgets saved display choices, so a later change to the defaults
reaches the visitor too. The routed
shell has no wallpaper, so a wallpaper chosen there shows on the desktop.

Start Screensaver, in the bare desktop's right-click menu and the
keyboard-accessible start menu, covers the desktop with the animation selected
in Display Properties: Lasers (the default), Galaxy, or Matrix Rain. The
selection persists across visits. Escape exits immediately; mouse movement,
clicks, touch, or other keys dismiss it after a two-second launch grace period.
Windows stay mounted underneath.
A choice made in routed Display Properties applies when the desktop is active.

Where a screensaver cannot animate, neither menu offers Start Screensaver and
Display Properties leaves out the choice. A saved choice is kept. There are two
such cases:

- The visitor's system asks for reduced motion, as some desktops do when their
  own animations are off (Cinnamon's desktop effects, for one). The controls
  follow the setting while the page is open.
- The browser draws without a graphics card, because its graphics acceleration
  is off or the computer has none.
  [`hasGraphicsAcceleration`](components/screensaver/graphicsAcceleration.ts)
  checks once as the page loads, so turning acceleration back on takes a reload.

Lasers comes from `@tearleads/windowing`; the site owns
[`GalaxyScreensaver`](components/screensaver/GalaxyScreensaver.tsx), a slowly
rotating grayscale spiral galaxy, and
[`MatrixRainScreensaver`](components/screensaver/MatrixRainScreensaver.tsx),
the demo's code rain falling without end, each drop that leaves the screen
followed by a new one. Windowing's pluggable `ScreensaverProvider` owns the
overlay and input lifecycle for all of them. Reduced motion turned on while one
runs leaves static artwork. Launching is manual, from the windowed desktop, not an idle timer or
a lock screen; the site has no PIN.

On phones, tablets, and windows narrower than 1024px, the desktop gives way to
the windowing package's routed shell, the layout Tearleads uses there: one
mini-app at a time under an app bar, with a launcher of app tiles behind the
stacked graffiti in the bottom taskbar (a rail on tablets). Each app has a
route, `/app/<app id>`, which the browser's Back and Forward walk and which the
Worker serves the page for; the root route shows the resume on tablets and the
artwork on phones. The routed shell has no menu bar, so the resume puts its
theme, downloads, and printing in the app bar's toolbar there, beside the
toolbars the other apps already have. The switch in the taskbar's corner moves
between the two layouts wherever windows suit the screen, and the choice
persists. The layout follows the screen the page loads on and keeps it as the
window resizes, since a switch remounts every app; the resume keeps its theme
and scale across one. The same system tray sits in the routed taskbar's corner.
Next.js leaves the routed shell's history entries to it.

The app uses an exact-pinned, published `@tearleads/windowing` package.
[`components/Desktop.tsx`](components/Desktop.tsx) describes the desktop in
one of its `WindowingAppConfig`s (the mini-apps, where their windows open, the
layout, and the visitor's theme, wallpaper, start menu, and tray choices) and
mounts it with `WindowingAppProvider`. Install from this repository's root:

```sh
bun ci
bun run --cwd packages/website dev
```

The dev server listens on port 4003 and rewrites the routed shell's `/app/*` routes to the page, as the Worker does. `dev` and `build` first render the
favicons from `assets/brand/logo.svg` into `public/`, then copy the
demo's `a2f0.svg` into `public/`, where the artwork window loads it, the
skyline viewer's assets into
`public/skyline/`, and the dnbm sequencer's and player's into `public/dnbm/`. `build` writes a static export to `out/`,
`start` serves it through Wrangler on the same port, and `deploy` publishes the
apex Worker, which keeps its existing name, `resume-redirect`. `unit` runs the
desktop and mini-app tests under happy-dom. Terraform attaches the `a2f0.net`
domain. CI builds and tests the app, then deploys it on validated pushes to
`main`.

Next.js builds with webpack (`--webpack`) to import the demo's HTML as text
through the `?raw` resource rule. The windowing package supplies its own CSS
defaults and uses the app's React through peer dependencies. Its windows, menus,
and routed shell draw thin scrollbars whose thumb is the desktop theme's
foreground at 32%, so they follow the theme.

The skyline viewer loads its code (`skyline-viewer.js`), stylesheets, scene
markup, stars, and models from `/skyline/`, and the dnbm apps load their code
(`mount.js` and `player/mount.js`), stylesheets, AudioWorklet, engine, and songs
from `/dnbm/`: each from the URL it mounts with. Each package's loader imports
that code at runtime with an `import()` webpack leaves to the browser, so the
app's bundle holds only the loaders. The dnbm commands the windows run live in
that code too, so the copied assets must match the installed package: an older
copy runs no command and leaves the windows' chrome disabled. The app has no
`three` dependency: the skyline's scene loads the copy of three.js in its
assets when it first needs it.

## Click tracking

One `@a2f0/ct-client` tracker starts only in production builds served from
`https://a2f0.net`. It records `site: a2f0-net` and `environment: production`.
The `app` dimension distinguishes `resume`, `ascii-art`, `skyline`, `dnbm`, and
`dnbm-player`, including clicks inside their open shadow roots. Controls inside
desktop windows belong to their app. Shared menus rendered outside those
windows, the desktop icons and taskbar, and the routed layout's shared toolbar,
navigation, and taskbar use the `website` fallback.
Only `/` and known `/app/<app id>` paths are sent, without query strings,
fragments, or arbitrary nested segments.

This site explicitly overrides browser Global Privacy Control, like standalone
Skyline. The CT extension opt-out, Do Not Track, local opt-out, form-field
exclusions, and automation exclusion still apply. Development, tests, SSR, and
other hostnames never start the tracker. Mount cleanup destroys it so layout
changes and React remounts do not add duplicate listeners.

CT collects the request IP and approximate location.
See [CT's data policy](https://github.com/a2f0/ct/blob/main/docs/privacy.md)
for collected fields, dashboard access, opt-outs, and retention. The integration tests use local
fixtures and intercepted requests; they never submit test clicks to production.
