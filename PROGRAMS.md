# ICON Simulator – Program Development Guide

Every entry on the simulator's menu is a JavaScript class registered under a
menu number. There are two kinds:

- **Native programs** extend `Program` and draw directly on the simulated
  640×480 ICON screen (Input Test, fgED).
- **Emulated programs** extend `EmulatorProgram` and run period software in
  js-dos (DOS) or VICE.js (Commodore 64) inside the ICON screen.

## Current menu

| # | Program | Marked as | File | Notes |
|---|---------|-----------|------|-------|
| 1 | Input Test | (none) | `programs/input-test.js` | Simulator utility |
| 2 | Cross Country Canada | DOS | `programs/crosscountry.js` | Didatech, 1991. Probably never an ICON title: it is on neither of the two school disks icon-emu documents, so recollections of it on the ICON may be of MS-DOS computers |
| 3 | Ernie's Big Splash | DOS | `programs/ernies-big-splash.js` | 1987. The DOS version was on a school's ICON 2 disk, run by the ICON's MS-DOS support (QDOS) |
| 4 | Lemonade Stand | DOS | `programs/lemonade-stand.js` | A 1999 DOS port of the Apple II game. Recalled by ICON users; no ICON version is confirmed |
| 5 | PC Logo 4.01.04 | DOS | `programs/logo.js` | Stand-in for the ICON's own Logo, which survives |
| 6 | Fur Trader | DOS | `programs/fur-trader.js` | 1978 BASIC game; *not* the ICON's "Northwest Fur Trader". Its $0 fox price at Stadacona is a genuine bug in the original, kept deliberately |
| 7 | MECC Expeditions | C64 | `programs/mecc-expeditions.js` | Period educational software, not an ICON title |
| 8 | Math Blaster! | DOS | `programs/math-blaster.js` | Period educational software |
| 9 | Math Maze | DOS | `programs/math-maze.js` | 1983 DesignWare PC-booter disk image. Not the ICON's Math Maze, a different game, which survives |
| 10 | fgED | Re-Creation | `programs/fged.js` | Reconstruction of an ICON program from surviving screenshots |
| 11 | House | Re-Creation | `programs/house.js` | The ICON's rooms-and-doors desktop, rebuilt from the archived disk running in icon-emu (HOUSE.md). Notebooks open in the ICON's editor, rebuilt the same way (`programs/house-editor.js`) |

A QNX command line (`programs/qnx-shell.js`) is also hidden: it has no menu
number and opens only with `?qnx` in the page address. See `QNX.md`.

Build-A-Bird (`programs/build-a-bird.js`, number 16) is hidden in case the original
resurfaces. It is only a placeholder, not a reconstruction. To bring it back, add
its `<script>` tag to `icon-simulator.html`.

Evidence about surviving ICON software comes from the
[icon-emu](https://github.com/danifunker/icon-emu) project's notes (read December
2026): `docs/REBUILD.md`, `docs/ADMIN.md` and `icon/mmcolour/README.md`.

The menu is built automatically from whatever is registered, sorted by
number and split into pages of 20 lines ((P)revious / (N)ext).

## Adding a program

1. Create `programs/my-program.js`.
2. Register it: `window.ICON_PROGRAMS[12] = MyProgram;` (the number is its menu number).
3. Add `<script src="programs/my-program.js"></script>` to `icon-simulator.html`,
   after `programs.js` and `emulator-program.js` and before `icon-simulator.js`.

## Native program template

```javascript
class MyProgram extends Program {
    static get menuTitle() {
        return 'My Program';
    }

    start() {
        super.start();          // clears the screen
        this.draw();
    }

    stop() {
        // Cancel timers / animation frames / listeners here.
    }

    handleInput(event) {
        if (this.exitRequested(event)) {      // Ctrl+C returns to the menu
            this.simulator.programManager.stop();
            return;
        }
        if (event.key === 'ArrowUp') {
            this.draw();
        }
    }

    handleRelease(event) {
        // Optional: key releases.
    }

    draw() {
        this.clearScreen();
        this.drawText('Hello from the ICON!', 100, 100, '#FFFFFF', 8);
    }
}

window.ICON_PROGRAMS = window.ICON_PROGRAMS || {};
window.ICON_PROGRAMS[12] = MyProgram;
```

