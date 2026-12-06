// Preferences window for Nitor Dock.
//
// The Extensions app and Extension Manager both ask the shell to open
// this. Adw.PreferencesWindow is modal by default, and a modal window
// with no parent (Extension Manager's gear uses LaunchExtensionPrefs)
// never presents. The service then answers later clicks with
// "Already showing a prefs dialog", which those apps swallow.

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class NitorDockPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        window.modal = false;

        const page = new Adw.PreferencesPage({
            title: 'Nitor Dock',
            icon_name: 'view-app-grid-symbolic',
        });
        const group = new Adw.PreferencesGroup({
            title: 'Appearance',
            description: 'Changes apply immediately.',
        });
        const settings = this.getSettings();

        const addSpin = (key, title, lower, upper) => {
            const row = new Adw.SpinRow({
                title,
                digits: 0,
                snap_to_ticks: true,
                adjustment: new Gtk.Adjustment({
                    lower,
                    upper,
                    step_increment: 1,
                }),
            });
            row.set_value(settings.get_int(key));
            row.connect('notify::value', () => {
                const value = Math.round(row.get_value());
                if (settings.get_int(key) !== value)
                    settings.set_int(key, value);
            });
            group.add(row);
        };

        addSpin('icon-size', 'Icon size (px)', 16, 96);
        addSpin('bottom-margin', 'Bottom margin (px)', 0, 64);
        addSpin('corner-radius', 'Corner radius (px)', 0, 32);

        page.add(group);
        window.add(page);
    }
}
