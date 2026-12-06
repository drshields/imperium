# Portus

GNOME Shell customizations, self-built — no third-party extension
supply chain. Born as `nofrills-dock` (2026-11-22), renamed `nitor`,
now **Portus** (Latin: harbor).

## Portus Dock (current)

A minimal dock for the bottom of the primary monitor:

- Favorite apps plus running apps, always visible — no Super, no autohide.
- Left-click launches or focuses (via St.Button `clicked`, the same path
  the shell's own dash uses).
- Middle-click or Ctrl+click opens a new window.
- A dot under an icon marks it as running.
- **Drag a favorite across another icon to rearrange** (uses
  `AppFavorites.moveFavoriteToPos`; running-only apps are fixed).
- Hides while the overview is open; reserves screen space so maximized
  windows don't slide under it.
- Preferences window (GNOME Extensions app → Portus → gear):
  icon size, bottom margin, corner radius. Changes apply immediately.

## Session tweaks (window decorations)

`install.sh` also applies the portable dconf defaults — no extension
needed, they travel with the script:

- `button-layout 'appmenu:minimize,maximize,close'` — window controls
  get minimize and maximize buttons
- `action-middle-click-titlebar 'minimize'` — middle-click a titlebar
  to minimize
- `activate-window-menu []` — frees Alt+Space

## Install

```sh
./install.sh
```

Log out and back in (Wayland can't restart the shell in place), then:

```sh
gnome-extensions enable portus@perituslabs
```

### Copy to another machine

Clone this repository (or download a verified release tarball) on the target
machine and run the suite installer from the repo root:

```sh
git clone <this-repo> imperium && cd imperium && ./install.sh
```

## Roadmap

- Top bar module (future Imperium module, separate UUID — work not started).

## Notes for maintainers (GNOME 51, Fedora 45)

- `St.BoxLayout` has no `vertical` property; use
  `orientation: Clutter.Orientation.VERTICAL`.
- `AppFavorites` API: `getFavorites()` (not `getFavoriteApps`),
  `moveFavoriteToPos(appId, pos)`.
- `Clutter.DragAction` is gone; reorder is done with a stage-coordinate
  motion handler (see `_onMotion` in `extension.js`).
- Chrome actors only reserve space (struts) if they span the full monitor
  width — hence the full-width non-reactive container.
- Property audit script used during development: check constructor
  props with `GI_TYPELIB_PATH=/usr/lib64/gnome-shell:/usr/lib64/mutter-51
  LD_LIBRARY_PATH=... gjs -m` and `'prop' in St.X.prototype` checks.
