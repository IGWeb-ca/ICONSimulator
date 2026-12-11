// Input Test
// Shows a full keymap for whichever system is active (ICON 2 or CEMCORP),
// highlighting each key (inverted colors) for as long as it's held down,
// plus a mouse pointer controllable by the real mouse or the trackball.
//
// Layouts below are simplified, purpose-built grids for on-screen legibility
// (not the pixel-precise photo-overlay hitbox data used elsewhere). Each
// key's "match" value is the data-key name of the matching key on the
// simulated keyboard: its physical identity. A press lights exactly the key
// that was pressed (keypad 1 and main 1 are different keys), whether it came
// from the real keyboard, the simulated keyboard, or a click on this screen.
// Clicking a key here presses it, just like clicking the simulated keyboard.
//
// Cursor sprite: approximated from the era's typical angled-arrow pointer
// style (solid dark fill, light outline) since exact pixel shape couldn't
// be reliably extracted from the reference photos -- happy to adjust with
// feedback.

const ICON2_KEY_LAYOUT = [
    [
        {label:'Action', match:'ActionL', units:1.5}, {label:'F1', match:'F1'}, {label:'F2', match:'F2'},
        {label:'F3', match:'F3'}, {label:'F4', match:'F4'}, {label:'F5', match:'F5'}, {label:'F6', match:'F6'},
        {label:'F7', match:'F7'}, {label:'F8', match:'F8'}, {label:'F9', match:'F9'}, {label:'F10', match:'F10'},
        {label:'F11', match:'F11'}, {label:'F12', match:'F12'}, {label:'Action', match:'ActionR', units:1.5},
    ],
    [
        {label:'`', match:'`'}, {label:'1', match:'1'}, {label:'2', match:'2'}, {label:'3', match:'3'},
        {label:'4', match:'4'}, {label:'5', match:'5'}, {label:'6', match:'6'}, {label:'7', match:'7'},
        {label:'8', match:'8'}, {label:'9', match:'9'}, {label:'0', match:'0'}, {label:'-', match:'-'},
        {label:'=', match:'='}, {label:'Bksp', match:'Backspace', units:1.6},
        {label:'Ced', match:'DeadKey1'}, {label:'Cir', match:'DeadKey2'}, {label:'Til', match:'DeadKey3'},
        {label:'Scrl', match:'ScrollLock'}, {label:'Num', match:'NumLock'}, {label:'/', match:'NumpadDivide'},
        {label:'*', match:'NumpadMultiply'}, {label:'-', match:'NumpadSubtract'},
    ],
    [
        {label:'Tab', match:'Tab', units:1.4}, {label:'Q', match:'q'}, {label:'W', match:'w'}, {label:'E', match:'e'},
        {label:'R', match:'r'}, {label:'T', match:'t'}, {label:'Y', match:'y'}, {label:'U', match:'u'},
        {label:'I', match:'i'}, {label:'O', match:'o'}, {label:'P', match:'p'}, {label:'[', match:'['},
        {label:']', match:']'}, {label:'\\', match:'\\'}, {label:'Acu', match:'DeadKey4'}, {label:'Grv', match:'DeadKey5'}, {label:'Dia', match:'DeadKey6'},
        {label:'PrSc', match:'PrintScreen'},
        {label:'7', match:'Numpad7'}, {label:'8', match:'Numpad8'}, {label:'9', match:'Numpad9'}, {label:'+', match:'NumpadAdd'},
    ],
    [
        {label:'Ctrl', match:'ControlLeft', units:1.5}, {label:'A', match:'a'}, {label:'S', match:'s'},
        {label:'D', match:'d'}, {label:'F', match:'f'}, {label:'G', match:'g'}, {label:'H', match:'h'},
        {label:'J', match:'j'}, {label:'K', match:'k'}, {label:'L', match:'l'}, {label:';', match:';'},
        {label:"'", match:"'"}, {label:'Enter', match:'Enter', units:1.6}, {label:'Help', match:'Help'},
        {label:'Esc', match:'Escape'}, {label:'4', match:'Numpad4'}, {label:'5', match:'Numpad5'}, {label:'6', match:'Numpad6'},
    ],
    [
        {label:'Shift', match:'ShiftLeft', units:1.8}, {label:'Z', match:'z'}, {label:'X', match:'x'},
        {label:'C', match:'c'}, {label:'V', match:'v'}, {label:'B', match:'b'}, {label:'N', match:'n'},
        {label:'M', match:'m'}, {label:',', match:','}, {label:'.', match:'.'}, {label:'/', match:'/'},
        {label:'Shift', match:'ShiftRight', units:1.8}, {label:'▲', match:'ArrowUp'},
        {label:'1', match:'Numpad1'}, {label:'2', match:'Numpad2'}, {label:'3', match:'Numpad3'}, {label:'Enter', match:'NumpadEnter'},
    ],
    [
        {label:'Pause', match:'Pause', units:1.3}, {label:'Alt', match:'AltLeft'},
        {label:'Space', match:'Space', units:5}, {label:'Caps', match:'CapsLock'},
        {label:'Rubout', match:'Rubout', units:1.5}, {label:'◄', match:'ArrowLeft'},
        {label:'▼', match:'ArrowDown'}, {label:'►', match:'ArrowRight'},
        {label:'0', match:'Numpad0', units:1.6}, {label:'.', match:'NumpadDecimal'},
    ],
];

