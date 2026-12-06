# Imperium

Desktop estate control suite for GNOME. **Peritus Labs.**

Imperium is the umbrella over the small, fast, user-level shell modifications
Peritus Labs builds for its own machines. Modules are independent GNOME Shell
extensions with separate UUIDs, so a fault in one can never take down another.

| Module   | Latin                          | Function                                      |
|----------|--------------------------------|-----------------------------------------------|
| Portus   | *harbor*                       | The dock. Born as `nofrills-dock` (2026-11-22, the anti-supply-chain replacement for Bar Enhanced), renamed `nitor`, now Portus. |
| Redigo   | *redigō* — "I lead back / restore" | Window decoration controls: button layout, titlebar actions, keybinding hygiene. |

Naming convention: Latin is reserved for the brand layer (Imperium, Portus,
Redigo); surfaces and settings use functional English.

## Design rules (non-negotiable)

1. **User-level only.** No root, no `pkexec`, no writes to `/etc`, `/usr`, or
   the GDM dconf database. If a module ever "needs" root, it doesn't ship.
   (Bar Enhanced needed root via pkexec to theme the login screen; that
   pattern is why this suite exists.)
2. **Independent UUIDs.** Each module is separately installable, toggleable,
   and removable through the standard Extensions mechanism.
3. **Restore on disable.** Anything a module changes at runtime is stashed
   on enable and put back on disable. No permanent dconf residue.
4. **No theme injection.** No `user-theme` patches, no shell CSS overrides.
   Mutter CSD limitations are accepted, not fought.

## Install

```sh
./install.sh          # runs each module's install.sh in turn
```

Log out and back in, then enable per module:

```sh
gnome-extensions enable portus@perituslabs
gnome-extensions enable redigo@perituslabs
```

## Layout

```
imperium/
├── install.sh        # suite orchestrator
├── portus/           # the dock
└── redigo/           # window decoration controls
```

## Provenance note

This repository is the only authentic Imperium source. Do not install GNOME
extensions from third-party forks, mirrors, or search results — verify the
release checksum (`sha256sum -c imperium-*.tar.gz.sha256`) before installing,
and only ever enable the UUIDs listed here.
