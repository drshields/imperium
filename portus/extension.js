// Nitor Dock — a minimal dock for GNOME Shell.
//
// Favorites plus running apps, pinned to the bottom of the primary
// monitor, always visible. Left-click launches or focuses, middle-click
// (or Ctrl+click) opens a new window, a dot marks running apps.
// Right-click opens the usual dash actions. Favorites can be dragged
// across several slots; the order is stored with the shell favorites.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Mtk from 'gi://Mtk';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

// How much rounder the dock pill is than its item buttons.
const ITEM_RADIUS_DELTA = 6;

// Movement past this, while the primary button is held, starts a reorder
// instead of a click.
const DRAG_THRESHOLD = 8;
const DRAG_SCALE = 0.75;
const DRAG_OPACITY = 160;

export default class NitorDock extends Extension {
    enable() {
        this._signals = [];
        this._appSignals = new Map();
        this._apps = [];
        this._buttons = [];
        this._icons = [];
        this._showAppsButton = null;
        this._separator = null;
        this._geometryIdle = 0;
        this._press = null;
        this._drag = null;
        this._captureId = 0;
        this._suppressClick = false;
        this._menu = null;

        this._settings = this.getSettings();

        this._dock = new St.BoxLayout({
            style_class: 'nd-dock',
            reactive: true,
            can_focus: true,
            track_hover: true,
        });
        this._menuManager = new PopupMenu.PopupMenuManager(this._dock);

        // The chrome actor must span the full monitor width for GNOME to
        // reserve space for it (struts), so wrap the dock in a full-width,
        // non-reactive container and center the dock inside it.
        this._container = new St.Bin({
            child: this._dock,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.END,
            reactive: false,
        });

        Main.layoutManager.addChrome(this._container, {
            affectsStruts: true,
            trackFullscreen: false,  // set true to hide in fullscreen apps
        });

        this._connect(Main.layoutManager, 'monitors-changed', () => this._updateLayout());
        this._connect(this._container, 'notify::allocation', () => this._updateLayout());
        this._connect(Main.overview, 'showing', () => {
            this._cancelDrag();
            this._closeMenu();
            this._container.visible = false;
        });
        this._connect(Main.overview, 'hiding', () => (this._container.visible = true));
        this._connect(AppFavorites.getAppFavorites(), 'changed', () => this._redisplay());
        this._connect(Shell.AppSystem.get_default(), 'app-state-changed', () => this._redisplay());
        this._connect(Shell.AppSystem.get_default(), 'installed-changed', () => this._redisplay());
        this._connect(global.display, 'window-created', () => this._redisplay());
        this._connect(this._settings, 'changed::icon-size', () => this._redisplay());
        this._connect(this._settings, 'changed::corner-radius', () => this._applyStyle());
        this._connect(this._settings, 'changed::bottom-margin', () => this._applyStyle());

        this._applyStyle();
        this._redisplay();
    }

    disable() {
        this._cancelDrag();
        this._closeMenu();
        this._releaseCapture();

        for (const [obj, id] of this._signals)
            obj.disconnect(id);
        this._signals = [];

        this._disconnectApps();
        if (this._geometryIdle) {
            GLib.source_remove(this._geometryIdle);
            this._geometryIdle = 0;
        }
        this._clearIconGeometries();

        if (this._container) {
            Main.layoutManager.removeChrome(this._container);
            this._container.destroy();
        }

        this._dock = null;
        this._container = null;
        this._menuManager = null;
        this._apps = [];
        this._buttons = [];
        this._icons = [];
        this._showAppsButton = null;
        this._separator = null;
        this._press = null;
    }

    _connect(obj, signal, callback) {
        this._signals.push([obj, obj.connect(signal, callback)]);
    }

    _disconnectApps() {
        for (const [app, ids] of this._appSignals) {
            for (const id of ids)
                app.disconnect(id);
        }
        this._appSignals.clear();
    }

