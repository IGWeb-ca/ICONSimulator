// ied: the QNX icon editor (/util/ied), for the ICON's 40 x 20 icons.
//
// Started from the QNX shell (programs/qnx-shell.js). Laid out as recorded in
// icon-emu (4.10.05): three actual-size views at the top (normal, inverse,
// and XORed over a frame), the drawing space of 40 x 20 cells of 8 x 8, the
// ERASE and FILL boxes, the three menu boxes and the message line. The menus'
// words and the prompts and messages are those in /util/ied. Also recorded:
// nothing draws until FILL or ERASE is chosen, and nothing shows which one
// is; the active point shown as two XOR lines; "set active point" taking the
// next press in the grid (and the ones after, until FILL or ERASE); the
// moves bringing in a blank edge; a file read without any check that it is
// an icon; and letters, HELP and Control c doing nothing.
//
// An icon file is 148 bytes: a 48-byte header (byte 15 = 1, then width 40
// and height 20, then the active point's x and y, each 16 bits, low byte
// first), then 20 rows of 5 bytes, bottom row first, leftmost pixel in the
// lowest bit. The active point's y counts up from the bottom.
//
// Coordinates are the ICON's 640 x 240; each ICON row is two canvas rows.

const IED_FG = '#FFFFFF';
const IED_BG = '#000000';

const IED_MENUS = {
	gen: { box: 50, x: 448, w: 176, items: ['do nothing', 'clear screen', 'set active point', 'exit'] },
	file: { box: 100, x: 472, w: 152, items: ['do nothing', 'read in file', 'write to file'] },
	alter: { box: 150, x: 472, w: 152, items: ['do nothing', 'move icon up', 'move icon down', 'move icon left', 'move icon right', 'reverse video'] }
};

class IconEditorProgram extends Program {
	// The screen is drawn in white and black, then given the shell's colours
	// (set_colour; white on dark blue to begin with), as the ICON's two-colour
	// screen shows it.
	recolour() {
		const shell = this.options && this.options.shell;
		const fg = shell && shell.foreground ? shell.foreground : '#FFFFFF';
		const bg = this.blackout ? '#000000' : shell && shell.background ? shell.background : '#000000';
		if (fg.toUpperCase() === '#FFFFFF' && bg === '#000000') return;
		const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
		const [f, b] = [rgb(fg), rgb(bg)];
		const image = this.ctx.getImageData(0, 0, 640, 480);
		const d = image.data;
		for (let i = 0; i < d.length; i += 4) {
			const c = d[i] > 127 ? f : b;
			d[i] = c[0];
			d[i + 1] = c[1];
			d[i + 2] = c[2];
		}
		this.ctx.putImageData(image, 0, 0);
	}

	// options: fs (the QNX tree), cwd (a directory node), shell, onExit.
	constructor(simulator, options = {}) {
		super(simulator);
		this.options = options;
		this.fs = options.fs;
		this.alive = true;
		this.cells = Array.from({ length: 20 }, () => new Array(40).fill(0));   // [row][col], top row first
		this.active = { x: 20, y: 10 };    // y counts up from the bottom row
		this.leftover = [];                // line pixels left on the screen
		this.outsideShown = true;          // the lines' parts outside the grid
		this.overMessage = null;           // line pixels drawn over the message
		this.mode = null;                  // 'fill', 'erase', 'active' or null (nothing draws)
		this.drawing = false;
		this.menu = null;
		this.prompt = null;
		this.message = '';
		this.held = new Set();
		this.pointer = { x: 319, y: 120 };
		// The cross starts in the middle, a pixel left of 320 (as recorded).
		simulator.cursorX = 319;
		simulator.cursorY = 240;
	}

	get screenClicksAreAction() {
		return true;
	}

	// A new message brings back the console's cursor after it, until the
	// next ACTION press (as font_ed, seen on 4.10.05).
	get message() {
		return this.messageText || '';
	}

	set message(text) {
		this.messageText = text;
		this.overMessage = null;    // a new message covers the lines again
		this.cursorShown = true;
		this.cursorX = null;
	}

	start() {
		this.loop();
	}

	stop() {
		this.alive = false;
		if (this.raf) cancelAnimationFrame(this.raf);
	}

	loop() {
		if (!this.alive) return;
		this.track();
		this.render();
		this.recolour();
		this.raf = requestAnimationFrame(() => this.loop());
	}

	track() {
		const sim = this.simulator;
		const x = Math.max(0, Math.min(639, Math.round(sim.cursorX)));
		const y = Math.max(0, Math.min(239, Math.floor(sim.cursorY / 2)));
		if (x === this.pointer.x && y === this.pointer.y) return;
		this.pointer = { x, y };
		if (this.menu) this.menu.line = this.menuLineAt(x, y);
		if (this.drawing) this.drawAt(x, y);
	}