The menu shows what a program is after its title: emulated programs are marked
`(DOS)` or `(C64)` automatically. A native program that rebuilds a real ICON
program should say so:

```javascript
static get menuKind() {
    return 'Re-Creation';
}
```

A long title can use two or more menu lines instead of `menuTitle`:

```javascript
static get menuLines() {
    return ['The Bartlett Saga Part I:', 'Refugees in the Wilderness'];
}
```

### What a program can use

- `this.clearScreen()`: fill the screen with black.
- `this.drawText(text, x, y, color, size)`: bitmap text in 20-pixel-high lines
  (24 to a screen, as on the ICON). `size` 8 is 80-column text, 8 pixels per
  character; 16 is 40-column text, 16 pixels per character.
  `TEXT_CELL_HEIGHT` is the line height.
- `this.canvas`, `this.ctx`: the 640×480 canvas and its 2D context.
- `this.font`: the `BitmapFont` instance (follows the Display Font setting).
- `this.simulator`: the whole simulator. Useful fields are `bootStyle`
  (`'iconix'` = ICON 2, `'text'` = CEMCORP), `cursorX` / `cursorY` (the
  trackball/mouse pointer position in screen pixels) and `emulatorVolume`.
- Optional hooks, called when the user moves the sliders:
  `setScreenOpacity(opacity)` and `setVolume(volume)` (0–1).

### Keyboard events

Real keystrokes arrive as browser `KeyboardEvent`s. Clicks on the on-screen
keyboards arrive as plain objects with the same `key` and `code` fields, plus
`physicalKey` (the `data-key` of the key that was clicked), and
`shiftKey` / `ctrlKey` / `altKey`. Their `key` is the shifted character when
Shift is in effect (held on the real keyboard, or latched on screen).

To identify *which physical key* was pressed (rather than which character it
typed), use the key's `data-key` name:

```javascript
const id = event.physicalKey || this.simulator.dataKeyForCode(event.code);
```

This keeps the keypad and main-keyboard keys apart (`Numpad1` vs `1`), as well
as left and right Shift (`ShiftLeft` / `ShiftRight`). Input Test works this way.
To press a key from program code, as a click would, call
`this.simulator.handleKeyPress(id)` / `handleKeyRelease(id)`, and
`this.simulator.setKeyActive(id, true/false)` to light it on the keyboard.

Keys with no PC equivalent use these names:

| Key | `event.key` |
|-----|-------------|
| Left / right Action | `ActionL` / `ActionR` (F13 / F14 on a real keyboard) |
| ICON 2 accent keys | `Dead` (the next letter arrives already accented, e.g. `é`) |
| Help, Rubout, Reset | `Help`, `Rubout`, `Reset` |
| CEMCORP É / Ç / «» | `é` / `ç` / `«` |
| CEMCORP ^¨ | `Dead` |
| CEMCORP ß/grave | `Dead` (grave accent); `ß` with Shift |
| CEMCORP HOME CLR | `Home` |

On the CEMCORP keyboard, CUR LOCK (off at power-on) makes the dual-legend
keypad keys send `ArrowLeft` / `ArrowDown` / `ArrowRight` / `ArrowUp` /
`Insert` / `Delete` instead of `1` / `2` / `3` / `5` / `0` / `.`. It is
toggled by the on-screen CUR LOCK key or a real Scroll Lock key; the CEMCORP
keyboard has no Num Lock, so a real Num Lock key does nothing there. Real
keypad keys follow CUR LOCK as well: on CEMCORP the simulator identifies them
by `event.code` and rebuilds the event (with `physicalKey` set), ignoring the
PC's Num Lock state. On ICON 2 real keypad keys pass through unchanged.

