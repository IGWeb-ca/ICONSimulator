# Deploying the ICON Simulator

The GitHub repository holds the simulator's source code only. A working
installation also needs files that are not in the repository.

## What goes on the web server

Upload the whole folder to any directory on the server. All paths are
relative to `icon-simulator.html`, so the folder can live anywhere
(for example `/apps/ICONSimulator/` or `/icon/`).

```
icon-simulator.html          entry page
*.js, *.css, *.png, *.webp   simulator (in the repository)
programs/                    menu programs (in the repository)
fonts/icon-*.bin             the ICON's own fonts       (not in the repository)
fonts/IBM_VGA_8x16.bin       optional IBM VGA font      (not in the repository)
js-dos/emulators/            js-dos 8 runtime           (not in the repository)
vice/x64.js                  VICE.js C64 runtime        (not in the repository)
qnx/icon-disk.json           ICON disk tree for the hidden QNX shell
                                                        (not in the repository; QNX.md)
icons/ui_icons.bin           House's icons             (not in the repository; HOUSE.md)
icons/editor_icons.bin       its notebook editor's icons (not in the repository; HOUSE.md)
software/                    period software, one folder per program
                                                        (not in the repository)
```

Without `js-dos/`, `vice/` or `software/`, the native programs (Input Test,
fgED) still work and the emulated ones show
an error message instead of starting. Without the IBM font file, the "IBM VGA"
display font option is disabled.

The ICON fonts are three files from `/fonts` on an ICON hard disk (QNX 2),
unchanged apart from their names: `standard` (`icon-standard.bin`, 2592 bytes),
`standard.dbl` (`icon-standard-dbl.bin`, 5152 bytes) and `dos_french`
(`icon-dos-french.bin`, 2592 bytes). Without them, the simulator uses its
built-in 8×16 font.

House (HOUSE.md) also uses two files from the same disk: `/icons/ui_icons`
as `icons/ui_icons.bin` (2220 bytes) and `/fonts/bold` as `fonts/icon-bold.bin`
(2592 bytes). Without them it draws labelled boxes and writes in the display
font. Upload them in binary mode, like the fonts. Its notebook editor uses
`icons/editor_icons.bin` (1900 bytes) and, for its "new font", `fonts/icon-italic.bin`
and `fonts/icon-venice.bin` (`/fonts/italic` and `/fonts/venice`, 2592 bytes each).

The js-dos runtime needs `emulators.js`, `wdosbox.js`, `wdosbox.wasm`,
`wlibzip.js` and `wlibzip.wasm`. The `wdosbox-x*` and `webrtcnet*` files are
only needed if a program is ever switched to the DOSBox-X backend or networking.

## Compression and caching

`.htaccess` asks an Apache or LiteSpeed server to compress the DOS emulator
(`wdosbox.wasm`, 1.46 MB, about 0.5 MB compressed) and lets browsers keep
everything in `js-dos/`, `vice/` and `software/` for a week. After replacing a
file in one of those folders, returning visitors may use the old one for up to
a week.

## Uploading

Transfer files in **binary** mode, for uploads *and* downloads. In
FileZilla: Edit → Settings → Transfers → FTP: File Types → Default transfer
type → Binary. FileZilla's default "Auto" mode treats files without an
extension (such as Math Blaster's ADD1–FRA5) and many text extensions as
ASCII and rewrites their line endings:

- an ASCII **upload** to a Linux server strips the CR from each DOS line
  ending (CR LF → LF), so Math Blaster shows garbled problems such as
  `=63 + 3 = 6`;
- an ASCII **download** of a file that already has DOS line endings adds
  another CR (CR LF → CR CR LF), so Math Blaster fails with
  "Error Loading the File / IBM ERROR CODE: 9".

A quick check: `software/math-blaster/ADD1` must be exactly 385 bytes
(346 means stripped, 423 means doubled).

## Server settings

- `.wasm` files must be served as `application/wasm` (Apache does this by
  default on current versions; otherwise add `AddType application/wasm .wasm`
  to `.htaccess`).
- The included `.htaccess` turns off directory listings.

## Keeping runtimes or software on another host

See "Where emulator files are loaded from" in `PROGRAMS.md`
(`window.ICON_CONFIG`). The other host must send CORS headers.