	// ----- Drawing ---------------------------------------------------------

	rect(x, y, w, h, color = IED_FG) {
		this.ctx.fillStyle = color;
		this.ctx.fillRect(x, y * 2, w, h * 2);
	}

	frame(x, y, w, h) {
		this.rect(x, y, w, 1);
		this.rect(x, y + h - 1, w, 1);
		this.rect(x, y, 1, h);
		this.rect(x + w - 1, y, 1, h);
	}

	// As in font_ed, the letters sit one pixel left in their cells.
	// Text as the console draws it, with _ two rows higher than the font's
	// (as recorded).
	text(string, x, y, color = IED_FG) {
		if (string.includes('_')) {
			[...string].forEach((ch, i) => this.simulator.font.drawText80(ch, x - 1 + i * 8, (y - (ch === '_' ? 2 : 0)) * 2, color));
			return;
		}
		this.simulator.font.drawText80(string, x - 1, y * 2, color);
	}

	xor(draw) {
		const ctx = this.ctx;
		ctx.save();
		ctx.globalCompositeOperation = 'difference';
		draw();
		ctx.restore();
	}

	drawIcon(x, y, color) {
		this.ctx.fillStyle = color;
		this.cells.forEach((row, r) => row.forEach((on, c) => {
			if (on) this.ctx.fillRect(x + c, (y + r) * 2, 1, 2);
		}));
	}

	render() {
		const ctx = this.ctx;
		ctx.fillStyle = IED_BG;
		ctx.fillRect(0, 0, 640, 480);
		// The three views: normal, inverse, and over a frame (XOR).
		this.frame(79, 9, 42, 22);
		this.drawIcon(80, 10, IED_FG);
		this.rect(199, 9, 42, 22);
		this.drawIcon(200, 10, IED_BG);
		this.frame(319, 9, 42, 22);
		this.frame(322, 11, 36, 18);
		this.xor(() => this.drawIcon(320, 10, IED_FG));
		// The drawing space.
		this.rect(156, 48, 328, 2);
		this.rect(156, 210, 328, 2);
		this.rect(156, 48, 4, 164);
		this.rect(480, 48, 4, 164);
		this.cells.forEach((row, r) => row.forEach((on, c) => {
			if (on) this.rect(160 + c * 8, 50 + r * 8, 8, 8);
		}));
		// ERASE and FILL, their letters one under another.
		this.frame(100, 70, 40, 120);
		[...'ERASE'].forEach((ch, i) => this.text(ch, 120, 100 + i * 10));
		this.frame(500, 70, 40, 120);
		[...'FILL'].forEach((ch, i) => this.text(ch, 512, 100 + i * 10));
		for (const [name, menu] of Object.entries(IED_MENUS)) {
			this.frame(560, menu.box, 60, 40);
			this.text({ gen: 'GEN', file: 'FILE', alter: 'ALTER' }[name], 568, menu.box + 10);
			this.text('CMDS', 568, menu.box + 20);
		}
		// The active point: two lines across the space, turned over, over the
		// boxes too. Their parts outside the grid go and come back with each
		// "clear screen", which draws them again (as recorded).
		const inGrid = ([x, y]) => x >= 160 && x < 480 && y >= 50 && y < 210;
		this.xor(() => {
			for (const p of this.activeLines()) if (this.outsideShown || inGrid(p)) this.rect(p[0], p[1], 1, 1);
			for (const [x, y] of this.leftover) this.rect(x, y, 1, 1);
		});
		// The message line, with the console's cursor; it covers whatever was
		// drawn there, until a "clear screen" draws the lines over it.
		this.rect(0, 220, 640, 20, IED_BG);
		let line = this.message;
		if (this.prompt) line = this.prompt.text + this.prompt.typed;
		this.text(line, 0, 220);
		if (!this.menu && (this.prompt || this.cursorShown || !this.pressed)) {
			const x = !this.prompt && this.cursorX !== null ? this.cursorX : line.length * 8;
			this.rect(x, 220, 8, 10);
		}
		if (this.overMessage) this.xor(() => { for (const [x, y] of this.overMessage) this.rect(x, y, 1, 1); });
		if (this.menu) this.renderMenu();
		else if (!this.prompt) this.renderPointer();   // none while a name is typed (as recorded)
	}

	renderMenu() {
		const m = this.menu;
		const h = m.items.length * 10 + 8;
		const barX = m.x + 8;
		const barW = m.w - 16;
		this.rect(m.x, m.y, m.w, h, IED_BG);
		this.frame(m.x, m.y, m.w, h);
		m.items.forEach((item, i) => {
			const y = m.y + 4 + i * 10;
			const x = barX + Math.floor((barW / 8 - item.length) / 2) * 8;
			if (i === m.line) {
				this.rect(barX, y, barW, 10);
				this.text(item, x, y, IED_BG);
			} else {
				this.text(item, x, y);
			}
		});
	}