const CEMCORP_KEY_LAYOUT = [
    [
        {label:'Actn', match:'ActionL'}, {label:'', match:''}, {label:'F1', match:'F1'}, {label:'F2', match:'F2'},
        {label:'F3', match:'F3'}, {label:'F4', match:'F4'}, {label:'F5', match:'F5'}, {label:'F6', match:'F6'},
        {label:'F7', match:'F7'}, {label:'F8', match:'F8'}, {label:'F9', match:'F9'}, {label:'F10', match:'F10'},
        {label:'', match:''}, {label:'Actn', match:'ActionR'},
    ],
    [
        {label:'Esc', match:'Escape'}, {label:'1', match:'1'}, {label:'2', match:'2'}, {label:'3', match:'3'},
        {label:'4', match:'4'}, {label:'5', match:'5'}, {label:'6', match:'6'}, {label:'7', match:'7'},
        {label:'8', match:'8'}, {label:'9', match:'9'}, {label:'0', match:'0'}, {label:'-', match:'-'},
        {label:'=', match:'='}, {label:'`', match:'`'}, {label:'Bksp', match:'Backspace', units:1.5},
        {label:'Rst', match:'Reset'}, {label:'Home', match:'HomeClr'}, {label:'+', match:'NumpadAdd'},
        {label:'\u00d7', match:'NumpadMultiply'}, {label:'\u00f7', match:'NumpadDivide'},
    ],
    [
        {label:'Tab', match:'Tab', units:1.4}, {label:'Q', match:'q'}, {label:'W', match:'w'}, {label:'E', match:'e'},
        {label:'R', match:'r'}, {label:'T', match:'t'}, {label:'Y', match:'y'}, {label:'U', match:'u'},
        {label:'I', match:'i'}, {label:'O', match:'o'}, {label:'P', match:'p'}, {label:'\u00c9', match:'EAcute'},
        {label:'\u00c7', match:'CCedilla'}, {label:'^', match:'CircumflexDiaeresis'}, {label:'[', match:'['},
        {label:']', match:']'}, {label:'7', match:'Numpad7'}, {label:'8', match:'Numpad8'},
        {label:'9', match:'Numpad9'}, {label:'-', match:'NumpadSubtract'},
    ],
    [
        {label:'Ctrl', match:'ControlLeft', units:1.5}, {label:'A', match:'a'}, {label:'S', match:'s'},
        {label:'D', match:'d'}, {label:'F', match:'f'}, {label:'G', match:'g'}, {label:'H', match:'h'},
        {label:'J', match:'j'}, {label:'K', match:'k'}, {label:'L', match:'l'}, {label:';', match:';'},
        {label:"'", match:"'"}, {label:'Enter', match:'Enter', units:1.5}, {label:'ß', match:'GraveEszett'},
        {label:'Cur', match:'NumLock'}, {label:'4', match:'Numpad4'}, {label:'5', match:'Numpad5'},
        {label:'6', match:'Numpad6'}, {label:',', match:'NumpadComma'},
    ],
    [
        {label:'Shift', match:'ShiftLeft', units:1.7}, {label:'Z', match:'z'}, {label:'X', match:'x'},
        {label:'C', match:'c'}, {label:'V', match:'v'}, {label:'B', match:'b'}, {label:'N', match:'n'},
        {label:'M', match:'m'}, {label:',', match:','}, {label:'.', match:'.'}, {label:'/', match:'/'},
        {label:'Shift', match:'ShiftRight', units:1.7}, {label:'\u00ab\u00bb', match:'GuillemetsAngled'},
        {label:'Help', match:'Help'}, {label:'1', match:'Numpad1'}, {label:'2', match:'Numpad2'},
        {label:'3', match:'Numpad3'}, {label:'Enter', match:'NumpadEnter'},
    ],
    [
        {label:'Pause', match:'Pause', units:1.3}, {label:'Cap', match:'CapsLock'},
        {label:'Space', match:'Space', units:4.5}, {label:'', match:''},
        {label:'Rbot', match:'Rubout', units:1.3}, {label:'\\', match:'IntlBackslash'},
        {label:'0', match:'Numpad0', units:1.5}, {label:'.', match:'NumpadDecimal'},
    ],
];