In DOS programs on CEMCORP, `EmulatorProgram.mapKey()` sends keypad digits and
the decimal point as the main keyboard's, and doesn't pass CUR LOCK on: DOS has
a Num Lock of its own, which starts off.

### ACTION keys and the mouse

The two ACTION keys are the trackball's buttons. A program gets each press
through `handleInput()` and each release through `handleRelease()`, with
`physicalKey` (or `dataKeyForCode(event.code)`) `ActionL` or `ActionR`; on a
real keyboard F13 and F14 stand in for them. A program that only wants the
buttons can define `handleTrackballButton(button, pressed)` instead (`button`
is `'left'` or `'right'`).

A program that declares

```javascript
get screenClicksAreAction() { return true; }
```

also gets a mouse button pressed on the ICON screen as an ACTION key (left
button = left ACTION, right button = right ACTION; the key lights up), with the
pointer moved there first. House uses this; Input Test and fgED handle the mouse
themselves.

A key held down repeats, with `event.repeat` set; ignore those if one press
should act once. Call `event.preventDefault?.()` for keys the program uses, so
that Space, Tab and the arrows don't also scroll or move around the page. When
the window loses focus, every held key is released through `handleRelease()`.

## Emulated program template

```javascript
class MyDosProgram extends EmulatorProgram {
    static get emulatorConfig() {
        return {
            title: "My DOS Program",
            baseUrl: "software/my-dos-program/",   // relative to the page
            files: ["GAME.EXE", "DATA/LEVELS.DAT"],
            dosbox: {
                machine: "cga",                     // any [dosbox] setting
                memsize: 16,
                autoexec: ["cd \\DATA", "..\\GAME.EXE"] // runs after "mount c ." and "c:"
            },
            jsdos: { version: "8" }
        };
    }
}
```

- `files` are fetched from `baseUrl` and placed on the DOS C: drive with the
  same relative paths.
- `autoexec` runs as a batch file. Start a `.BAT` with `call`, or DOS never comes
  back to the lines after it.
- When the last `autoexec` line finishes, the simulator returns to the ICON menu
  (not with a raw `dosboxConf`). It sees a marker that `buildDosboxConfig()`
  prints; js-dos itself doesn't report that DOS has finished.
- `keepFiles: true` keeps the files a DOS program creates or changes in the
  visitor's own browser (IndexedDB), and puts them back next time. They are saved
  on leaving the program and every 15 seconds. Nothing is sent to the server, and
  clearing the browser's data for the site removes them. Crosscountry Canada and
  PC Logo use it.
- `loadingNote: [...]` adds lines to the loading screen, such as a warning about a
  long wait (see `programs/mecc-expeditions.js`).
- For an unusual setup, give `dosboxConf` as a complete raw `dosbox.conf`
  string instead of `dosbox` (see `programs/math-maze.js`, which boots a disk image).
- For a Commodore 64 program, set `emulator: { type: "vice" }`, put the `.d64`
  in `files`, and pass VICE options in `vice` (see `programs/mecc-expeditions.js`).

Ctrl+C leaves any emulated program; Esc also leaves VICE programs.

### Loading

The DOS emulator is fetched in the background after login
(`EmulatorProgram.preload()`) and kept for the rest of the visit. While an
emulator is still downloading, the ICON screen shows how much has arrived. The
loading screen, which also says that Ctrl+C returns to the menu, stays up for at
least 1.5 seconds (6 for C64 programs, which start up behind it).

### Where emulator files are loaded from

All paths are relative to `icon-simulator.html`: the js-dos runtime from
`js-dos/emulators/`, VICE from `vice/x64.js`, and software from `software/`.
To serve those from somewhere else, define this before the scripts load:

```html
<script>
window.ICON_CONFIG = {
    runtimeBase: "https://example.com/icon/",   // contains js-dos/ and vice/
    softwareBase: "https://example.com/icon/"   // contains software/
};
</script>
```

A different host must send CORS headers for those files.

## Debugging

In the browser console:

```javascript
window.programManager.programs        // registered programs
window.programManager.currentProgram  // the running program
window.iconSimulator                  // the whole simulator
```
