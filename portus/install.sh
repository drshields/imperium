#!/usr/bin/env bash
# Install the Portus dock (Imperium suite) for the current user. No root.
set -euo pipefail

SRC="$(cd "$(dirname "$0")" && pwd)"
DEST="${HOME}/.local/share/gnome-shell/extensions/portus@perituslabs"

mkdir -p "$DEST/schemas"
cp "$SRC/metadata.json" "$SRC/extension.js" "$SRC/stylesheet.css" "$SRC/prefs.js" "$DEST/"
cp "$SRC/schemas/org.gnome.shell.extensions.portus.gschema.xml" "$DEST/schemas/"
glib-compile-schemas "$DEST/schemas"

# --- First-boot dconf defaults (window decorations), portable ---
# Minimize/maximize buttons + middle-click-to-minimize; frees Alt+Space.
# Redigo owns these at runtime while enabled (stash/restore); these writes
# only set defaults on machines where Redigo is not enabled. They agree.
gsettings set org.gnome.desktop.wm.preferences button-layout 'appmenu:minimize,maximize,close'
gsettings set org.gnome.desktop.wm.preferences action-middle-click-titlebar 'minimize'
gsettings set org.gnome.desktop.wm.keybindings activate-window-menu "[]"

echo "Installed to $DEST"
echo "Log out and back in (Wayland needs a new shell), then run:"
echo "  gnome-extensions enable portus@perituslabs"
