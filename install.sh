#!/usr/bin/env bash
# Imperium suite installer (Peritus Labs)
# Installs every module that ships its own install.sh. User-level only.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for mod in portus redigo; do
    if [ -x "${ROOT}/${mod}/install.sh" ]; then
        echo "==> ${mod}"
        "${ROOT}/${mod}/install.sh"
    else
        echo "==> ${mod}: not packaged yet (skipped)"
    fi
done

echo
echo "Done. Log out and back in, then enable per module:"
echo "  gnome-extensions enable portus@perituslabs"
echo "  gnome-extensions enable redigo@perituslabs"