class InputTestProgram extends Program {
    constructor(simulator) {
        super(simulator);
        this.pressed = new Set();       // data-key names of keys currently held
        this.keyRects = [];             // populated each draw() for hit-testing
        this.animFrame = null;
        this.typed = '';                // last characters typed (shows composed accents)
        this.clickedKeys = new Map();   // pointerId -> data-key pressed by clicking this screen

        // Pointer sprites (hand-drawn assets). White is the default; black
        // is loaded too so switching styles later is just a property change.
        this.pointerStyle = 'white';
        this.pointerImages = {};
        this.pointerImages.white = new Image();
        this.pointerImages.white.src = 'icon-pointer-white.png';
        this.pointerImages.black = new Image();
        this.pointerImages.black.src = 'icon-pointer-black.png';

        this.boundPointerDown = (e) => this.onPointerDown(e);
        this.boundPointerUp = (e) => this.onPointerUp(e);
    }

    start() {
        super.start();
        this.layout = (this.simulator.bootStyle === 'iconix') ? ICON2_KEY_LAYOUT : CEMCORP_KEY_LAYOUT;
        this.canvas.addEventListener('pointerdown', this.boundPointerDown);
        window.addEventListener('pointerup', this.boundPointerUp);
        window.addEventListener('pointercancel', this.boundPointerUp);
        this.draw();
        this.loop();
    }

    stop() {
        if (this.animFrame) {
            cancelAnimationFrame(this.animFrame);
            this.animFrame = null;
        }
        this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
        window.removeEventListener('pointerup', this.boundPointerUp);
        window.removeEventListener('pointercancel', this.boundPointerUp);
        // Release anything still held down by a click on this screen.
        for (const dataKey of this.clickedKeys.values()) {
            this.simulator.setKeyActive(dataKey, false);
            this.simulator.handleKeyRelease(dataKey);
        }
        this.clickedKeys.clear();
    }

    loop() {
        this.draw();
        this.animFrame = requestAnimationFrame(() => this.loop());
    }

    // The physical key an event came from, as a data-key name.
    physicalKeyOf(event) {
        if (event.physicalKey) return event.physicalKey;          // on-screen click
        return this.simulator.dataKeyForCode(event.code);         // real keyboard
    }

    handleInput(event) {
        if (this.exitRequested(event)) {
			this.simulator.programManager.stop();
			return;
		}
        // Keep Tab, Space, "/" and the like from also driving the browser,
        // but leave its Ctrl shortcuts alone.
        if (!event.ctrlKey && !event.metaKey) event.preventDefault?.();
        const id = this.physicalKeyOf(event);
        if (id) this.pressed.add(id);
        // Typed-text readout.
        if (event.key === 'Backspace') {
            this.typed = this.typed.slice(0, -1);
        } else if (typeof event.key === 'string' && event.key.length === 1 &&
                   !event.ctrlKey && !event.altKey && !event.metaKey) {
            this.typed = (this.typed + event.key).slice(-30);
        }
    }

    handleRelease(event) {
        const id = this.physicalKeyOf(event);
        if (id) this.pressed.delete(id);
    }