	// A cross 40 wide and 20 high, drawn in the opposite colour (measured).
	renderPointer() {
		const { x, y } = this.pointer;
		this.xor(() => {
			this.ctx.fillStyle = IED_FG;
			this.ctx.fillRect(x - 20, y * 2, 40, 2);
			this.ctx.fillRect(x, (y - 9) * 2, 1, 18);
			this.ctx.fillRect(x, (y + 1) * 2, 1, 20);
		});
	}

	// ----- Input -----------------------------------------------------------

	isAction(event) {
		const id = event.physicalKey || this.simulator.dataKeyForCode(event.code);
		return id === 'ActionL' || id === 'ActionR' || event.key === 'ActionL' || event.key === 'ActionR';
	}

	handleInput(event) {
		if (!this.alive) return;
		if (this.isAction(event)) {
			event.preventDefault?.();
			const id = event.physicalKey || this.simulator.dataKeyForCode(event.code) || event.key;
			if (event.repeat || this.held.has(id)) return;
			this.held.add(id);
			if (this.held.size === 1) this.press();
			return;
		}
		const key = event.key || '';
		if (key.length === 1 || key === 'Enter' || key === 'Backspace') event.preventDefault?.();
		this.track();
		// Control c at a filename ends ied (seen on 4.10.05; the real one
		// leaves the picture on the screen under the shell's prompt, this
		// one clears it). Elsewhere it, HELP and letters do nothing.
		if (event.ctrlKey) {
			if (this.prompt && /^c$/i.test(key)) this.exit();
			return;
		}
		if (this.prompt) this.typeInPrompt(key);
	}

	handleRelease(event) {
		if (!this.isAction(event)) return;
		const id = event.physicalKey || this.simulator.dataKeyForCode(event.code) || event.key;
		if (!this.held.delete(id) || this.held.size) return;
		this.release();
	}

	press() {
		this.track();
		this.pressed = true;
		this.cursorShown = false;
		const { x, y } = this.pointer;
		if (this.prompt) return;
		const box = Object.keys(IED_MENUS).find((name) => {
			const top = IED_MENUS[name].box;
			return x >= 560 && x < 620 && y >= top && y < top + 40;
		});
		if (box) return this.openMenu(box);
		if (y >= 70 && y < 190 && x >= 100 && x < 140) this.mode = 'erase';
		else if (y >= 70 && y < 190 && x >= 500 && x < 540) this.mode = 'fill';
		else if (this.cellAt(x, y)) {
			this.drawing = true;
			this.drawAt(x, y);
		}
	}

	release() {
		this.drawing = false;
		if (!this.menu) return;
		const m = this.menu;
		this.menu = null;
		if (m.line >= 0) this.choose(m.items[m.line]);
	}

	cellAt(x, y) {
		if (x < 160 || x >= 480 || y < 50 || y >= 210) return null;
		return { c: Math.floor((x - 160) / 8), r: Math.floor((y - 50) / 8) };
	}

	drawAt(x, y) {
		const cell = this.cellAt(x, y);
		if (!cell || !this.mode) return;
		if (this.mode === 'active') this.active = { x: cell.c, y: 19 - cell.r };
		else this.cells[cell.r][cell.c] = this.mode === 'fill' ? 1 : 0;
	}

	openMenu(name) {
		const menu = IED_MENUS[name];
		const h = menu.items.length * 10 + 8;
		// The top falls on a text line, as in font_ed (seen on 4.10.05).
		const top = Math.floor((this.pointer.y - Math.floor(h / 2) + 4) / 10) * 10 + 6;
		const y = Math.max(6, Math.min(236 - h, top));
		this.menu = { name, x: menu.x, y, w: menu.w, items: menu.items, line: 0 };
	}

	menuLineAt(x, y) {
		const m = this.menu;
		const line = Math.floor((y - m.y - 4) / 10);
		return x >= m.x && x < m.x + m.w && line >= 0 && line < m.items.length ? line : -1;
	}

	ask(text, then) {
		this.prompt = { text, typed: '', then };
	}

	typeInPrompt(key) {
		const p = this.prompt;
		if (key === 'Enter') {
			this.prompt = null;
			this.message = p.text + p.typed;
			p.then(p.typed);
		} else if (key === 'Backspace' || key === 'Rubout') {
			p.typed = p.typed.slice(0, -1);
		} else if (key.length === 1 && p.typed.length < 60) {
			p.typed += key;
		}
	}

