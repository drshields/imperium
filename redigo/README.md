# Redigo

One window-control set for the Imperium suite (Peritus Labs).

**redigō** — Latin, "I lead back / restore / reduce." Enable applies the
set and stashes what it replaced. Disable puts that stash back.

## What it changes

| Setting | dconf key | While enabled |
|---|---|---|
| Button layout | `org.gnome.desktop.wm.preferences button-layout` | `appmenu:minimize,maximize,close` |
| Middle-click titlebar | `…wm.preferences action-middle-click-titlebar` | `minimize` (changeable) |
| Window-menu keybinding | `…wm.keybindings activate-window-menu` | cleared (changeable) |

The layout is the only button set. Close stays last on the right. Minimize
and maximize are in front of it. There is no layout field and no alternate
theme (no circles, no red/yellow/green).

The icons are the theme’s symbolic window icons, the same line icons the
frames already draw. Redigo does not ship icons or CSS.

## What it cannot change

- The shape of the glyphs. That is the icon theme.
- Libadwaita clients that paint a circle behind those icons, or that ignore
  `gtk-decoration-layout`.
- Electron and anything else that draws its own buttons.
- A header bar that is already open. GTK reads the layout at startup.
  Server-side titlebars follow the setting immediately.

## Install

```sh
./install.sh
gnome-extensions enable redigo@perituslabs
```

A login is required only when the shell reports that another version of
this extension was already loaded. Do not log out to find out.

Portus’s install script still writes the same three desktop values. They
agree. Leave Portus as it is.