    _getApps() {
        const favorites = AppFavorites.getAppFavorites().getFavorites();
        const apps = [...favorites];
        const seen = new Set(favorites.map(app => app.get_id()));

        // Append running apps that are not already favorites.
        const appSystem = Shell.AppSystem.get_default();
        for (const app of appSystem.get_running()) {
            if (app.is_window_backed())
                continue;
            if (seen.has(app.get_id()))
                continue;
            seen.add(app.get_id());
            apps.push(app);
        }

        return apps;
    }

    _redisplay() {
        this._cancelDrag();
        this._closeMenu();
        this._disconnectApps();
        this._dock.destroy_all_children();
        this._buttons = [];
        this._icons = [];
        this._showAppsButton = null;
        this._separator = null;
        this._press = null;

        this._apps = this._getApps();
        for (const app of this._apps) {
            const button = this._createButton(app);
            this._dock.add_child(button);
            this._buttons.push(button);
            this._icons.push(button._portusIcon);
        }

        // Trailing launcher, same end of the pill as the shell dash's
        // show-apps button. Kept out of _buttons so it is not a reorder target.
        this._separator = new St.Widget({
            style_class: 'nd-dock-separator',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._dock.add_child(this._separator);

        this._showAppsButton = this._createShowAppsButton();
        this._dock.add_child(this._showAppsButton);

        this._applyStyle();
    }

    _createShowAppsButton() {
        const iconSize = Math.max(16, this._settings.get_int('icon-size'));

        const content = new St.BoxLayout({
            style_class: 'nd-dock-item-content',
            orientation: Clutter.Orientation.VERTICAL,
        });
        content.add_child(new St.Icon({
            icon_name: 'view-app-grid-symbolic',
            icon_size: iconSize,
            style_class: 'nd-show-apps-icon',
        }));
        // Same slot the running-dot occupies on app buttons, so the
        // glyph lines up with those icons instead of sitting lower.
        content.add_child(new St.Widget({
            style_class: 'nd-dock-dot',
            opacity: 0,
        }));

        const button = new St.Button({
            style_class: 'nd-dock-item nd-show-apps',
            can_focus: true,
            accessible_name: 'All Apps',
            child: content,
        });

        button.connect('clicked', () => {
            // Opens the overview on the app grid. The dock is hidden
            // while the overview is up, so this is the desktop path
            // (Overview.showApps).
            Main.overview.showApps();
        });

        return button;
    }

    _createButton(app) {
        const iconSize = Math.max(16, this._settings.get_int('icon-size'));

        const content = new St.BoxLayout({
            style_class: 'nd-dock-item-content',
            orientation: Clutter.Orientation.VERTICAL,
        });
        const icon = app.create_icon_texture(iconSize);
        content.add_child(icon);

        const dot = new St.Widget({
            style_class: 'nd-dock-dot',
            x_align: Clutter.ActorAlign.CENTER,
            visible: app.state !== Shell.AppState.STOPPED,
        });
        content.add_child(dot);

        const button = new St.Button({
            style_class: 'nd-dock-item',
            can_focus: true,
            button_mask: St.ButtonMask.PRIMARY | St.ButtonMask.MIDDLE,
            accessible_name: app.get_name(),
            child: content,
        });
        button._portusIcon = icon;

        // Sampled after layout. Reading the transform inside this
        // allocation would run while the chrome actor still needs one.
        icon.connect('notify::allocation', () => this._queueIconGeometries());

        button.connect('button-press-event', (_actor, event) => {
            if (event.get_button() !== Clutter.BUTTON_PRIMARY)
                return Clutter.EVENT_PROPAGATE;
            if (this._menuManager?.activeMenu)
                return Clutter.EVENT_PROPAGATE;
            const [x, y] = event.get_coords();
            this._press = {app, button, x, y};
            this._capturePress();
            return Clutter.EVENT_PROPAGATE;
        });

        const rightClick = new Clutter.ClickGesture({
            required_button: Clutter.BUTTON_SECONDARY,
            recognize_on_press: true,
        });
        rightClick.connect('recognize', () => this._popupMenu(button, app));
        button.add_action(rightClick);

        button.connect('popup-menu', () => {
            this._popupMenu(button, app);
            this._menu?.actor.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
        });

        button.connect('destroy', () => {
            if (this._press?.button === button)
                this._press = null;
            if (this._drag?.button === button) {
                this._drag.button = null;
                this._cancelDrag();
            }
        });

        // The canonical activation path, same as the shell's dash:
        // St.Button's "clicked" signal.
        button.connect('clicked', (_actor, clickButton) => {
            if (this._suppressClick) {
                this._suppressClick = false;
                return;
            }
            const event = Clutter.get_current_event();
            const ctrl = event !== null &&
                (event.get_state() & Clutter.ModifierType.CONTROL_MASK) !== 0;
            const openNew = app.can_open_new_window() &&
                app.state === Shell.AppState.RUNNING &&
                (ctrl || clickButton === Clutter.BUTTON_MIDDLE);
            if (openNew)
                app.open_new_window(-1);
            else
                app.activate();
        });

        this._appSignals.set(app, [
            app.connect('windows-changed', () => this._redisplay()),
        ]);

        return button;
    }

    // Dash actions: open windows (submenu, each one raises that window),
    // new window when the app supports it, pin or unpin, and quit.
    _popupMenu(button, app) {
        this._cancelDrag();
        this._closeMenu();

        const menu = new PopupMenu.PopupMenu(button, 0.5, St.Side.BOTTOM);
        menu.actor.add_style_class_name('app-menu');
        menu.actor.hide();

        const windows = app.get_windows().filter(win => !win.skip_taskbar);
        if (windows.length > 0) {
            const submenu = new PopupMenu.PopupSubMenuMenuItem('Open Windows');
            for (const win of windows) {
                submenu.menu.addAction(win.title || app.get_name(), event => {
                    const time = event?.get_time?.() ?? global.get_current_time();
                    Main.activateWindow(win, time);
                });
            }
            menu.addMenuItem(submenu);
        }

        const appInfo = app.app_info;
        const actions = appInfo?.list_actions() ?? [];
        const showNewWindow = app.can_open_new_window() &&
            !actions.includes('new-window');
        if (showNewWindow) {
            menu.addAction('New Window', () => app.open_new_window(-1));
        }
        for (const action of actions) {
            menu.addAction(appInfo.get_action_name(action), event => {
                const time = event?.get_time?.() ?? global.get_current_time();
                app.launch_action(action, time, -1);
            });
        }

        const favorites = AppFavorites.getAppFavorites();
        const canPin = appInfo && global.settings.is_writable('favorite-apps');
        if (canPin) {
            if (menu.numMenuItems)
                menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            const id = app.get_id();
            menu.addAction(favorites.isFavorite(id) ? 'Unpin' : 'Pin', () => {
                if (favorites.isFavorite(id))
                    favorites.removeFavorite(id);
                else
                    favorites.addFavorite(id);
            });
        }

        if (app.state === Shell.AppState.RUNNING) {
            if (menu.numMenuItems)
                menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            menu.addAction('Quit', () => app.request_quit());
        }

        if (!menu.numMenuItems) {
            menu.destroy();
            return;
        }

        Main.uiGroup.add_child(menu.actor);
        this._menuManager.addMenu(menu);
        this._menu = menu;
        menu.connect('open-state-changed', (_menu, open) => {
            if (!open)
                this._closeMenu();
        });
        menu.open();
    }

    _closeMenu() {
        const menu = this._menu;
        if (!menu)
            return;
        this._menu = null;
        menu.destroy();
    }

    _capturePress() {
        if (this._captureId)
            return;
        this._captureId = global.stage.connect('captured-event', (_stage, event) => {
            return this._onCapturedEvent(event);
        });
    }

    _releaseCapture() {
        if (!this._captureId)
            return;
        global.stage.disconnect(this._captureId);
        this._captureId = 0;
    }

    _onCapturedEvent(event) {
        const type = event.type();
        if (type === Clutter.EventType.MOTION)
            return this._onDragMotion(event);
        if (type === Clutter.EventType.BUTTON_RELEASE &&
            event.get_button() === Clutter.BUTTON_PRIMARY)
            return this._onDragRelease();
        if (type === Clutter.EventType.KEY_PRESS && this._drag &&
            event.get_key_symbol() === Clutter.KEY_Escape) {
            this._cancelDrag();
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _onDragMotion(event) {
        const [x, y] = event.get_coords();
        if (!this._drag) {
            if (!this._press)
                return Clutter.EVENT_PROPAGATE;
            if (!(event.get_state() & Clutter.ModifierType.BUTTON1_MASK))
                return Clutter.EVENT_PROPAGATE;
            const dx = x - this._press.x;
            const dy = y - this._press.y;
            if ((dx * dx) + (dy * dy) < DRAG_THRESHOLD * DRAG_THRESHOLD)
                return Clutter.EVENT_PROPAGATE;
            if (!this._startDrag(x, y))
                return Clutter.EVENT_PROPAGATE;
        }
        this._updateDrag(x, y);
        return Clutter.EVENT_STOP;
    }

    _onDragRelease() {
        if (!this._drag) {
            this._press = null;
            this._releaseCapture();
            return Clutter.EVENT_PROPAGATE;
        }
        this._finishDrag(true);
        return Clutter.EVENT_STOP;
    }

    _isFavorite(app) {
        return AppFavorites.getAppFavorites().isFavorite(app.get_id());
    }

    // Returns false when this press should stay a click (not a favorite,
    // or the icon is not in the favorites prefix).
    _startDrag(x, y) {
        const press = this._press;
        this._press = null;
        if (!press || !this._isFavorite(press.app)) {
            this._releaseCapture();
            return false;
        }

        const index = this._buttons.indexOf(press.button);
        const nFav = AppFavorites.getAppFavorites().getFavorites().length;
        if (index < 0 || index >= nFav) {
            this._releaseCapture();
            return false;
        }

        this._closeMenu();

        const icon = press.button._portusIcon;
        const [iw, ih] = icon.get_transformed_size();
        const width = Math.max(1, Math.round(iw));
        const height = Math.max(1, Math.round(ih));
        const actor = new St.Widget({
            width,
            height,
            opacity: 255,
            reactive: false,
        });
        actor.set_pivot_point(0.5, 0.5);
        actor.add_child(press.app.create_icon_texture(Math.max(width, height)));
        Shell.util_set_hidden_from_pick(actor, true);
        Main.uiGroup.add_child(actor);
        Main.uiGroup.set_child_above_sibling(actor, null);
        actor.set_position(x - (width / 2), y - (height / 2));
        actor.ease({
            scale_x: DRAG_SCALE,
            scale_y: DRAG_SCALE,
            opacity: DRAG_OPACITY,
            duration: 120,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });

        press.button.opacity = 70;
        this._drag = {
            app: press.app,
            button: press.button,
            index,
            origin: index,
            nFav,
            actor,
            width,
            height,
        };
        this._updateDrag(x, y);
        return true;
    }

    _updateDrag(x, y) {
        const {actor, button, width, height} = this._drag;
        if (!actor)
            return;
        actor.set_position(x - (width / 2), y - (height / 2));

        const target = this._dropIndex(x);
        if (target === this._drag.index)
            return;
        this._moveButton(button, target);
        this._drag.index = target;
    }

    // Child index the pointer is asking for. Count other favorite slots
    // whose center is to the left of the pointer, so one motion can cross
    // several slots, then map that left-to-right position back to the
    // box index (reversed in RTL).
    _dropIndex(stageX) {
        const {index, nFav} = this._drag;
        const slots = [];
        for (let i = 0; i < nFav; i++) {
            if (i === index)
                continue;
            const slot = this._buttons[i];
            if (!slot)
                continue;
            const [bx] = slot.get_transformed_position();
            const [bw] = slot.get_transformed_size();
            slots.push({mid: bx + (bw / 2)});
        }
        slots.sort((a, b) => a.mid - b.mid);

        let visual = 0;
        for (const slot of slots) {
            if (stageX <= slot.mid)
                break;
            visual += 1;
        }

        const rtl = this._dock.get_text_direction() === Clutter.TextDirection.RTL;
        return rtl ? (nFav - 1) - visual : visual;
    }

    _moveButton(button, toIndex) {
        const from = this._buttons.indexOf(button);
        if (from < 0 || from === toIndex)
            return;
        const [app] = this._apps.splice(from, 1);
        const [icon] = this._icons.splice(from, 1);
        this._buttons.splice(from, 1);
        this._apps.splice(toIndex, 0, app);
        this._icons.splice(toIndex, 0, icon);
        this._buttons.splice(toIndex, 0, button);
        this._dock.set_child_at_index(button, toIndex);
        this._queueIconGeometries();
    }

    _cancelDrag() {
        this._finishDrag(false);
    }

    _finishDrag(commit) {
        const drag = this._drag;
        this._drag = null;
        this._press = null;
        if (!drag) {
            this._releaseCapture();
            return;
        }

        drag.actor?.destroy();
        const button = drag.button;
        if (button) {
            button.opacity = 255;
            if (button.pressed)
                button.fake_release();
            if (!commit && drag.index !== drag.origin)
                this._moveButton(button, drag.origin);
        }

        // The release that ends a drag can still synthesize "clicked".
        // Clear the flag on idle if that signal never arrives.
        if (commit) {
            this._suppressClick = true;
            GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                this._suppressClick = false;
                return GLib.SOURCE_REMOVE;
            });
        }

        this._releaseCapture();

        if (!commit || drag.index === drag.origin)
            return;
        if (!this._isFavorite(drag.app))
            return;

        // moveFavoriteToPos removes then inserts, so the index is the
        // final favorite position. Same store the dock already uses.
        AppFavorites.getAppFavorites().moveFavoriteToPos(
            drag.app.get_id(), drag.index);
    }

    _applyStyle() {
        const radius = Math.max(0, this._settings.get_int('corner-radius'));
        const margin = Math.max(0, this._settings.get_int('bottom-margin'));
        const iconSize = Math.max(16, this._settings.get_int('icon-size'));

        // The gap is padding on the chrome container, which does not
        // track hover. It used to be margin_bottom on the dock. The dock
        // does track hover, and every :hover style pass recopies theme-node
        // margins onto the actor. The stylesheet sets no margin, so the
        // pointer landing on the pill zeroed the gap and the dock sat on
        // the screen edge until a later pass (often as the pointer left)
        // ran _applyStyle again.
        this._container.style = `padding-bottom: ${margin}px;`;
        this._dock.style = `border-radius: ${radius}px;`;

        const itemRadius = Math.max(0, radius - ITEM_RADIUS_DELTA);
        for (const button of this._buttons)
            button.style = `border-radius: ${itemRadius}px;`;
        if (this._showAppsButton)
            this._showAppsButton.style = `border-radius: ${itemRadius}px;`;
        if (this._separator)
            this._separator.height = iconSize;
    }

    // Minimize / unminimize read this rect. With none set, the shell
    // flies the window to the monitor's top-left (up and off the dock).
    // Map and close animations do not consult icon geometry; they are
    // hardcoded in WindowManager.
    _setAppIconGeometry(app, icon) {
        if (!this._container?.visible || !icon?.mapped)
            return;

        const [x, y] = icon.get_transformed_position();
        const [width, height] = icon.get_transformed_size();
        if (!(width > 0) || !(height > 0))
            return;

        const rect = new Mtk.Rectangle();
        rect.x = Math.round(x);
        rect.y = Math.round(y);
        rect.width = Math.round(width);
        rect.height = Math.round(height);

        for (const win of app.get_windows())
            win.set_icon_geometry(rect);
    }

    _queueIconGeometries() {
        if (this._geometryIdle)
            return;
        this._geometryIdle = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._geometryIdle = 0;
            this._updateIconGeometries();
            return GLib.SOURCE_REMOVE;
        });
    }

    _updateIconGeometries() {
        for (let i = 0; i < this._apps.length; i++)
            this._setAppIconGeometry(this._apps[i], this._icons[i]);
    }

    _clearIconGeometries() {
        for (const app of this._apps) {
            for (const win of app.get_windows())
                win.set_icon_geometry(null);
        }
    }

    _updateLayout() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;

        this._container.width = monitor.width;
        this._container.set_position(
            monitor.x,
            monitor.y + monitor.height - this._container.height);
        this._queueIconGeometries();
    }
}