	exit() {
		if (this.options.onExit) this.options.onExit();
	}

	// ----- The menus --------------------------------------------------------

	choose(item) {
		const blank = () => new Array(40).fill(0);
		switch (item) {
		case 'clear screen':
			// The active point and the message stay (seen on 4.10.05).
			this.cells.forEach((row) => row.fill(0));
			this.outsideShown = !this.outsideShown;
			this.overMessage = this.overMessage ? null : this.activeLines().filter(([, y]) => y >= 220);
			break;
		case 'set active point':
			this.mode = 'active';
			break;
		case 'exit':
			this.exit();
			break;
		case 'read in file':
			this.ask('enter filename: ', (name) => this.readIcon(name));
			break;
		case 'write to file':
			this.ask('enter filename: ', (name) => this.writeIcon(name));
			break;
		// A blank row or column comes in; the active point stays (seen on 4.10.05).
		case 'move icon up':
			this.cells.shift();
			this.cells.push(blank());
			break;
		case 'move icon down':
			this.cells.pop();
			this.cells.unshift(blank());
			break;
		case 'move icon left':
			this.cells.forEach((row) => { row.shift(); row.push(0); });
			break;
		case 'move icon right':
			this.cells.forEach((row) => { row.pop(); row.unshift(0); });
			break;
		case 'reverse video':
			this.cells.forEach((row) => row.forEach((on, c) => { row[c] = on ? 0 : 1; }));
			break;
		default:
			break;
		}
	}

	// The pixels of the active point's lines. The real one works their
	// places out in 16 bits and puts them in screen memory (80 bytes a row)
	// in 16 bits as well, so an active point far off the grid (read from a
	// file that is not an icon) shows its lines elsewhere on the screen, or
	// not at all (measured on 4.10.05).
	activeLines() {
		const X = 164 + this.active.x * 8 & 0xFFFF;
		const Y = 205 - this.active.y * 8 & 0xFFFF;
		const out = [];
		const put = (px, py) => {
			const at = py * 80 + (px >> 3) & 0xFFFF;
			if (at < 240 * 80) out.push([(at % 80) * 8 + (px & 7), Math.floor(at / 80)]);
		};
		for (let py = 50; py < 210; py++) put(X, py);
		for (let px = 160; px < 480; px++) put(px, Y);
		return out;
	}

	// Any file is read as an icon, as the real one does (seen on 4.10.05):
	// a short one is taken as zeros past its end, and a directory gives its
	// own bytes on the disk. The old lines' parts outside the grid stay on
	// the screen (as recorded).
	readIcon(name) {
		const node = name && this.fs && this.fs.lookup(name, this.options.cwd || this.fs.root);
		if (!node) {
			this.message = 'cannot open ' + name;
			return;
		}
		const inGrid = ([x, y]) => x >= 160 && x < 480 && y >= 50 && y < 210;
		if (this.outsideShown) this.leftover = this.leftover.concat(this.activeLines().filter((p) => !inGrid(p)));
		this.outsideShown = true;
		const data = node.isDir ? (node.raw || '') : (node.data || '');
		const byte = (i) => i < data.length ? data.charCodeAt(i) & 0xFF : 0;
		this.cells = Array.from({ length: 20 }, (_, r) => Array.from({ length: 40 }, (_, c) =>
			byte(48 + (19 - r) * 5 + (c >> 3)) >> (c & 7) & 1));
		const word = (i) => {
			const v = byte(i) | byte(i + 1) << 8;
			return v >= 0x8000 ? v - 0x10000 : v;
		};
		this.active = { x: word(20), y: word(22) };
		this.message = 'editing file: ' + name;
	}

	writeIcon(name) {
		const shell = this.options.shell;
		const bytes = new Uint8Array(148);
		bytes[15] = 1;
		bytes[16] = 40;
		bytes[18] = 20;
		bytes[20] = this.active.x & 0xFF;
		bytes[21] = this.active.x >> 8 & 0xFF;
		bytes[22] = this.active.y & 0xFF;
		bytes[23] = this.active.y >> 8 & 0xFF;
		this.cells.forEach((row, r) => row.forEach((on, c) => {
			if (on) bytes[48 + (19 - r) * 5 + (c >> 3)] |= 1 << (c & 7);
		}));
		const ok = name && shell && shell.writeFile(name, String.fromCharCode(...bytes), { err: () => {}, out: () => {} });
		if (!ok) {
			this.message = 'cannot open  ' + name;
			return;
		}
		shell.fs.keep();
		// The line is cleared, and the cursor waits one place in (seen on 4.10.05).
		this.message = '';
		this.cursorX = 8;
	}
}

window.IconEditorProgram = IconEditorProgram;
