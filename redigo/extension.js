// Redigo — one window-control set (Imperium suite, Peritus Labs)
//
// enable() stashes the desktop's decoration settings and applies one
// layout: minimize, maximize, and close, with close last on the right.
// Mutter's server-side decorations and header bars that honor
// gtk-decoration-layout pick that up. The glyphs stay whatever symbolic
// icons the theme already uses — the line icons on the frames, not a
// second drawing. disable() puts the stash back.
//
// This does not paint inside other processes. Electron, and Libadwaita
// clients that ignore the layout or draw their own buttons, are unchanged.

import Gio from 'gi://Gio';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

const WM_PREFS = 'org.gnome.desktop.wm.preferences';
const WM_KEYS = 'org.gnome.desktop.wm.keybindings';

// left:right. Close stays on the right. appmenu is the menu Mutter puts
// on the left of a server-side titlebar; header bars that follow the
// layout ignore a token they don't draw.
const BUTTON_LAYOUT = 'appmenu:minimize,maximize,close';

export default class RedigoExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._wm = Gio.Settings.new(WM_PREFS);
        this._keys = Gio.Settings.new(WM_KEYS);

        // Stash current values so disable() can put the desktop back exactly.
        this._saved = {
            'button-layout': this._wm.get_string('button-layout'),
            'action-middle-click-titlebar':
                this._wm.get_string('action-middle-click-titlebar'),
            'activate-window-menu': this._keys.get_strv('activate-window-menu'),
        };

        this._apply();

        // One set while enabled. A hand edit of the desktop key gets put back.
        this._wmHandler = this._wm.connect('changed::button-layout', () => {
            if (this._wm.get_string('button-layout') !== BUTTON_LAYOUT)
                this._wm.set_string('button-layout', BUTTON_LAYOUT);
        });

        // Live-apply preference changes from the prefs dialog.
        this._handlerId = this._settings.connect('changed', () => this._apply());
    }

    disable() {
        // Drop the layout watch before restoring, or the watch would
        // write the fixed layout back over the stash.
        if (this._wmHandler) {
            this._wm.disconnect(this._wmHandler);
            this._wmHandler = null;
        }
        if (this._handlerId) {
            this._settings.disconnect(this._handlerId);
            this._handlerId = null;
        }

        if (this._saved && this._settings &&
            this._settings.get_boolean('restore-on-disable')) {
            this._wm.set_string('button-layout', this._saved['button-layout']);
            this._wm.set_string('action-middle-click-titlebar',
                this._saved['action-middle-click-titlebar']);
            this._keys.set_strv('activate-window-menu',
                this._saved['activate-window-menu']);
        }

        this._saved = null;
        this._wm = null;
        this._keys = null;
        this._settings = null;
    }

    _apply() {
        this._wm.set_string('button-layout', BUTTON_LAYOUT);
        this._wm.set_string('action-middle-click-titlebar',
            this._settings.get_string('middle-click-titlebar'));

        if (this._settings.get_boolean('clear-window-menu-keybinding')) {
            this._keys.set_strv('activate-window-menu', []);
        } else if (this._saved) {
            // Toggle turned off: put the original binding back.
            this._keys.set_strv('activate-window-menu',
                this._saved['activate-window-menu']);
        }
    }
}
