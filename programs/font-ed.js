// font_ed: the QNX font editor (/util/font_ed), for 8 x 10 character sets.
//
// Started from the QNX shell (programs/qnx-shell.js). The screen is laid out
// as recorded in icon-emu (4.10.05): the table of the 256 characters, the two
// actual-size views, the drawing grid, the three menu boxes, the scratch pad
// and the message line. The menus' words and the prompts and messages are
// those in /util/font_ed. Measured from the recording: the menus' places and
// size, a press on the grid filling a square at once, the two views choosing
// the pen (the empty one clears), HELP doing nothing, the table's order
// (first hex digit across), a press on the table doing nothing, the moves
// bringing in a blank edge, and the last message staying on the line.
// Inferred: the rest of what each menu item does after its prompt.
//
// Coordinates are the ICON's 640 x 240; each ICON row is two canvas rows.

const FONT_ED_FG = '#FFFFFF';
const FONT_ED_BG = '#000000';

const FONT_ED_MENUS = {
	gen: { box: 30, items: ['do nothing', 'clear draw space', 'clear scratch pad', 'exit'] },
	file: {
		box: 80, items: ['do nothing', 'display a character', 'display next char', 'display prev char',
			'save this character', 'read font file', 'write font file']
	},
	alter: { box: 130, items: ['do nothing', 'move char up', 'move char down', 'move char left', 'move char right', 'reverse video'] }
};

// Font files kept on the server (the disk's own, see house-editor.js).
const FONT_ED_FILES = {
	'/fonts/standard': 'fonts/icon-standard.bin', '/fonts/bold': 'fonts/icon-bold.bin',
	'/fonts/italic': 'fonts/icon-italic.bin', '/fonts/venice': 'fonts/icon-venice.bin',
	'/fonts/dos_french': 'fonts/icon-dos-french.bin'
};

class FontEditorProgram extends Program {
	// options: fs (the QNX tree), cwd (a directory node), root (may write),
	// onExit (back to the shell).
	constructor(simulator, options = {}) {
		super(simulator);
		this.options = options;
		this.fs = options.fs;
		this.alive = true;
		this.fontBytes = null;                  // Uint8Array(2592) once read, or made by a save
		this.header = new Uint8Array(32);
		this.grid = Array.from({ length: 10 }, () => new Array(8).fill(0));   // [row][col], top row first
		this.showing = 0;                  // the character number last shown
		this.pen = 1;                      // 1 fills, 0 clears
		this.drawing = false;
		this.menu = null;                  // { name, x, y, w, items, line }
		this.prompt = null;                // { text, typed, then }
		this.message = '';
		this.pad = [];                     // scratch pad: { col, row, code }
		this.held = new Set();
		this.pointer = { x: 320, y: 120 };
		this.unsaved = false;              // changed since the font was written
	}

	get screenClicksAreAction() {
		return true;
	}

	// A new message brings back the console's cursor after it, until the
	// next ACTION press (seen on 4.10.05).
	get message() {
		return this.messageText || '';
	}

