#!/usr/bin/env bash
# Redigo installer (Imperium suite, Peritus Labs). User-level only.
set -euo pipefail

SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXT_UUID="redigo@perituslabs"
EXT_DIR="${HOME}/.local/share/gnome-shell/extensions/${EXT_UUID}"

mkdir -p "${EXT_DIR}/schemas"
cp "${SRC_DIR}/metadata.json" "${SRC_DIR}/extension.js" "${SRC_DIR}/prefs.js" "${EXT_DIR}/"
cp "${SRC_DIR}/schemas/org.gnome.shell.extensions.redigo.gschema.xml" "${EXT_DIR}/schemas/"
glib-compile-schemas "${EXT_DIR}/schemas"

echo "Redigo installed to ${EXT_DIR}"
echo "Enable with:  gnome-extensions enable ${EXT_UUID}"
echo "A login is required only if the shell says another version of this extension was already loaded."
