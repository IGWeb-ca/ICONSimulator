# On-Screen Keyboards

Both the ICON 2 and CEMCORP keyboards can be used by clicking (or tapping)
their keys, in either the drawn version or the photo version (the "Photo
Keyboard" checkbox). Every key that exists on the real keyboard sends
something, except the blank keycaps on the CEMCORP photo.

## How it works

Each clickable key carries a `data-key` attribute:

- Drawn keyboards: on the key elements in `icon-simulator.html`.
- Photo keyboards: on overlays created from the percentage layouts in
  `getPhotoKeyboardLayout()` and `getCemcorpPhotoKeyboardLayout()` in
  `icon-simulator.js` (`[left%, top%, width%, height%, data-key]`).

A press calls `handleKeyPress(dataKey)` and the matching release calls
`handleKeyRelease(dataKey)`. Pointer events with pointer capture are used, so
every press gets exactly one release, with a mouse, pen or touch.

`makeSyntheticKeyEvent()` turns the `data-key` into an event object with the
same `key` and `code` a real keyboard would produce (via `mapKeyValueToKey()`
and `mapKeyValueToCode()`), plus `physicalKey` (the `data-key` itself). The
event then goes to the running program, the login screen, or the menu.

## Special keys

- **Caps Lock, Scroll Lock, Num Lock** toggle their lights and are also
  passed on to the running program.
- **Action keys** are the trackball buttons. They arrive in programs as
  `ActionL` / `ActionR` (F13 / F14 on a real keyboard).
- **Shift, Ctrl and Alt.** Hold Shift, Ctrl or Alt on the real keyboard while
  clicking a key, or click an on-screen Shift, Ctrl or Alt key: it latches
  (stays lit) and applies to the next key clicked or typed, then releases.
  Clicking it again cancels it. Shifted characters follow each keyboard's
  keycap legends (on the CEMCORP, Shift gives ß on the grave
  accent key, | on the backslash key, whose keycap shows a broken bar, and »
  on the «» key). Caps Lock capitalises
  letters, including É and Ç. Emulated programs receive the modifier press
  and release too, so DOS and C64 software see it held.
- **ICON 2 accent keys** (the six grey keys) and the **CEMCORP ^¨ key** and
  **ß/grave key** are dead keys: the key lights up, and the next letter
  typed arrives accented (see `icon-accents.js`). With Shift, a dead key gives
  the upper accent on its keycap (on the ß/grave key, ß itself).
- **Trackballs** can be dragged on every keyboard, drawn or photo.
- **CEMCORP CUR LOCK** is off at power-on. While lit, keypad 1, 2, 3, 5, 0 and
  . send ←, ↓, →, ↑, Insert and Delete; while unlit they send digits. Click
  the on-screen CUR LOCK key or press a real Scroll Lock to toggle it (the
  CEMCORP keyboard has no Num Lock, so a real Num Lock does nothing). A real
  keyboard's numeric keypad follows CUR LOCK too, whatever the PC's own Num
  Lock state. In DOS programs the keypad digits are sent as the main
  keyboard's, because DOS has a Num Lock of its own that starts off. All lock
  lights are dark while the machine is off.
- **CEMCORP É, Ç, «»** type é, ç and «. **HOME CLR** sends Home.

## Key identity

Each key's `data-key` name is its identity throughout the simulator. A real
keystroke is matched to an on-screen key by its physical position
(`event.code`) through `dataKeyForCode()`, so the keypad 1 and the main 1,
or the two Shift keys, are never confused. On the CEMCORP keyboard the
backslash key (bottom row) is `IntlBackslash`, lit by either PC backslash key,
and the ß/grave key beside Enter is `GraveEszett`.

In Input Test, clicking a key drawn on the ICON screen presses that key too:
it lights on the screen and on the simulated keyboard.

## Visual feedback

Pressed keys get the `active` class (`setKeyActive()`). Real keystrokes also
light the matching on-screen key (`highlightKey()`), and an armed dead key gets
`dead-pending`.
