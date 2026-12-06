// Redigo preferences (Imperium suite, Peritus Labs).
// Works on GNOME 45+ — only APIs common to Adw.PreferencesWindow and
// Adw.PreferencesDialog are used.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from
    'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

// Kept short and legible; full set lives in the schema choices.
const MIDDLE_CLICK_ACTIONS = [
    'minimize',
    'toggle-maximize',
    'maximize',
    'none',
    'lower',
    'menu',
];

export default class RedigoPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        // The Extensions app / service opens prefs without a parent; a modal
        // window then never presents (Portus debugged this on this box).
        window.modal = false;
        const settings = this.getSettings();

        const page = new Adw.PreferencesPage({
            title: 'Redigo',
            icon_name: 'preferences-desktop-symbolic',
        });

        const controls = new Adw.PreferencesGroup({
            title: 'Window controls',
            description: 'Server-side titlebars and header bars that follow the layout use the theme’s line icons. Clients that draw their own buttons are left alone.',
        });
        const layoutRow = new Adw.ActionRow({
            title: 'Minimize, maximize, close',
            subtitle: 'Close stays last. This set is fixed while Redigo is on.',
            activatable: false,
        });
        controls.add(layoutRow);
        page.add(controls);

        const behavior = new Adw.PreferencesGroup({
            title: 'Titlebar',
        });

        // Middle-click on titlebar
        const clickRow = new Adw.ComboRow({
            title: 'Middle-click on titlebar',
        });
        clickRow.set_model(Gtk.StringList.new(MIDDLE_CLICK_ACTIONS));
        clickRow.set_selected(
            Math.max(0, MIDDLE_CLICK_ACTIONS.indexOf(
                settings.get_string('middle-click-titlebar'))));
        clickRow.connect('notify::selected', () => {
            const idx = clickRow.get_selected();
            if (idx >= 0 && idx < MIDDLE_CLICK_ACTIONS.length)
                settings.set_string('middle-click-titlebar',
                    MIDDLE_CLICK_ACTIONS[idx]);
        });
        behavior.add(clickRow);

        // Clear Alt+Space window-menu keybinding
        const clearRow = new Adw.SwitchRow({
            title: 'Clear window-menu keybinding (Alt+Space)',
        });
        settings.bind('clear-window-menu-keybinding', clearRow, 'active',
            Gio.SettingsBindFlags.DEFAULT);
        behavior.add(clearRow);

        // Restore-on-disable
        const restoreRow = new Adw.SwitchRow({
            title: 'Restore previous values on disable',
        });
        settings.bind('restore-on-disable', restoreRow, 'active',
            Gio.SettingsBindFlags.DEFAULT);
        behavior.add(restoreRow);

        page.add(behavior);
        window.add(page);
    }
}