    // Clicking a key drawn on this screen presses that key: it lights here
    // and on the simulated keyboard, and the keystroke goes through the
    // simulator exactly as a click on the simulated keyboard would.
    onPointerDown(e) {
        if (this.clickedKeys.has(e.pointerId)) return;
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (this.canvas.width / rect.width);
        const y = (e.clientY - rect.top) * (this.canvas.height / rect.height);
        const hit = this.keyRects.find(r =>
            x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
        if (!hit || !hit.key.match) return;
        e.preventDefault();
        const dataKey = hit.key.match;
        this.clickedKeys.set(e.pointerId, dataKey);
        this.simulator.setKeyActive(dataKey, true);
        this.simulator.handleKeyPress(dataKey);
    }

    onPointerUp(e) {
        const dataKey = this.clickedKeys.get(e.pointerId);
        if (!dataKey) return;
        this.clickedKeys.delete(e.pointerId);
        this.simulator.setKeyActive(dataKey, false);
        this.simulator.handleKeyRelease(dataKey);
    }

    // Name of the accent armed by an on-screen dead key, or '' if none pending.
    pendingAccentName() {
        const c = this.simulator.accentComposer;
        if (!c || !c.pending) return '';
        if (typeof ICON_ACCENT_NAMES === 'undefined') return c.pending;
        const hit = Object.entries(ICON_ACCENT_NAMES).find(([, v]) => v.letter === c.pending);
        return hit ? hit[0] : c.pending;
    }

    draw() {
        this.clearScreen();

        const isIconix = this.simulator.bootStyle === 'iconix';
        const bg = '#000000';
        const fg = isIconix ? '#FFFFFF' : '#00FFFF';
        this.ctx.fillStyle = bg;
        this.ctx.fillRect(0, 0, 640, 480);

        this.drawText('INPUT TEST - press any key or click a key below', 8, 0, fg, 8);
        this.drawText('Ctrl-C to exit', 8, 20, fg, 8);
        this.drawText('Typed: ' + this.typed, 200, 20, fg, 8);
        const pending = this.pendingAccentName();
        if (pending) {
            this.drawText('Accent pending: ' + pending, 400, 0, fg, 8);
        }

        const top = 42;
        const bottom = 470;
        const left = 8;
        const right = 632;
        const rows = this.layout.length;
        const rowHeight = (bottom - top) / rows;

        this.keyRects = [];

        this.layout.forEach((row, rowIndex) => {
            const totalUnits = row.reduce((sum, k) => sum + (k.units || 1), 0);
            const rowWidth = right - left;
            let x = left;
            const y = top + rowIndex * rowHeight;

            row.forEach(key => {
                const w = (key.units || 1) / totalUnits * rowWidth;
                const isPressed = !!key.match && this.pressed.has(key.match);
                const boxColor = isPressed ? fg : bg;
                const textColor = isPressed ? bg : fg;

                this.ctx.strokeStyle = fg;
                this.ctx.lineWidth = 1;
                if (isPressed) {
                    this.ctx.fillStyle = boxColor;
                    this.ctx.fillRect(x + 1, y + 1, w - 2, rowHeight - 2);
                }
                this.ctx.strokeRect(x + 1, y + 1, w - 2, rowHeight - 2);

                if (key.label) {
                    // Whole pixels keep the bitmap font sharp.
                    const textX = Math.round(x + Math.max(2, (w - key.label.length * 8) / 2));
                    const textY = Math.round(y + (rowHeight - TEXT_CELL_HEIGHT) / 2);
                    this.drawText(key.label, textX, textY, textColor, 8);
                }

                this.keyRects.push({x, y, w, h: rowHeight, key});
                x += w;
            });
        });

        this.drawPointer();
    }

    drawPointer() {
        const x = this.simulator.cursorX;
        const y = this.simulator.cursorY;
        const ctx = this.ctx;
        const img = this.pointerImages[this.pointerStyle];

        // Tip (hotspot) sits exactly at (x, y); the hand-drawn asset is
        // 20x20 with the tip at its top-left corner, so it draws starting
        // right at the cursor position with no offset needed.
        if (img && img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, x, y, 20, 20);
        }
    }
}

window.ICON_PROGRAMS = window.ICON_PROGRAMS || {};
window.ICON_PROGRAMS[1] = InputTestProgram;