	set message(text) {
		this.messageText = text;
		this.cursorShown = true;
		this.cursorBelow = false;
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

	rect(x, y, w, h, color = FONT_ED_FG) {
		this.ctx.fillStyle = color;
		this.ctx.fillRect(x, y * 2, w, h * 2);
	}

	frame(x, y, w, h) {
		this.rect(x, y, w, 1);
		this.rect(x, y + h - 1, w, 1);
		this.rect(x, y, 1, h);
		this.rect(x + w - 1, y, 1, h);
	}

	// The letters sit one pixel further left in their cells than the
	// shell's do (measured).
	text(string, x, y, color = FONT_ED_FG) {
		this.simulator.font.drawText80(string, x - 1, y * 2, color);
	}

	inverse(string, x, y) {
		this.rect(x, y, string.length * 8, 10);
		this.text(string, x, y, FONT_ED_BG);
	}

	// The rows of a character (top first), each a byte with the leftmost
	// pixel in the high bit. The file keeps them bottom row first, the
	// leftmost pixel in the low bit.
	glyph(code) {
		const rows = [];
		for (let r = 0; r < 10; r++) {
			const byte = this.fontBytes ? this.fontBytes[32 + code * 10 + (9 - r)] : 0;
			let bits = 0;
			for (let c = 0; c < 8; c++) if (byte >> c & 1) bits |= 0x80 >> c;
			rows.push(bits);
		}
		return rows;
	}

	drawRows(rows, x, y, color) {
		this.ctx.fillStyle = color;
		rows.forEach((bits, r) => {
			for (let c = 0; c < 8; c++) if (bits & 0x80 >> c) this.ctx.fillRect(x + c, (y + r) * 2, 1, 2);
		});
	}

	gridRows() {
		return this.grid.map((row) => row.reduce((bits, on, c) => bits | (on ? 0x80 >> c : 0), 0));
	}

	render() {
		const ctx = this.ctx;
		ctx.fillStyle = FONT_ED_BG;
		ctx.fillRect(0, 0, 640, 480);
		this.renderTable();
		// The two actual-size views: white on black, black on white.
		this.frame(473, 19, 10, 12);
		this.rect(509, 19, 10, 12);
		const rows = this.gridRows();
		this.drawRows(rows, 474, 20, FONT_ED_FG);
		this.drawRows(rows, 510, 20, FONT_ED_BG);
		this.renderGrid();
		for (const [name, menu] of Object.entries(FONT_ED_MENUS)) {
			this.frame(570, menu.box, 60, 40);
			const words = { gen: 'GEN', file: 'FILE', alter: 'ALTER' }[name];
			this.text(words, 584, menu.box + 10);
			this.text('CMDS', 584, menu.box + 20);
		}
		// The scratch pad.
		this.frame(4, 180, 608, 32);
		this.inverse(' scratch pad ', 264, 180);
		for (const ch of this.pad) {
			// About 8 pixels right of the pointer's column (seen on 4.10.05).
			this.drawRows(this.glyph(ch.code), 16 + ch.col * 8, 190 + ch.row * 10, FONT_ED_FG);
		}
		// The message line, with the text cursor.
		let line = this.message;
		if (this.prompt) line = this.prompt.text + this.prompt.typed;
		this.text(line, 0, 220);
		// The console's cursor shows at first; after that, while typing.
		if (!this.menu && (this.prompt || this.cursorShown || !this.pressed)) {
			// After a font is written, it waits at the start of the next line.
			if (this.cursorBelow && !this.prompt) this.rect(0, 230, 8, 10);
			else this.rect(line.length * 8, 220, 8, 10);
		}
		// With a menu up, the pointer is not drawn (seen on 4.10.05).
		if (this.menu) this.renderMenu();
		else this.renderPointer();
	}

	renderTable() {
		const hex = '0123456789ABCDEF';
		for (let c = 0; c < 16; c++) this.text(hex[c], 32 + c * 24, 0);
		for (let r = 0; r < 16; r++) this.text(hex[r].toLowerCase(), 8, 10 + r * 10);
		this.rect(24, 9, 385, 1);
		this.rect(24, 169, 385, 1);
		for (let c = 0; c <= 16; c++) this.rect(24 + c * 24, 9, 1, 161);
		for (let r = 0; r < 16; r++) {
			for (let c = 0; c < 16; c++) {
				const x = 24 + c * 24;
				const y = 10 + r * 10;
				for (let d = 4; d <= 20; d += 4) this.rect(x + d, y + 9, 1, 1);
				// The first hex digit runs across, the second down: @ABC... down
				// column 4 (seen on 4.10.05).
				if (this.fontBytes) this.drawRows(this.glyph(c * 16 + r).slice(0, 9), x + 8, y, FONT_ED_FG);
			}
		}
	}

	renderGrid() {
		// A thick border, then 8 x 10 squares of 12 x 12. A square is
		// filled by turning its pixels over, so its lines show through it
		// in black (measured).
		this.rect(446, 48, 104, 2);
		this.rect(446, 170, 104, 2);
		this.rect(446, 48, 4, 124);
		this.rect(546, 48, 4, 124);
		for (let c = 1; c < 8; c++) this.rect(450 + c * 12, 50, 1, 120);
		// The dotted line under each row; it takes one pixel out of the
		// right border.
		for (let r = 0; r < 9; r++) {
			const y = 61 + r * 12;
			for (let x = 452; x <= 544; x += 4) this.rect(x, y, 1, 1);
			this.rect(546, y, 1, 1, FONT_ED_BG);
		}
		const ctx = this.ctx;
		ctx.save();
		ctx.globalCompositeOperation = 'difference';
		for (let r = 0; r < 10; r++) {
			for (let c = 0; c < 8; c++) if (this.grid[r][c]) this.rect(450 + c * 12, 50 + r * 12, 12, 12);
		}
		ctx.restore();
	}

	renderMenu() {
		const m = this.menu;
		this.rect(m.x, m.y, m.w, m.items.length * 10 + 8, FONT_ED_BG);
		this.frame(m.x, m.y, m.w, m.items.length * 10 + 8);
		m.items.forEach((item, i) => {
			const y = m.y + 4 + i * 10;
			const x = m.x + 8 + Math.floor((20 - item.length) / 2) * 8;
			if (i === m.line) {
				this.rect(m.x + 8, y, 160, 10);
				this.text(item, x, y, FONT_ED_BG);
			} else {
				this.text(item, x, y);
			}
		});
	}

	// A cross 40 wide and 20 high, drawn in the opposite colour (measured).
	renderPointer() {
		const ctx = this.ctx;
		const { x, y } = this.pointer;
		ctx.save();
		ctx.globalCompositeOperation = 'difference';
		ctx.fillStyle = FONT_ED_FG;
		ctx.fillRect(x - 20, y * 2, 40, 2);
		ctx.fillRect(x, (y - 9) * 2, 1, 18);
		ctx.fillRect(x, (y + 1) * 2, 1, 20);
		ctx.restore();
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
		// Control c does nothing (seen on 4.10.05); nor does HELP.
		if (event.ctrlKey) return;
		this.track();
		if (this.prompt) return this.typeInPrompt(key);
		if (key.length !== 1) return;
		this.typeInPad(key);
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
		// The last message stays on the line, menus or not (seen on 4.10.05).
		const box = Object.keys(FONT_ED_MENUS).find((name) => {
			const top = FONT_ED_MENUS[name].box;
			return x >= 570 && x < 630 && y >= top && y < top + 40;
		});
		if (box) return this.openMenu(box);
		// The views choose the pen.
		if (y >= 19 && y < 31 && x >= 473 && x < 483) this.pen = 0;
		else if (y >= 19 && y < 31 && x >= 509 && x < 519) this.pen = 1;
		else if (this.gridCell(x, y)) {
			this.drawing = true;
			this.drawAt(x, y);
		}
		// A press on the table does nothing (seen on 4.10.05).
	}

	release() {
		this.drawing = false;
		if (!this.menu) return;
		const m = this.menu;
		this.menu = null;
		if (m.line >= 0) this.choose(m.name, m.items[m.line]);
	}

	gridCell(x, y) {
		if (x < 450 || x >= 546 || y < 50 || y >= 170) return null;
		return { c: Math.floor((x - 450) / 12), r: Math.floor((y - 50) / 12) };
	}

	drawAt(x, y) {
		const cell = this.gridCell(x, y);
		if (cell) this.grid[cell.r][cell.c] = this.pen;
	}

	openMenu(name) {
		const items = FONT_ED_MENUS[name].items;
		const h = items.length * 10 + 8;
		// x as recorded; centred on the pointer (inferred from the three
		// recorded), and kept on the screen.
		// The top falls on a text line: floor((y - h/2 + 4) / 10) * 10 + 6
		// fits all six recorded (4.10.05).
		const top = Math.floor((this.pointer.y - Math.floor(h / 2) + 4) / 10) * 10 + 6;
		const y = Math.max(6, Math.min(236 - h, top));
		this.menu = { name, x: 448, y, w: 176, items, line: 0 };
	}

	menuLineAt(x, y) {
		const m = this.menu;
		const line = Math.floor((y - m.y - 4) / 10);
		return x >= m.x && x < m.x + m.w && line >= 0 && line < m.items.length ? line : -1;
	}

	typeInPad(key) {
		const { x, y } = this.pointer;
		if (x < 8 || x >= 608 || y < 191 || y >= 211) return;
		const col = Math.min(73, Math.floor((x - 8) / 8));
		const row = Math.floor((y - 191) / 10);
		const code = key.charCodeAt(0) & 0xFF;
		this.pad = this.pad.filter((ch) => ch.col !== col || ch.row !== row);
		this.pad.push({ col, row, code });
		// The pointer moves on, as a cursor would; at the edge it stays.
		if (col < 74) this.simulator.cursorX = x + 8;
	}

	ask(text, then) {
		this.prompt = { text, typed: '', then };
	}

	typeInPrompt(key) {
		const p = this.prompt;
		if (key === 'Enter') {
			// The question and the answer stay on the line until a message
			// takes their place (seen after write font file, 4.10.05).
			this.prompt = null;
			this.message = p.text + p.typed;
			p.then(p.typed);
		} else if (key === 'Backspace' || key === 'Rubout') {
			p.typed = p.typed.slice(0, -1);
		} else if (key.length === 1 && p.typed.length < 60) {
			p.typed += key;
		}
	}

	// ----- The menus --------------------------------------------------------

	choose(menu, item) {
		switch (item) {
		case 'clear draw space':
			this.grid.forEach((row) => row.fill(0));
			break;
		case 'clear scratch pad':
			this.pad = [];
			break;
		case 'exit':
			if (this.options.onExit) this.options.onExit();
			break;
		case 'display a character':
			this.ask('enter character number (in hex) to retrieve and edit ? ', (text) => {
				const n = this.hexNumber(text);
				if (n === null) this.message = 'invalid character number ' + text;
				else this.show(n);   // "zz" shows character 0 (seen on 4.10.05)
			});
			break;
		case 'display next char':
			if (this.showing >= 255) this.message = 'this is the last font';
			else this.show(this.showing + 1);
			break;
		case 'display prev char':
			if (this.showing <= 0) this.message = 'this is font 0 - there are none previous';
			else this.show(this.showing - 1);
			break;
		case 'save this character':
			this.ask('enter character number (in hex) in which to save displayed character? ', (text) => {
				const n = this.hexNumber(text);
				if (n === null) {
					this.message = 'invalid character number ' + text;
					return;
				}
				if (!this.fontBytes) this.fontBytes = new Uint8Array(32 + 2560);
				this.gridRows().forEach((bits, r) => {
					let byte = 0;
					for (let c = 0; c < 8; c++) if (bits & 0x80 >> c) byte |= 1 << c;
					this.fontBytes[32 + n * 10 + (9 - r)] = byte;
				});
				this.showing = n;
				this.unsaved = true;
				this.message = 'saved displayed character in number ' + n.toString(16);
			});
			break;
		case 'read font file':
			this.ask('enter filename to read from: ', (name) => this.readFont(name));
			break;
		case 'write font file':
			this.ask('enter filename to write to: ', (name) => this.writeFont(name));
			break;
		// A blank row or column comes in at the edge (seen on 4.10.05).
		case 'move char up':
			this.grid.shift();
			this.grid.push(new Array(8).fill(0));
			break;
		case 'move char down':
			this.grid.pop();
			this.grid.unshift(new Array(8).fill(0));
			break;
		case 'move char left':
			this.grid.forEach((row) => { row.shift(); row.push(0); });
			break;
		case 'move char right':
			this.grid.forEach((row) => { row.pop(); row.unshift(0); });
			break;
		case 'reverse video':
			this.grid.forEach((row) => row.forEach((on, c) => { row[c] = on ? 0 : 1; }));
			break;
		default:
			break;
		}
	}

	hexNumber(text) {
		// Read as scanf's %x would: no hex digits at all gives 0, as "zz"
		// shows character 0 (seen on 4.10.05). Past ff is taken as
		// invalid (inferred).
		const m = text.trim().match(/^[0-9a-fA-F]*/)[0];
		const n = m ? parseInt(m, 16) : 0;
		return n > 255 ? null : n;
	}

	show(n) {
		this.showing = n;
		this.glyph(n).forEach((bits, r) => {
			for (let c = 0; c < 8; c++) this.grid[r][c] = bits & 0x80 >> c ? 1 : 0;
		});
		this.message = 'showing character ' + n.toString(16);
	}

	async readFont(name) {
		if (!name) {
			this.message = 'cannot open null file';
			return;
		}
		const node = this.fs && this.fs.lookup(name, this.options.cwd || this.fs.root);
		let bytes = null;
		try {
			if (node && !node.isDir && FONT_ED_FILES[node.path]) {
				const response = await fetch(FONT_ED_FILES[node.path]);
				if (!response.ok) throw new Error(response.status);
				bytes = new Uint8Array(await response.arrayBuffer());
			} else if (node && !node.isDir && node.data && !node.partial) {
				bytes = Uint8Array.from(node.data, (ch) => ch.charCodeAt(0) & 0xFF);
			}
		} catch (error) {
			bytes = null;
		}
		if (!this.alive) return;
		if (!node || node.isDir || (!bytes && !node.data)) {
			this.message = 'cannot open ' + name;
			return;
		}
		if (!bytes || bytes.length !== 32 + 2560) {
			this.message = 'invalid font file ' + name;
			return;
		}
		this.fontBytes = bytes;
		this.header = bytes.slice(0, 32);
		this.unsaved = false;
		this.show(0);
	}

	writeFont(name) {
		if (!name) {
			this.message = "can't write to a null file";
			return;
		}
		const font = this.fontBytes || new Uint8Array(32 + 2560);
		const data = String.fromCharCode(...font);
		const shell = this.options.shell;
		const ok = shell && shell.writeFile(name, data, { err: () => {}, out: () => {} });
		if (!ok) {
			this.message = 'cannot open  ' + name;
			return;
		}
		shell.fs.keep();
		this.fontBytes = font;
		this.unsaved = false;
		this.cursorBelow = true;   // the question and name stay; the cursor goes below (seen on 4.10.05)
	}
}

window.FontEditorProgram = FontEditorProgram;
