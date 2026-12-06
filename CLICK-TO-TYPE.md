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
- **ICON 2 accent keys** (the six grey keys) and the **CEMCORP ^¨ key** are
  dead keys: the key lights up, and the next letter typed arrives accented
  (see `icon-accents.js`). Clicked keys have no Shift state yet, so only the
  lower accent on each keycap can be reached by clicking.
- **CEMCORP CUR LOCK** is lit at power-on. While lit, keypad 1, 2, 3, 5, 0 and
  . send ←, ↓, →, ↑, Insert and Delete; while unlit they send digits.
- **CEMCORP É, Ç, «»** type é, ç and «. **HOME CLR** sends Home.

## Visual feedback

Pressed keys get the `active` class. Real keystrokes also light the matching
on-screen key (`highlightKey()`), and an armed dead key gets `dead-pending`.
