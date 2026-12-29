// The notebook editor of House (re-creation)
//
// On the ICON, House opened a notebook in /util/edit, a full-screen editor with
// its own window manager (system software 4.10.05, October 1991). This follows
// the behaviour recorded by running that editor in icon-emu (December 2026);
// HOUSE.md says what is confirmed, inferred and invented.
//
// There is no text cursor: the pointer is the cursor. Typing goes in where the
// pointer is and the pointer moves along. Holding ACTION and rolling highlights
// text, the icons act on the highlighted text, and typing with the pointer over
// an icon, the name or the line counter opens a box for that item.
//
// The pictures (icons/editor_icons.bin) and the help screens (/help/editor in
// qnx/icon-disk.json) are period material and not in the repository. Without
// them the editor draws labelled boxes and says there is no help.
//
// HouseEditor draws through its HouseProgram (programs/house.js), in ICON
// pixels, 640 x 240. Text is kept as lines { t, u }: the characters, and a
// string of the same length with '1' under each underlined character.

const EDITOR_ICON_FILE = 'icons/editor_icons.bin';
// 100-byte pictures, in the order they are built into /sys/ed_wmgr; the last
// three were measured from the screen.
const EDITOR_ICONS = ['house', 'notebook', 'door', 'openDoor', 'lightbulb', 'pencil', 'clipboard', 'fast', 'slow',
	'scissors', 'paste', 'camera', 'glasses', 'replace', 'xchange', 'jar', 'garbage', 'next', 'previous'];
const EDITOR_ICON_LABELS = {
	notebook: 'NB', door: 'OUT', pencil: 'PEN', clipboard: 'CLP', fast: 'FST', slow: 'SLO', scissors: 'CUT',
	paste: 'PST', camera: 'CPY', glasses: 'FND', replace: 'REP', xchange: 'S+R', jar: 'JAR', garbage: 'DEL',
	next: '->', previous: '<-'
};
const EDITOR_TOP = 21;              // first text line
const EDITOR_ROWS = 19;             // text lines with the bottom row of icons
const EDITOR_ROWS_BROWSE = 21;      // and without it
const EDITOR_MAX_LINE = 256;
const EDITOR_RS = '\x1E';           // ends a line in an ICON text file
const EDITOR_DOT = '\x04';          // the square dot after each clipping

const EDITOR_PENCIL = ['do nothing', 'full editor', 'browse', 'read notebook', 'new font', 'edit new notebook', 'qnx', 'exit editor'];
const EDITOR_PENCIL_HELP = ['do.nothing', 'full.editor', 'browse', 'pen.read', 'new.font', 'edit.new', 'qnx', 'exit.editor'];
const EDITOR_JAR = ['do nothing', 'centre', 'underline', 'remove underline', 'justify', 'left justify', 'right justify',
	'justify off', 'margins and tabs'];
const EDITOR_JAR_HELP = ['jar.do.nothing', 'jar.centre', 'jar.underline', 'jar.rem.line', 'jar.justify', 'jar.left.justify',
	'jar.right.just', 'jar.justify.off', 'jar.margins.tabs'];

// edite, the French editor: its words, from /util/edite (Version 3.02,
// Avril 1990), by the English ones they stand for. The messages are in the
// same order in both programs, so they take the same numbers.
const EDITOR_FRENCH = {
	'do nothing': 'ne rien faire', 'full editor': 'éditeur complet', browse: 'feuilleter',
	'read notebook': 'lire un calepin', 'new font': 'nouveau jeu de caractères',
	'edit new notebook': 'éditer un nouveau calepin', qnx: 'qnx', 'exit editor': 'quitter l\'éditeur',
	centre: 'centrer', underline: 'souligner', 'remove underline': 'supprimer le soulignement', justify: 'cadrer',
	'left justify': 'cadrer à gauche', 'right justify': 'cadrer à droite', 'justify off': 'supprimer le cadrage',
	'margins and tabs': 'marges et tabulation'
};
const EDITOR_FRENCH_TITLES = {
	name: 'nom du calepin', read: 'nom du calepin à insérer', font: 'nom du jeu de caractères', new: 'nom du calepin',
	line: 'numéro de ligne', repeat: 'combien de fois ?', find: 'rechercher: ', replace: 'remplacer par: ',
	findAll: 'rechercher: ', replaceAll: 'remplacer par: ', ruler: 'marges et taquets'
};
const EDITOR_FRENCH_MSG = {
	1: 'votre ligne est trop longue', 2: 'le calepin est plein - il n\'y a plus d\'espace disponible',
	3: 'le calepin est trop plein pour être entièrement contenu dans l\'éditeur',
	4: 'aucun texte n\'est sélectionné dans le brouillon', 5: 'aucun texte n\'a été sélectionné',
	6: 'il n\'y a pas de texte à sauvegarder', 7: 'le calepin n\'a pas de nom',
	8: 'il est impossible de sauvegarder votre calepin', 9: 'il n\'y a pas assez d\'espace pour sauvegarder votre calepin',
	10: 'la fenêtre est trop petite pour afficher le menu', 11: 'veuillez specifier les marges', 12: 'introuvable',
	13: 'le nombre de demandes d\'insertion de texte est invalide', 14: 'vous n\'avez pas sauvegardé votre calepin',
	15: 'marges ou taquets : le format est invalide', 16: 'il y a trop de taquets',
	17: 'les marges ne sont pas assez distantes l\'une de l\'autre', 18: 'il n\'y a pas assez d\'espace pour cadrer le texte',
	19: 'le jeu de caractères demandé est introuvable', 20: 'il n\'y a pas assez d\'espace pour le nouveau jeu de caractères',
	21: 'le jeu de caractères demandé est invalide', 22: 'le numéro de ligne demandé n\'existe pas',
	23: 'il est impossible de marquer le changement de page', 24: 'le texte à rechercher n\'a pas été spécifié',
	25: 'certaines lignes ont dû être séparées', 26: 'le nom du calepin est trop long',
	27: 'le nom du calepin contient des caractères invalides', 28: 'il est impossible de fournir la documentation demandée',
	29: 'la mémoire est insuffisante pour fournir de la documentation',
	kl: 'il est impossible de sauvegarder votre calepin'
};

// The editor's messages, by the number of their help screen.
const EDITOR_MSG = {
	1: 'your line is too long', 4: 'no text is selected in the clipboard', 5: 'no text has been selected',
	6: 'there is no text to save', 7: 'notebook has no name', 9: 'not enough room to save your notebook', 12: 'not found',
	13: 'incorrect number of times to paste in', 14: 'you have not saved your notebook',
	15: 'margins - tabs not in the correct format', 17: 'the margins are not set wide enough',
	19: 'cannot find font file', 21: 'incorrect font file', 22: 'incorrect line number', 24: 'no text to search for',
	26: 'notebook name is too long', 27: 'notebook name contains incorrect characters',
	kl: 'unable to save your notebook'
};

// The editor's own letters are House's bold font but for these, measured from the
// screen (top row first, leftmost pixel in the highest bit): @, I, l, the dot after a
// clipping, Esc, and a line end in a box.
const EDITOR_GLYPHS = {
	'@': [0, 0x3C, 0x62, 0x6E, 0x6A, 0x6E, 0x60, 0x3C, 0, 0],
	'I': [0, 0x3C, 0x18, 0x18, 0x18, 0x18, 0x18, 0x3C, 0, 0],
	'l': [0, 0x38, 0x18, 0x18, 0x18, 0x18, 0x18, 0x3C, 0, 0],
	'\x04': [0, 0, 0, 0, 0, 0x7E, 0x7E, 0x7E, 0x7E, 0],
	'\x1B': [0, 0x7E, 0x42, 0x42, 0x42, 0x42, 0x42, 0x42, 0x7E, 0],
	'\x1E': [0, 0x02, 0x06, 0x0E, 0x1E, 0x0E, 0x06, 0x02, 0, 0]
};

// The pointer: House's arrow (#) with a rim of background (o), measured. Its hot
// spot is the arrow's top left, two across and one down.
const EDITOR_POINTER = [
	'oooooooooooo', 'oo########oo', 'oo####oooooo', 'oo##oo##oo', 'oo##oooo##oo',
	'oooooo..oo##oo', '..........oo##oo', '............oo##oo', '..............oooo'
];

// Fonts for "new font": the disk's font files that are kept on the server.
const EDITOR_FONTS = {
	'/fonts/standard': 'fonts/icon-standard.bin', '/fonts/bold': 'fonts/icon-bold.bin',
	'/fonts/italic': 'fonts/icon-italic.bin', '/fonts/venice': 'fonts/icon-venice.bin',
	'/fonts/dos_french': 'fonts/icon-dos-french.bin'
};

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

// Signs that are 0x19 and one more byte, seen on 4.10.05 (typed with the
// ICON's own keys in edite): ß, » and «.
const EDITOR_SIGNS = { '{': 'ß', ';': '»', '+': '«' };

const EditorText = {
	line(t = '', u = null) {
		return { t, u: u === null ? '0'.repeat(t.length) : u };
	},

	// An ICON text file's bytes -> lines. 0x19 starts an accented letter, 0x99
	// and 0x9A turn underlining on and off; other high bytes are code page 437.
	parse(data) {
		const accents = { A: '̀', B: '́', C: '̂', D: '̃', H: '̈', K: '̧' };
		const lines = [];
		let t = '', u = '', under = '0';
		for (let i = 0; i < data.length; i++) {
			const c = data.charCodeAt(i);
			if (c === 0x1E || c === 0x0A) {
				lines.push({ t, u });
				t = u = '';
				continue;
			}
			if (c === 0x0D) continue;
			if (c === 0x99 || c === 0x9A) {
				under = c === 0x99 ? '1' : '0';
				continue;
			}
			let char = data[i];
			if (c === 0x19 && EDITOR_SIGNS[data[i + 1]]) {
				char = EDITOR_SIGNS[data[++i]];
			} else if (c === 0x19 && accents[data[i + 1]] && i + 2 < data.length) {
				char = (data[i + 2] + accents[data[i + 1]]).normalize('NFC');
				i += 2;
			} else if (c >= 0x80 && typeof CP437_TO_UNICODE !== 'undefined') {
				char = String.fromCharCode(CP437_TO_UNICODE[c]);
			}
			t += char;
			u += under;
		}
		if (t) lines.push({ t, u });
		return lines;
	},

	// Lines -> an ICON text file's bytes, every line ended with RS (confirmed).
	bytes(lines) {
		let out = '';
		for (const { t, u } of lines) {
			let under = '0';
			for (let i = 0; i < t.length; i++) {
				if (u[i] !== under) {
					under = u[i];
					out += under === '1' ? '\x99' : '\x9A';
				}
				out += EditorText.encode(t[i]);
			}
			if (under === '1') out += '\x9A';
			out += EDITOR_RS;
		}
		return out;
	},

	encode(char) {
		if (char.charCodeAt(0) < 0x80) return char;
		const composed = typeof ICON_COMPOSED_INDEX !== 'undefined' && ICON_COMPOSED_INDEX[char];
		if (composed) return '\x19' + composed.accent + composed.base;
		const sign = Object.keys(EDITOR_SIGNS).find((k) => EDITOR_SIGNS[k] === char);
		if (sign) return '\x19' + sign;
		// Any other accented letter the font draws: the same three bytes
		// (inferred, see icon-accents.js).
		const parts = char.normalize('NFD');
		const accent = { '\u0300': 'A', '\u0301': 'B', '\u0302': 'C', '\u0303': 'D', '\u0308': 'H', '\u0327': 'K' }[parts[1]];
		if (parts.length === 2 && accent && /[A-Za-z]/.test(parts[0])) return '\x19' + accent + parts[0];
		const code = typeof CP437_TO_UNICODE !== 'undefined' ? CP437_TO_UNICODE.indexOf(char.charCodeAt(0)) : -1;
		return code >= 0x80 ? String.fromCharCode(code) : '?';
	},

	slice(line, from, to = line.t.length) {
		return { t: line.t.slice(from, to), u: line.u.slice(from, to) };
	},

	join(...parts) {
		return { t: parts.map((p) => p.t).join(''), u: parts.map((p) => p.u).join('') };
	}
};

// One text the editor holds: the notebook, or the clipboard. `sel` is the
// highlighted text, { a, b, tap } with a and b (both included) as { l, c }, a
// before b. `tap` marks a single point. An end past the last character of its
// line takes in the line's end (confirmed).
class EditorDoc {
	constructor(name, lines = []) {
		this.name = name;
		this.lines = lines;
		this.sel = null;
		this.top = 0;
		this.left = 0;
		this.just = null;    // the justified area, see HouseEditor.layOut()
	}

	lineAt(l) {
		return this.lines[l] || EditorText.line();
	}

	// Blank lines and spaces, so that line l reaches column c.
	pad(l, c = 0) {
		while (this.lines.length <= l) this.lines.push(EditorText.line());
		const line = this.lines[l];
		if (line.t.length < c) {
			const spaces = c - line.t.length;
			this.lines[l] = EditorText.join(line, EditorText.line(' '.repeat(spaces)));
		}
	}

	// The highlight follows its lines when lines come or go above it. Its
	// columns stay as they are when text is typed into its line (confirmed).
	shift(l, by) {
		if (!this.sel) return;
		for (const end of [this.sel.a, this.sel.b]) if (end.l >= l) end.l = Math.max(0, end.l + by);
	}

	// Does the highlight take in the end of its last line?
	selTakesEnd(sel = this.sel) {
		return !sel.tap && sel.b.c >= this.lineAt(sel.b.l).t.length;
	}

	// The highlighted text as a clipping { lines, nl }; nl: it ends with a line end.
	clipping(sel = this.sel) {
		const lines = [];
		const end = Math.max(sel.a.l, Math.min(sel.b.l, this.lines.length - 1));
		for (let l = sel.a.l; l <= end; l++) {
			const line = this.lineAt(l);
			lines.push(EditorText.slice(line, l === sel.a.l ? sel.a.c : 0, l === sel.b.l ? sel.b.c + 1 : line.t.length));
		}
		return { lines, nl: this.selTakesEnd(sel) };
	}

	remove(sel = this.sel) {
		const { a, b } = sel;
		if (a.l >= this.lines.length) return;
		const last = Math.min(b.l, this.lines.length - 1);
		const head = EditorText.slice(this.lines[a.l], 0, a.c);
		let tail = b.l > last ? EditorText.line() : EditorText.slice(this.lines[last], b.c + 1);
		let count = last - a.l + 1;
		let replacement = [EditorText.join(head, tail)];
		if (this.selTakesEnd(sel)) {
			if (last + 1 < this.lines.length) {
				replacement = [EditorText.join(head, this.lines[last + 1])];
				count++;
			} else if (!head.t) {
				replacement = [];
			}
		}
		this.lines.splice(a.l, count, ...replacement);
	}

	// Put a clipping in before line l, column c. Its final line end is dropped
	// when nothing follows it on the line (confirmed). Returns the last place.
	insert(l, c, clip) {
		this.pad(l, c);
		const head = EditorText.slice(this.lines[l], 0, c);
		const tail = EditorText.slice(this.lines[l], c);
		const lines = clip.lines.map((line) => EditorText.slice(line, 0));
		lines[0] = EditorText.join(head, lines[0]);
		const end = { l: l + lines.length - 1, c: lines[lines.length - 1].t.length };
		if (clip.nl) {
			if (tail.t) lines.push(tail);
		} else {
			lines[lines.length - 1] = EditorText.join(lines[lines.length - 1], tail);
		}
		this.lines.splice(l, 1, ...lines);
		return end;
	}
}

// ---------------------------------------------------------------------------
// The editor
// ---------------------------------------------------------------------------

class HouseEditor {
	// Text that can be edited here. The disk tree holds only the first part of
	// binary files, so those are refused rather than cut short when saved.
	static canEdit(node) {
		return !node.partial && !/\x00/.test(node.data || '');
	}

	static async load() {
		if (HouseEditor.iconCache !== undefined) return;
		try {
			const response = await fetch(EDITOR_ICON_FILE);
			if (!response.ok) throw new Error(response.status);
			const bytes = new Uint8Array(await response.arrayBuffer());
			if (bytes.length !== EDITOR_ICONS.length * 100) throw new Error('not the editor icon file');
			const icons = {};
			EDITOR_ICONS.forEach((name, n) => {
				const rows = [];
				// As in House's icons: bottom row first, leftmost pixel in the lowest bit.
				for (let y = 19; y >= 0; y--) {
					rows.push(Array.from({ length: 40 }, (_, x) => bytes[n * 100 + y * 5 + (x >> 3)] >> (x & 7) & 1));
				}
				icons[name] = rows;
			});
			HouseEditor.iconCache = icons;
		} catch (error) {
			console.log('House editor: no icon file (' + EDITOR_ICON_FILE + '), drawing boxes instead');
			HouseEditor.iconCache = null;
		}
	}

	constructor(house, node, onExit) {
		this.house = house;
		this.sim = house.simulator;
		this.room = house.cwd;
		this.onExit = onExit;
		this.note = new EditorDoc(node.name, EditorText.parse(node.data || ''));
		// edite: the same editor, in French (see EDITOR_FRENCH).
		this.french = !!(house.options && house.options.french);
		this.clip = new EditorDoc(this.french ? 'brouillon' : 'clip_board');
		this.doc = this.note;
		this.browse = false;
		this.mode = 'edit';         // edit, menu, box, error, help
		this.changed = false;       // since the last save
		this.warned = false;        // "you have not saved" was shown
		this.searchText = '';
		this.replaceText = null;
		this.margins = { left: 1, right: 76 };   // as shipped in /config/edit.config
		this.tabs = Array.from({ length: 19 }, (_, i) => 5 + i * 4);
		this.ownFont = HouseProgram.boldFont ? new Map([...HouseProgram.boldFont, ...Object.entries(EDITOR_GLYPHS)]) : null;
		// The apostrophe is the standard font's, not the bold one's, in
		// both edit and edite (seen on 4.10.05).
		if (this.ownFont) this.ownFont.set("'", [0, 0x18, 0x18, 0x10, 0x20, 0, 0, 0, 0, 0]);
		this.font = this.ownFont;   // or the one from "new font"
		this.hold = null;           // what ACTION is held on: icon, text, scroll
		this.roll = { x: 0, y: 0 };
		this.onMove = (event) => this.mouseMoved(event);
		window.addEventListener('pointermove', this.onMove);
		// The pointer starts in the middle of the screen (confirmed).
		this.setPointer(320, 119);
	}

	close() {
		window.removeEventListener('pointermove', this.onMove);
	}

	exit() {
		this.close();
		this.onExit();
	}

	redraw() {
		this.house.dirty = true;
	}

	get inClip() {
		return this.doc === this.clip;
	}

	get rows() {
		return this.browse ? EDITOR_ROWS_BROWSE : EDITOR_ROWS;
	}

	// ----- The pointer -----------------------------------------------------

	// On the ICON the trackball moves the pointer from wherever typing left it.
	// A mouse reports places, not rolls, so after the editor has moved the
	// pointer a mouse still resting near its old place is ignored (a nudge of
	// the desk does not move the typing place); a real move takes over.
	setPointer(x, y) {
		const sim = this.sim;
		if (!this.rest) this.rest = { x: sim.cursorX, y: sim.cursorY };
		this.x = Math.max(0, Math.min(639, x));
		this.y = Math.max(0, Math.min(239, y));
		this.writePointer();
	}

	writePointer() {
		this.sim.cursorX = this.x;
		this.sim.cursorY = this.y * 2 + 1;
		this.seen = { x: this.sim.cursorX, y: this.sim.cursorY };
		this.house.pointer = { x: this.x, y: this.y };
		this.house.pointerDirty = true;
	}

	mouseMoved(event) {
		if (this.sim.trackballState?.isDragging || event.target !== this.sim.canvas && !this.hold) return;
		const rect = this.sim.canvas.getBoundingClientRect();
		if (!rect.width) return;
		this.roll.x += event.movementX * this.sim.canvas.width / rect.width;
		this.roll.y += event.movementY * this.sim.canvas.height / rect.height / 2;
		this.roll.mouse = true;
	}

	// Once per frame: take in pointer movement.
	track() {
		const sim = this.sim;
		const rolled = this.roll;
		this.roll = { x: 0, y: 0 };
		const { seen } = this;
		const moved = sim.cursorX !== seen.x || sim.cursorY !== seen.y;
		if (!moved && !rolled.mouse) return;
		const ball = !!(sim.trackballState && sim.trackballState.isDragging);
		let dx = rolled.x, dy = rolled.y;
		if (!rolled.mouse) {
			dx = sim.cursorX - seen.x;
			dy = (sim.cursorY - seen.y) / 2;
		}
		if (this.hold && this.hold.kind === 'scroll') {
			this.scrollBy(dx, dy);
			this.writePointer();
			return;
		}
		if (this.mode === 'error') {      // the pointer waits
			this.writePointer();
			return;
		}
		if (!moved) {
			if (this.hold && this.hold.kind === 'text') this.dragText(dy);
			return;
		}
		if (this.rest && !ball && Math.hypot(sim.cursorX - this.rest.x, sim.cursorY - this.rest.y) < 12) {
			this.writePointer();
			return;
		}
		this.rest = null;
		// Kept as it is, fractions too, so that a slowly rolled ball still moves.
		this.seen = { x: sim.cursorX, y: sim.cursorY };
		const x = Math.max(0, Math.min(639, Math.round(sim.cursorX)));
		const y = Math.max(0, Math.min(239, Math.floor(sim.cursorY / 2)));
		if (x === this.x && y === this.y) return;
		this.x = x;
		this.y = y;
		if (this.mode === 'menu') this.rollMenu();
		else if (this.mode === 'box') this.rollBox();
		else if (this.mode === 'help') this.confineHelp();
		else if (this.hold && this.hold.kind === 'text') this.dragText(dy);
		else this.redraw();     // icons light up, and the counter follows
		if (this.mode !== 'menu' && (this.x !== x || this.y !== y)) {
			this.writePointer();
			return;
		}
		this.house.pointer = { x, y };
		this.house.pointerDirty = true;
	}

	// Line and column under the pointer, from 0.
	place() {
		return {
			l: Math.max(0, this.doc.top + Math.floor((this.y - EDITOR_TOP) / 10)),
			c: this.doc.left + (this.x >> 3)
		};
	}

	get inText() {
		return this.y >= EDITOR_TOP && this.y < EDITOR_TOP + this.rows * 10;
	}

	// Move the pointer to a place in the text, scrolling only as far as needed.
	// It keeps its spot inside the character cell (confirmed).
	goTo(l, c) {
		const doc = this.doc;
		const px = this.x & 7, py = (this.y - EDITOR_TOP) % 10;
		if (l < doc.top) doc.top = l;
		if (l >= doc.top + this.rows) doc.top = l - this.rows + 1;
		if (c < doc.left) doc.left = c;
		if (c >= doc.left + 80) doc.left = c - 79;
		this.setPointer((c - doc.left) * 8 + px, EDITOR_TOP + (l - doc.top) * 10 + (py < 0 ? 5 : py));
		this.redraw();
	}

	// Bring a line into view; far ones land on the eleventh row (confirmed for
	// the line counter).
	centreOn(l) {
		this.doc.top = Math.max(0, l - 10);
	}

	scrollBy(dx, dy) {
		const hold = this.hold;
		hold.x += dx * hold.speed;
		hold.y += dy * hold.speed;
		const lines = Math.trunc(hold.y), cols = Math.trunc(hold.x);
		if (!lines && !cols) return;
		hold.y -= lines;
		hold.x -= cols;
		const doc = this.doc;
		doc.top = Math.max(0, Math.min(Math.max(0, doc.lines.length - 1), doc.top + lines));
		doc.left = Math.max(0, Math.min(EDITOR_MAX_LINE - 80, doc.left + cols));
		this.redraw();
	}

	// Holding ACTION in the text: highlight from the first place to this one.
	// Past the top or bottom, every 10 pixels rolled scrolls a line (confirmed).
	dragText(dy) {
		const bottom = EDITOR_TOP + this.rows * 10 - 1;
		const out = this.y >= bottom && dy > 0 || this.y <= EDITOR_TOP && dy < 0;
		if (out) {
			this.hold.over = (this.hold.over || 0) + dy;
			const lines = Math.trunc(this.hold.over / 10);
			if (lines) {
				this.hold.over -= lines * 10;
				this.doc.top = Math.max(0, Math.min(Math.max(0, this.doc.lines.length - 1), this.doc.top + lines));
			}
		}
		this.y = Math.max(EDITOR_TOP, Math.min(bottom, this.y));
		const here = this.place();
		const from = this.hold.from;
		if (here.l === from.l && here.c === from.c && this.doc.sel && this.doc.sel.tap) return;
		const before = here.l < from.l || here.l === from.l && here.c < from.c;
		this.doc.sel = {
			a: { ...(before ? here : from) }, b: { ...(before ? from : here) },
			tap: here.l === from.l && here.c === from.c
		};
		// Rolled text starts no further than its line's end (measured).
		const { a, tap } = this.doc.sel;
		if (!tap) a.c = Math.min(a.c, this.doc.lineAt(a.l).t.length);
		this.redraw();
	}

	// ----- The icons ---------------------------------------------------------

	icons() {
		const list = [];
		const put = (y, ...pairs) => pairs.forEach(([name, x]) => list.push({ name, x, y }));
		if (this.inClip) {
			put(0, ['clipboard', 0], ['pencil', 480], ['notebook', 520], ['fast', 560], ['slow', 600]);
			if (!this.browse) {
				put(220, ['scissors', 0], ['camera', 40], ['glasses', 80], ['replace', 120], ['xchange', 160], ['jar', 200], ['garbage', 240]);
			}
		} else {
			put(0, ['notebook', 0], ['pencil', 440], ['door', 480], ['clipboard', 520], ['fast', 560], ['slow', 600]);
			if (!this.browse) {
				put(220, ['scissors', 0], ['paste', 40], ['camera', 80], ['glasses', 120], ['replace', 160], ['xchange', 200], ['jar', 240]);
			}
		}
		return list;
	}

	// What the pointer is on: an icon's name, 'text', 'header', 'counter' or null.
	target() {
		const icon = this.icons().find((i) => this.x >= i.x && this.x < i.x + 40 && this.y >= i.y && this.y < i.y + 20);
		if (icon) return { kind: 'icon', name: icon.name, icon };
		if (this.y < 20) return { kind: 'header' };
		if (this.inText) return { kind: 'text' };
		if (!this.browse && this.y >= 220 && this.x >= 360) return { kind: 'counter' };
		return { kind: null };
	}

	// ----- ACTION ------------------------------------------------------------

	press() {
		this.swallow = false;
		if (this.mode === 'error') {
			// The tap takes the message away and does nothing else (confirmed).
			const then = this.afterError;
			this.mode = 'edit';
			this.afterError = null;
			this.swallow = true;
			this.redraw();
			if (then) then();
			return;
		}
		if (this.mode === 'menu' || this.mode === 'help') return;
		if (this.mode === 'box') {
			this.hold = { kind: 'box' };    // it acts on letting go (seen)
			return;
		}
		const on = this.target();
		if (on.kind === 'icon') {
			if (on.name === 'pencil') this.openMenu(on.icon, EDITOR_PENCIL, EDITOR_PENCIL_HELP, 6);
			else if (on.name === 'jar') this.openMenu(on.icon, EDITOR_JAR, EDITOR_JAR_HELP, 136);
			else if (on.name === 'fast' || on.name === 'slow') this.startScroll(on.name);
			else this.hold = { kind: 'icon', name: on.name };
			this.redraw();
		} else if (on.kind === 'text') {
			const from = this.place();
			this.doc.sel = { a: { ...from }, b: { ...from }, tap: true };
			this.hold = { kind: 'text', from };
			this.redraw();
		}
	}

	release() {
		if (this.swallow) {
			this.swallow = false;
			return;
		}
		if (this.mode === 'menu') {
			const menu = this.menu;
			// As in House: a menu opened with a drawn ACTION key stays open,
			// since a mouse cannot hold that key and move the pointer too.
			if (menu.fromDrawnKey && !menu.sticky && !menu.moved) {
				menu.sticky = true;
				return;
			}
			this.mode = 'edit';
			this.menu = null;
			this.setPointer(menu.px, menu.py);
			this.redraw();
			if (menu.line > 0) this.choose(menu.lines[menu.line]);
			return;
		}
		if (this.mode === 'box') {
			const pressed = this.hold;
			this.hold = null;
			if (pressed) this.finishBox();
			return;
		}
		if (this.mode === 'help') {
			const icon = this.helpIcons().find((i) => this.x >= i.x && this.x < i.x + 40);
			if (icon) this.useHelpIcon(icon.name);
			return;
		}
		const hold = this.hold;
		this.hold = null;
		if (!hold) return;
		this.redraw();
		if (hold.kind === 'icon') {
			const on = this.target();
			if (on.name === hold.name) this.useIcon(hold.name);
		}
	}

	startScroll(name) {
		// Measured: the fast arrows scroll 2 lines for 5 pixels rolled, the slow
		// ones a line for 10.
		this.hold = { kind: 'scroll', name, speed: name === 'fast' ? 0.4 : 0.1, x: 0, y: 0 };
	}

	useIcon(name) {
		const doc = this.doc;
		switch (name) {
		case 'notebook':
			if (this.inClip) this.show(this.note);
			else this.save();
			break;
		case 'clipboard':
			if (this.inClip) this.save();
			else this.show(this.clip);
			break;
		case 'door':
			if (!this.note.lines.length) {
				this.error(6, () => this.exit());
			} else if (this.save()) {
				this.exit();
			}
			break;
		case 'scissors':
		case 'camera':
			if (!this.needSelection()) break;
			this.toClipboard(name === 'scissors');
			break;
		case 'garbage':
			if (!this.needSelection()) break;
			doc.remove();
			doc.sel = null;
			break;
		case 'paste':
			this.paste(1);
			break;
		case 'glasses':
			this.find();
			break;
		case 'replace':
			// Nothing typed yet: nothing to put in (invented).
			if (this.needSelection() && this.replaceText !== null) this.replace();
			break;
		case 'xchange':
			if (this.needSelection() && this.searchText && this.replaceText !== null) this.replaceAll();
			break;
		}
		this.redraw();
	}

	show(doc) {
		this.doc = doc;
		this.redraw();
	}

	needSelection() {
		const { sel, lines } = this.doc;
		if (sel && sel.a.l < lines.length) return true;
		this.error(5);
		return false;
	}

	// Any change to a text goes through here.
	touched(doc = this.doc) {
		if (doc === this.note) {
			this.changed = true;
			this.warned = false;
		}
		this.redraw();
	}

	// Change lines other than by typing; a justified area there is laid out again.
	edit(change) {
		const doc = this.doc;
		const before = doc.lines.length;
		const at = doc.sel ? doc.sel.a.l : before;
		const result = change(doc);
		const just = doc.just;
		if (just) {
			const by = doc.lines.length - before;
			if (at < just.start) just.start = Math.max(0, just.start + by);
			else if (at < just.start + just.count) just.count = Math.max(at - just.start + 1, just.count + by);
			if (just.count) this.gather(just.kind, just.start, Math.min(doc.lines.length, just.start + just.count) - 1);
			else doc.just = null;
		}
		this.touched(doc);
		return result;
	}

	// Cut or copied text goes to the bottom of the clipboard, highlighted, with
	// a square dot after it (confirmed).
	addClipping(clip, highlight = true) {
		const lines = this.clip.lines;
		const first = lines.length;
		lines.push(...clip.lines.map((line) => EditorText.slice(line, 0)), EditorText.line(EDITOR_DOT));
		const last = lines.length - 2;
		const length = lines[last].t.length;
		this.clip.sel = highlight
			? { a: { l: first, c: 0 }, b: { l: last, c: clip.nl ? length : Math.max(0, length - 1) }, tap: false } : null;
		if (highlight && (last < this.clip.top || last >= this.clip.top + this.rows)) {
			this.clip.top = Math.max(0, last + 2 - this.rows);
		}
	}

	toClipboard(cut) {
		const doc = this.doc;
		const clip = doc.clipping();
		if (cut) this.edit(() => doc.remove());
		doc.sel = null;
		this.addClipping(clip);
	}

	paste(times) {
		const doc = this.doc;
		if (!doc.sel) {
			this.error(5);
			return;
		}
		if (!this.clip.sel) {
			this.error(4);
			return;
		}
		const clip = this.clip.clipping();
		// The pasted text goes before the marked point; the mark goes (confirmed).
		this.edit(() => {
			let { l, c } = doc.sel.a;
			for (let n = 0; n < times; n++) {
				const end = doc.insert(l, c, clip);
				l = clip.nl ? end.l + 1 : end.l;
				c = clip.nl ? 0 : end.c;
			}
		});
		doc.sel = null;
		this.tooLong();
	}

	// Lines past 256 characters are split (help screen 25 says so).
	tooLong() {
		const lines = this.doc.lines;
		for (let l = 0; l < lines.length; l++) {
			if (lines[l].t.length > EDITOR_MAX_LINE) {
				lines.splice(l, 1, EditorText.slice(lines[l], 0, EDITOR_MAX_LINE), EditorText.slice(lines[l], EDITOR_MAX_LINE));
			}
		}
	}

	// ----- Glasses, replace, search and replace --------------------------------

	// The text as one string with RS between lines, and a way back to places.
	flat() {
		const starts = [];
		let at = 0;
		for (const line of this.doc.lines) {
			starts.push(at);
			at += line.t.length + 1;
		}
		return { text: this.doc.lines.map((line) => line.t + EDITOR_RS).join(''), starts };
	}

	placeOf(starts, offset) {
		let l = starts.length - 1;
		while (l > 0 && starts[l] > offset) l--;
		return { l, c: offset - starts[l] };
	}

	// The next match after the marked point or the last one found. At the end it
	// goes on from the start; capitals matter (both confirmed).
	find() {
		const doc = this.doc;
		if (!this.searchText) {
			this.error(24);
			return;
		}
		const { text, starts } = this.flat();
		let from = 0;
		if (doc.sel && doc.sel.a.l < starts.length) {
			const { a, b, tap } = doc.sel;
			from = tap ? starts[a.l] + a.c : starts[Math.min(b.l, starts.length - 1)] + b.c + 1;
		}
		let found = text.indexOf(this.searchText, from);
		if (found < 0) found = text.indexOf(this.searchText);
		if (found < 0) {
			this.error(12);
			return;
		}
		const a = this.placeOf(starts, found);
		doc.sel = { a, b: this.placeOf(starts, found + this.searchText.length - 1), tap: false };
		if (a.l < doc.top || a.l >= doc.top + this.rows) this.centreOn(a.l);
		if (a.c < doc.left || a.c >= doc.left + 80) doc.left = Math.max(0, a.c - 40);
		this.redraw();
	}

	asClipping(string) {
		return { lines: string.split(EDITOR_RS).map((t) => EditorText.line(t)), nl: false };
	}

	replace() {
		const doc = this.doc;
		const old = doc.clipping();
		const a = { ...doc.sel.a };
		let end = null;
		this.edit(() => {
			doc.remove();
			if (this.replaceText) end = doc.insert(a.l, a.c, this.asClipping(this.replaceText));
		});
		// The new text is highlighted, so the glasses go on after it (confirmed).
		doc.sel = end ? { a, b: { l: end.l, c: Math.max(0, end.c - 1) }, tap: false } : null;
		this.tooLong();
		this.addClipping(old);
		if (doc === this.clip) doc.sel = this.clip.sel;
	}

	replaceAll() {
		const doc = this.doc;
		const { text, starts } = this.flat();
		const { a, b } = doc.sel;
		const from = starts[a.l] + a.c;
		const lastLine = Math.min(b.l, starts.length - 1);
		const to = Math.min(text.length, starts[lastLine] + Math.min(b.c, doc.lines[lastLine].t.length) + 1);
		const places = [];
		for (let at = text.indexOf(this.searchText, from); at >= 0 && at + this.searchText.length <= to;
			at = text.indexOf(this.searchText, at + this.searchText.length)) places.push(at);
		if (!places.length) {
			this.error(12);
			return;
		}
		// From the last to the first, so earlier places stay right.
		this.edit(() => {
			for (const at of places.reverse()) {
				const start = this.placeOf(starts, at);
				doc.remove({ a: start, b: this.placeOf(starts, at + this.searchText.length - 1), tap: false });
				if (this.replaceText) doc.insert(start.l, start.c, this.asClipping(this.replaceText));
			}
		});
		doc.sel = null;
		this.tooLong();
		// One copy of the text searched for, not highlighted (confirmed).
		this.addClipping(this.asClipping(this.searchText), false);
	}

	// ----- Justifying -----------------------------------------------------------
	//
	// One area of the text at a time can be justified; it shows a dotted line
	// under each line to the right margin, and is laid out again as it is typed
	// in. A change is laid out from its own line on: lines above it stay as they
	// are, and lines ended with Enter below it run on again (confirmed).
	// doc.just = { kind, start, count, paras, map }: paras are the area's
	// paragraphs before laying out (blank lines are paragraphs of their own; starts:
	// where their lines begin that are to stay), map gives for each line on the
	// screen the paragraph and where in it the line's characters come from.

	// Start an area from lines a to b: lines run together into paragraphs, with
	// blank lines between (confirmed).
	gather(kind, a, b) {
		const doc = this.doc;
		doc.pad(b);
		const paras = [];
		let open = null;
		for (let l = a; l <= b; l++) {
			const line = doc.lines[l];
			const words = [...line.t.matchAll(/\S+/g)].map((m) => EditorText.slice(line, m.index, m.index + m[0].length));
			if (!words.length) {
				paras.push(EditorText.line());
				open = null;
				continue;
			}
			const text = words.reduce((all, word) => EditorText.join(all, EditorText.line(' '), word));
			if (open) paras[paras.length - 1] = EditorText.join(open, EditorText.line(' '), text);
			else paras.push(text);
			open = line.hard ? null : paras[paras.length - 1];
		}
		doc.just = { kind, start: a, count: b - a + 1, paras, map: [] };
		return this.layOut();
	}

	layOut() {
		const doc = this.doc;
		const just = doc.just;
		const width = this.margins.right - this.margins.left + 1;
		const lines = [], map = [];
		let fits = true;
		const after = doc.lines[just.start + just.count];
		just.paras.forEach((para, p) => {
			let at = 0;
			const starts = para.starts || [0];
			para.starts = [];
			for (let n = 1; ; n++) {
				para.starts.push(at);
				const rest = para.t.length - at;
				let end = para.t.length, next = end, last = true;
				if (n < starts.length) {
					last = false;
					next = end = starts[n];
					if (para.t[end - 1] === ' ') end--;
				} else if (rest > width) {
					last = false;
					const space = para.t.lastIndexOf(' ', at + width);
					if (space > at) {
						end = space;
						next = space + 1;
					} else {
						fits = false;
						end = next = at + width;
					}
				}
				// The last line of a paragraph is not stretched when a blank line,
				// a line end typed there or the end of the notebook follows.
				const ends = last && (p < just.paras.length - 1 || !after || !after.t.trim());
				const laid = this.layLine(EditorText.slice(para, at, end), width, ends, lines.length);
				lines.push({ t: laid.line.t, u: laid.line.u, hard: last && p < just.paras.length - 1 });
				map.push({ p, at, end, from: laid.from });
				if (last) break;
				at = next;
			}
		});
		doc.lines.splice(just.start, just.count, ...lines);
		const by = lines.length - just.count;
		if (by) doc.shift(just.start + just.count, by);
		just.count = lines.length;
		just.map = map;
		return fits;
	}

	// One laid-out line, and for each of its columns where it came from.
	layLine(piece, width, ends, index) {
		const { kind } = this.doc.just;
		const indent = this.margins.left - 1;
		let t = ' '.repeat(indent), u = '0'.repeat(indent);
		const from = Array(indent).fill(-1);
		const spare = Math.max(0, width - piece.t.length);
		if (kind === 'right' && piece.t) {
			t += ' '.repeat(spare);
			u += '0'.repeat(spare);
			for (let i = 0; i < spare; i++) from.push(-1);
		}
		const gaps = (piece.t.trimEnd().match(/ /g) || []).length;
		const stretch = kind === 'full' && !ends && gaps > 0;
		let gap = 0;
		for (let i = 0; i < piece.t.length; i++) {
			t += piece.t[i];
			u += piece.u[i];
			from.push(i);
			if (!stretch || piece.t[i] !== ' ' || gap >= gaps) continue;
			// Measured: the odd spaces go to the last gaps on one line, the
			// first gaps on the next.
			const odd = spare % gaps;
			const more = Math.floor(spare / gaps) + (index % 2 ? (gap < odd ? 1 : 0) : (gap >= gaps - odd ? 1 : 0));
			gap++;
			t += ' '.repeat(more);
			u += piece.u[i].repeat(more);
			for (let n = 0; n < more; n++) from.push(i);
		}
		return { line: { t, u }, from };
	}

	// Type into the justified area: change the paragraph, lay out, follow.
	typeJustified(l, c, key) {
		const doc = this.doc, just = doc.just;
		const spot = just.map[l - just.start];
		let para = just.paras[spot.p];
		const lead = spot.from.findIndex((i) => i >= 0);
		const before = lead > 0 && c < lead;
		let at = spot.from[c] === undefined ? spot.end : spot.at + Math.max(0, spot.from[c]);
		if (before) at = spot.at;
		let p = spot.p;
		const { starts } = para;
		if (key === 'Enter') {
			just.paras.splice(p, 1, EditorText.slice(para, 0, at), EditorText.slice(para, at));
			p++;
			at = 0;
		} else if (key === 'Backspace') {
			if (at <= spot.at) return this.goTo(l, Math.max(0, c - 1));
			just.paras[p] = EditorText.join(EditorText.slice(para, 0, at - 1), EditorText.slice(para, at));
			at--;
		} else if (key === 'Rubout') {
			if (at < para.t.length) {
				just.paras[p] = EditorText.join(EditorText.slice(para, 0, at), EditorText.slice(para, at + 1));
			} else if (p + 1 < just.paras.length) {
				just.paras.splice(p, 2, EditorText.join(para, just.paras[p + 1]));
			} else {
				return;
			}
		} else {
			// Typed in the space before right-justified text: a word of its own.
			const typed = EditorText.line(key + (before && !/\s/.test(key) ? ' ' : ''));
			just.paras[p] = EditorText.join(EditorText.slice(para, 0, at), typed, EditorText.slice(para, at));
			at += key.length;
		}
		const line = starts.indexOf(spot.at);
		para = just.paras[p];
		if (key === 'Enter') {
			just.paras[p - 1].starts = starts.slice(0, line + 1);
		} else {
			while (para.t && p + 1 < just.paras.length && just.paras[p + 1].t) {
				const [next] = just.paras.splice(p + 1, 1);
				para = just.paras[p] = EditorText.join(para, EditorText.line(/\s$/.test(para.t) ? '' : ' '), next);
			}
			para.starts = starts.slice(0, line + 1);
		}
		const fits = this.layOut();
		this.touched();
		// Where the place in the paragraph is now.
		let n = just.map.findIndex((m) => m.p === p);
		while (just.map[n + 1] && just.map[n + 1].p === p && just.map[n + 1].at <= at) n++;
		const to = just.map[n];
		let col = to.from.indexOf(at - to.at);
		if (col < 0) col = doc.lines[just.start + n].t.length;
		this.goTo(just.start + n, col);
		if (!fits) this.error(17);
	}

	justify(kind, from, to) {
		const fits = this.gather(kind, from, to);
		this.doc.sel = null;
		this.touched();
		this.goTo(from, this.margins.left - 1);
		if (!fits) this.error(17);
	}

	// Measured: the highlighted part of each line is what gets centred, and the
	// rest of the line moves with it.
	centre() {
		const doc = this.doc;
		const sel = doc.sel;
		const width = this.margins.right - this.margins.left + 1;
		// A justified line is moved too, and stays so until it is typed in (seen).
		for (let l = sel.a.l; l <= Math.min(sel.b.l, doc.lines.length - 1); l++) {
			const line = doc.lines[l];
			const lead = line.t.length - line.t.trimStart().length;
			if (lead === line.t.length) continue;
			const from = l === sel.a.l ? Math.min(sel.a.c, line.t.length) : 0;
			const to = l === sel.b.l ? Math.min(sel.b.c + 1, line.t.length) : line.t.length;
			const part = line.t.slice(from, to);
			const start = from + (part.length - part.trimStart().length);
			const indent = this.margins.left - 1 + Math.floor((width - 2 - part.trim().length) / 2) - (start - lead);
			doc.lines[l] = EditorText.join(EditorText.line(' '.repeat(Math.max(0, indent))), EditorText.slice(line, lead));
			const { just } = doc;
			if (just && l >= just.start && l < just.start + just.count) {
				const place = just.map[l - just.start];
				place.from = [...Array(Math.max(0, indent)).fill(-1), ...place.from.slice(lead)];
			}
		}
		this.touched();
		doc.sel = null;
	}

	underline(on) {
		const doc = this.doc;
		const sel = doc.sel;
		for (let l = sel.a.l; l <= Math.min(sel.b.l, doc.lines.length - 1); l++) {
			const line = doc.lines[l];
			const from = l === sel.a.l ? Math.min(sel.a.c, line.t.length) : 0;
			const to = l === sel.b.l ? Math.min(sel.b.c + 1, line.t.length) : line.t.length;
			line.u = line.u.slice(0, from) + (on ? '1' : '0').repeat(to - from) + line.u.slice(to);
			const just = doc.just;
			if (just && l >= just.start && l < just.start + just.count) {
				const { p, at, from: source } = just.map[l - just.start];
				const marks = [...just.paras[p].u];
				for (let c = from; c < to; c++) if (source[c] >= 0) marks[at + source[c]] = on ? '1' : '0';
				just.paras[p].u = marks.join('');
			}
		}
		doc.sel = null;
		this.touched();
	}

	// ----- Menus -----------------------------------------------------------------

	openMenu(icon, lines, help, y) {
		// edite's words are longer: its menu is widened to fit them (inferred).
		// edite's menus are wider, 224 pixels, and placed by the pointer:
		// their left edge 120 pixels left of its cell (seen on 4.10.05).
		const shown = this.french ? lines.map((line) => EDITOR_FRENCH[line] || line) : lines;
		const cells = this.french ? 26 : 19;
		const w = cells * 8 + 16;
		const x = this.french ? Math.max(0, Math.min(640 - w, (this.x & ~7) - 120)) : Math.min(392, icon.x - 72);
		const menu = {
			lines, shown, cells, help, x, y, w, h: lines.length * 10 + 8, line: 0,
			px: this.x, py: this.y, moved: false, sticky: false, fromDrawnKey: !!this.house.pressFromDrawnKey
		};
		this.menu = menu;
		this.mode = 'menu';
		// The first line is highlighted wherever the pointer was, and the pointer
		// is not drawn (confirmed). With the mouse the pointer cannot be put on the
		// first line, so it takes hold of the menu once it has moved a little.
		menu.mouse = !!this.sim.screenActionPress;
		if (!menu.mouse) this.setPointer(menu.x + w / 2, menu.y + 4);
		this.redraw();
	}

	rollMenu() {
		const m = this.menu;
		if (m.mouse && !m.moved && Math.hypot(this.x - m.px, (this.y - m.py) * 2) < 6) return;
		m.moved = true;
		const line = Math.floor((this.y - m.y - 4) / 10);
		const inside = this.x >= m.x && this.x < m.x + m.w && line >= 0 && line < m.lines.length;
		m.line = inside ? line : -1;
		this.redraw();
	}

	choose(item) {
		switch (item) {
		case 'full editor':
			this.browse = false;
			break;
		case 'browse':
			this.browse = true;
			break;
		case 'read notebook':
			this.openBox('read');
			break;
		case 'new font':
			this.openBox('font');
			break;
		case 'edit new notebook':
			if (this.saved()) this.openBox('new');
			break;
		case 'qnx':
			this.house.openQnx();
			break;
		case 'exit editor':
			if (this.saved()) this.exit();
			break;
		case 'justify off':
			this.doc.just = null;
			break;
		case 'margins and tabs':
			this.openBox('ruler');
			break;
		case 'justify':
		case 'left justify':
		case 'right justify': {
			const kind = { justify: 'full', 'left justify': 'left', 'right justify': 'right' }[item];
			// With nothing highlighted, the justified area there is changes over
			// (confirmed). Text not typed yet needs a marked point (help screen).
			const { sel, just } = this.doc;
			if (sel) {
				this.justify(kind, sel.a.l, sel.b.l);
			} else if (just) {
				just.kind = kind;
				this.layOut();
				this.touched();
				this.goTo(just.start, this.margins.left - 1);
			} else {
				this.error(5);
			}
			break;
		}
		default:
			if (!this.needSelection()) break;
			if (item === 'centre') this.centre();
			if (item === 'underline') this.underline(true);
			if (item === 'remove underline') this.underline(false);
		}
		this.redraw();
	}

	// Leaving or changing notebook with unsaved changes: refused once (confirmed).
	saved() {
		if (!this.changed || this.warned) return true;
		this.warned = true;
		this.error(14);
		return false;
	}

	// ----- Boxes to type in -------------------------------------------------------

	openBox(kind, text = '') {
		const titles = {
			name: 'notebook name', read: 'notebook to be inserted', font: 'font file name', new: 'notebook name',
			line: 'text line number', repeat: 'repeat number', find: 'search for: ', replace: 'replace with: ',
			findAll: 'search for: ', replaceAll: 'replace with: ', ruler: 'margins and tabs'
		};
		const box = { kind, title: (this.french ? EDITOR_FRENCH_TITLES : titles)[kind], text: '', px: this.x, py: this.y, at: 0, w: kind === 'repeat' ? 242 : 402, h: 22 };
		box.y = kind === 'name' ? 11 : 208;
		box.x = (this.x & ~7) - 1;
		if (kind === 'read' || kind === 'font' || kind === 'new') {
			box.x = 119;
			box.y = 11;
		}
		if (kind === 'replaceAll') {
			box.x = this.box.x;
			box.px = this.box.px;
			box.py = this.box.py;
		}
		box.x = Math.max(0, Math.min(633 - box.w, box.x));
		if (kind === 'ruler') {
			box.x = -1;
			box.w = 642;
			const marks = Array(80).fill(' ');
			this.tabs.forEach((t) => { marks[t - 1] = 't'; });
			marks[this.margins.left - 1] = marks[this.margins.right - 1] = 'm';
			box.text = marks.join('');
		}
		this.box = box;
		this.mode = 'box';
		this.placeInBox();
		for (const char of text) this.typeInBox(char);
		this.redraw();
	}

	placeInBox() {
		const box = this.box;
		this.setPointer(Math.min(box.x + box.w - 2, box.x + 1 + box.at * 8 + 4), box.y + 18);
		this.redraw();
	}

	// The pointer stays in the box's line and is the typing place there too. It
	// stops at the end of what is typed (invented; the ruler is full width), so a
	// nudged mouse does not put spaces in a name.
	rollBox() {
		const box = this.box;
		const most = box.kind === 'ruler' ? 79 : box.text.length;
		this.x = Math.max(box.x + 1, Math.min(box.x + 1 + most * 8 + 7, this.x));
		box.at = (this.x - box.x - 1) >> 3;
		this.y = box.y + 18;
		this.redraw();
	}

	typeInBox(key) {
		const box = this.box;
		const put = (string) => {
			if (box.kind !== 'ruler' && box.text.length + string.length > (box.w - 18) / 8) return;
			box.text = box.text.padEnd(box.at).slice(0, box.at) + string + box.text.slice(box.at);
			box.at = Math.min(box.kind === 'ruler' ? 79 : 999, box.at + string.length);
		};
		const searching = ['find', 'replace', 'findAll', 'replaceAll'].includes(box.kind);
		if (!searching && (key === 'Enter' || key === 'Escape')) {
			this.finishBox();      // both, in a name (confirmed)
			return;
		}
		if (key === 'Enter') {
			put(EDITOR_RS);
		} else if (key === 'Escape') {
			put('\x1B');
		} else if (key === 'Backspace') {
			if (box.at > 0) {
				box.text = box.text.slice(0, box.at - 1) + box.text.slice(box.at);
				box.at--;
			}
		} else if (key === 'Rubout') {
			box.text = box.text.slice(0, box.at) + box.text.slice(box.at + 1);
		} else if (key === 'Tab') {
			put(' '.repeat(this.toTab(box.at)));
		} else if (key === 'ArrowLeft') {
			box.at = Math.max(0, box.at - 1);
		} else if (key === 'ArrowRight') {
			box.at = Math.min(box.kind === 'ruler' ? 79 : box.text.length, box.at + 1);
		} else if (key.length === 1) {
			put(key);
		}
		this.placeInBox();
	}

	finishBox() {
		const { kind, text, px, py } = this.box;
		const typed = text.trim();
		this.mode = 'edit';
		if (kind === 'findAll') {
			if (!text) {
				this.error(24);
			} else {
				this.searchText = text;
				this.openBox('replaceAll');
				return;
			}
		}
		this.box = null;
		this.setPointer(px, py);
		this.redraw();
		switch (kind) {
		case 'name':
			// An empty box changes nothing.
			if (text && this.goodName(text)) this.doc.name = text;
			break;
		case 'read': {
			if (!typed) break;
			const node = this.house.fs.lookup(typed, this.room);
			if (!node || node.isDir || !HouseEditor.canEdit(node)) {
				this.error(12);
				break;
			}
			this.readIn(node);
			break;
		}
		case 'new':
			if (typed) this.editNew(typed);
			break;
		case 'font':
			if (typed) this.newFont(typed);
			break;
		case 'line': {
			if (!typed) break;
			if (!/^[0-9]+$/.test(typed) || Number(typed) < 1) {
				this.error(22);
				break;
			}
			const l = Math.max(0, Math.min(this.doc.lines.length, Number(typed)) - 1);
			// Past the end the screen goes one line further (measured).
			this.centreOn(Number(typed) > this.doc.lines.length ? l + 1 : l);
			this.setPointer(2, EDITOR_TOP + (l - this.doc.top) * 10 + 9);
			break;
		}
		case 'repeat':
			if (!typed) break;
			if (!/^[0-9]+$/.test(typed) || Number(typed) < 1 || Number(typed) > 999) this.error(13);
			else this.paste(Number(typed));
			break;
		case 'find':
			this.searchText = text;
			this.find();
			break;
		case 'replace':
			this.replaceText = text;
			if (this.needSelection()) this.replace();
			break;
		case 'replaceAll':
			this.replaceText = text;
			if (this.needSelection()) this.replaceAll();
			break;
		case 'ruler':
			this.setRuler(text);
			break;
		}
	}

	setRuler(text) {
		const margins = [], tabs = [];
		[...text].forEach((char, i) => {
			if (char === 'm') margins.push(i + 1);
			if (char === 't') tabs.push(i + 1);
		});
		if (/[^mt ]/.test(text) || margins.length !== 2 || margins[1] > EDITOR_MAX_LINE) {
			this.error(15);
			return;
		}
		this.margins = { left: margins[0], right: margins[1] };
		this.tabs = tabs;
		// Justified text is fitted to the new margins (help screen).
		const doc = this.doc;
		if (doc.just) {
			for (const para of doc.just.paras) para.starts = null;
			const fits = this.layOut();
			this.touched();
			if (!fits) this.error(17);
		}
	}

	// Spaces from column c (from 0) to the next tab.
	toTab(c) {
		const tab = this.tabs.find((t) => t - 1 > c);
		return tab ? tab - 1 - c : 1;
	}

	goodName(name) {
		if (/[^A-Za-z0-9_.$]/.test(name)) this.error(27);
		else if (name.length > 16) this.error(26);
		else return true;
		return false;
	}

	// ----- Notebooks -----------------------------------------------------------------

	save() {
		const doc = this.doc;
		if (!doc.lines.length) {
			this.error(6);
			return false;
		}
		if (!doc.name) {
			this.error(7);
			return false;
		}
		const { fs } = this.house;
		// Opened by the QNX command edit, the name is the path as typed.
		let room = this.room;
		let name = doc.name;
		if (name.includes('/') || name.includes(':')) {
			const place = fs.parentFor(name, this.room);
			room = place ? place.dir : null;
			name = place ? place.name : '';
		}
		const there = room && room.child(name);
		if (!room || this.readOnly || there && (there.isDir || there.partial) || !this.house.isAttached(room) ||
			!there && !this.goodNameQuiet(name)) {
			this.error('kl');
			return false;
		}
		const node = there || HouseFileStore.makeNode(fs, room, name, false);
		fs.setData(node, EditorText.bytes(doc.lines), QnxFileSystem.now(
			typeof QnxShell !== 'undefined' ? QnxShell.clockOffset || 0 : 0));
		node.houseNew = true;       // so that HouseFileStore keeps it
		if (!HouseFileStore.save(fs)) {
			this.error(9);
			return false;
		}
		if (doc === this.note) {
			this.changed = false;
			this.warned = false;
		}
		return true;
	}

	goodNameQuiet(name) {
		return /^[A-Za-z0-9_.$]{1,16}$/.test(name);
	}

	// Another notebook's text at the marked point, or at the end (confirmed).
	readIn(node) {
		const doc = this.doc;
		const lines = EditorText.parse(node.data || '');
		if (!lines.length) return;
		const at = doc.sel ? { ...doc.sel.a } : null;
		const first = at ? at.l : doc.lines.length;
		this.edit(() => {
			if (at) doc.insert(at.l, at.c, { lines, nl: true });
			else doc.lines.push(...lines);
		});
		doc.sel = null;
		if (first < doc.top || first >= doc.top + this.rows) this.centreOn(first);
		this.tooLong();
	}

	editNew(name) {
		const { fs } = this.house;
		const node = fs.lookup(name, this.room);
		if (node && (node.isDir || !HouseEditor.canEdit(node))) {
			this.error('kl');
			return;
		}
		const base = name.slice(name.lastIndexOf('/') + 1);
		if (!node && !this.goodName(base)) return;
		if (node && node.parent) this.room = node.parent;
		this.note = new EditorDoc(base, node ? EditorText.parse(node.data || '') : []);
		this.doc = this.note;
		this.changed = false;
		this.warned = false;
	}

	async newFont(name) {
		const node = this.house.fs.lookup(name, this.room);
		if (!node || node.isDir) {
			this.error(19);
			return;
		}
		try {
			if (!EDITOR_FONTS[node.path]) throw new Error('not a font kept here');
			this.font = await HouseProgram.readFont(EDITOR_FONTS[node.path]);
			this.redraw();
		} catch (error) {
			this.error(21);
		}
	}

	// ----- Messages and help -----------------------------------------------------------

	error(number, then = null) {
		this.errorNumber = number;
		this.afterError = then;
		this.mode = 'error';
		this.hold = null;
		this.redraw();
	}

	// HELP: about what the pointer is on, the menu line, or the message showing.
	openHelp() {
		// edite has no help screens: it says so on the message line (seen on
		// 4.10.05).
		if (this.french) {
			if (this.mode === 'edit' || this.mode === 'menu') {
				this.menu = null;
				this.error(28);
			}
			return;
		}
		let topic = null;
		if (this.mode === 'error') {
			topic = String(this.errorNumber);
		} else if (this.mode === 'menu') {
			topic = this.menu.help[Math.max(0, this.menu.line)];
		} else if (this.mode === 'edit') {
			const on = this.target();
			const clip = this.inClip;
			if (on.kind === 'text') topic = clip ? 'clip.text' : 'notebook.text';
			if (on.kind === 'header') topic = clip ? 'clip.header' : 'header';
			if (on.kind === 'counter') topic = 'counter';
			if (on.kind === 'icon') {
				topic = {
					pencil: 'pencil', door: 'door', fast: 'fast.scroll', slow: 'slow.scroll', glasses: 'glasses', paste: 'paste',
					replace: 'replace', xchange: 'ser.rep', jar: 'pencil.jar', garbage: 'clip.garbage',
					notebook: clip ? 'clip.notebook' : 'notebook', clipboard: clip ? 'clip.clipboard' : 'notebook.clip',
					scissors: clip ? 'clip.sciss' : 'scissors', camera: clip ? 'clip.camera' : 'camera'
				}[on.name];
			}
		}
		if (!topic) return;
		const { fs } = this.house;
		const node = fs.lookup('/help/editor/' + topic, fs.root);
		const lines = node && node.data ? EditorText.parse(node.data)
			: [EditorText.line('HELP:'), EditorText.line('The help screens are not on this disk.')];
		const pages = [];
		// 11 lines to a page, after the title (measured).
		for (let i = 1; i < lines.length; i += 11) pages.push(lines.slice(i, i + 11));
		while (pages.length > 1 && pages[pages.length - 1].every((line) => !line.t.trim())) pages.pop();
		this.help = { title: lines[0], pages: pages.length ? pages : [[]], page: 0, back: this.mode, px: this.x, py: this.y };
		// HELP ends a menu: the window takes its place.
		if (this.mode === 'menu') {
			this.help.back = 'edit';
			this.help.px = this.menu.px;
			this.help.py = this.menu.py;
			this.menu = null;
			this.swallow = true;
		}
		this.hold = null;
		this.mode = 'help';
		this.onHelpIcon(this.help.pages.length > 1 ? 'next' : 'notebook');
		this.redraw();
	}

	// Close at the right; arrows to the next and previous page beside it.
	helpIcons() {
		const { page, pages } = this.help;
		const icons = [{ name: 'notebook', x: 549 }];
		if (page < pages.length - 1) icons.unshift({ name: 'next', x: icons[0].x - 40 });
		if (page > 0) icons.unshift({ name: 'previous', x: icons[0].x - 40 });
		return icons;
	}

	onHelpIcon(name) {
		const icons = this.helpIcons();
		const icon = icons.find((i) => i.name === name) || icons[0];
		this.setPointer(icon.x + 22, 50);
	}

	confineHelp() {
		const left = this.helpIcons()[0].x;
		this.x = Math.max(left, Math.min(588, this.x));
		this.y = Math.max(42, Math.min(61, this.y));
		this.redraw();
	}

	useHelpIcon(name) {
		const help = this.help;
		if (name === 'notebook') {
			this.mode = help.back;
			this.help = null;
			this.setPointer(help.px, help.py);
		} else {
			help.page += name === 'next' ? 1 : -1;
			this.onHelpIcon(name);
		}
		this.redraw();
	}

	// ----- Keys --------------------------------------------------------------------------

	key(event) {
		const id = event.physicalKey || this.sim.dataKeyForCode(event.code);
		let key = event.key;
		// The ICON's RUBOUT is the PC's Delete key.
		if (key === 'Delete' || id === 'Rubout') key = 'Rubout';
		// HELP, and F1 on a real keyboard, which has no HELP key (invented).
		if (id === 'Help' || key === 'Help' || key === 'F1' && !event.physicalKey) {
			event.preventDefault?.();
			if (!event.repeat) this.openHelp();
			return;
		}
		// Ctrl+C would leave House at once; here it is the pencil's "exit editor",
		// so unsaved work gets its warning (invented).
		if (event.ctrlKey && (key === 'c' || key === 'C')) {
			event.preventDefault?.();
			if (this.mode === 'edit' && this.saved()) this.exit();
			return;
		}
		// The blank keys beside the trackball scroll while held; F11 and F12 are
		// in their places on the drawn keyboards. (On a real keyboard those two
		// belong to the browser.)
		if ((event.physicalKey === 'F11' || event.physicalKey === 'F12') && this.mode === 'edit') {
			event.preventDefault?.();
			if (!this.hold) this.startScroll(id === 'F12' ? 'fast' : 'slow');
			return;
		}
		const arrow = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[key];
		const printable = key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey;
		if (!arrow && !printable && !['Enter', 'Backspace', 'Rubout', 'Tab', 'Escape'].includes(key)) return;
		event.preventDefault?.();
		if (this.mode === 'box') {
			this.typeInBox(key);
			return;
		}
		if (arrow && this.mode !== 'error') {
			this.sim.cursorX = Math.max(0, Math.min(639, this.x + arrow[0]));
			this.sim.cursorY = Math.max(0, Math.min(479, (this.y + arrow[1]) * 2 + 1));
			this.rest = null;
			if (this.hold && this.hold.kind === 'text' && !this.inText) this.dragText(arrow[1]);
			this.track();
			return;
		}
		if (this.mode !== 'edit' || this.hold) return;
		const on = this.target();
		if (on.kind === 'text') {
			this.type(key);
		} else if (on.kind === 'header' && printable) {
			this.openBox('name', key);
		} else if (on.kind === 'counter' && printable) {
			this.openBox('line', key);
		} else if (on.kind === 'icon') {
			const kind = { paste: 'repeat', glasses: 'find', replace: 'replace', xchange: 'findAll' }[on.name];
			if (!kind || !printable && (kind === 'repeat' || key !== 'Enter' && key !== 'Escape')) return;
			this.openBox(kind);
			this.typeInBox(key);
		}
	}

	keyUp(event) {
		const id = event.physicalKey || this.sim.dataKeyForCode(event.code);
		if ((id === 'F11' || id === 'F12') && this.hold && this.hold.kind === 'scroll') {
			this.hold = null;
			this.redraw();
		}
	}

	type(key) {
		const doc = this.doc;
		let { l, c } = this.place();
		if (key === 'Escape') key = '\x1B';      // a character, as in House
		if (key === 'Tab') key = ' '.repeat(this.toTab(c));
		const just = doc.just;
		if (just && l >= just.start && l < just.start + just.count) {
			this.typeJustified(l, c, key);
			return;
		}
		const line = doc.lineAt(l);
		const moveArea = (by) => {
			if (just && l < just.start) just.start += by;
		};
		if (key === 'Enter') {
			doc.pad(l);
			doc.lines.splice(l, 1, EditorText.slice(line, 0, c), EditorText.slice(line, c));
			doc.shift(l + 1, 1);
			moveArea(1);
			this.touched();
			this.goTo(l + 1, 0);
		} else if (key === 'Backspace') {
			if (c === 0) return;                 // does not join lines (confirmed)
			if (c <= line.t.length) {
				doc.lines[l] = EditorText.join(EditorText.slice(line, 0, c - 1), EditorText.slice(line, c));
				this.touched();
			}
			this.goTo(l, c - 1);
		} else if (key === 'Rubout') {
			if (l >= doc.lines.length) return;
			if (c < line.t.length) {
				doc.lines[l] = EditorText.join(EditorText.slice(line, 0, c), EditorText.slice(line, c + 1));
			} else {
				// At or past the end: the next line comes up to the last
				// character, whatever the gap (confirmed).
				if (l + 1 >= doc.lines.length) return;
				if (line.t.length + doc.lines[l + 1].t.length > EDITOR_MAX_LINE) {
					this.error(1);
					return;
				}
				if (just && l + 1 === just.start) doc.just = null;
				doc.lines.splice(l, 2, EditorText.join(line, doc.lines[l + 1]));
				doc.shift(l + 1, -1);
				moveArea(-1);
			}
			this.touched();
		} else {
			if (Math.max(c, line.t.length) + key.length > EDITOR_MAX_LINE) {
				this.error(1);
				return;
			}
			doc.pad(l, c);
			const full = doc.lines[l];
			doc.lines[l] = EditorText.join(EditorText.slice(full, 0, c), EditorText.line(key), EditorText.slice(full, c));
			this.touched();
			this.goTo(l, c + key.length);
		}
	}

	// ----- Drawing --------------------------------------------------------------------------

	write(string, x, y, color = HOUSE_FG, font = this.font) {
		this.house.text(string, x, y, color, { raw: true, font });
	}

	writeInverse(string, x, y) {
		this.house.rect(x, y, string.length * 8, 10, HOUSE_FG);
		this.write(string, x, y, HOUSE_BG);
	}

	drawIcon(name, x, y, inverse) {
		const { house } = this;
		const fg = inverse ? HOUSE_BG : HOUSE_FG;
		house.rect(x, y, 40, 20, inverse ? HOUSE_FG : HOUSE_BG);
		if (HouseEditor.iconCache) {
			house.bitmap(HouseEditor.iconCache[name], x, y, fg);
			return;
		}
		const label = EDITOR_ICON_LABELS[name];
		house.rect(x + 3, y + 2, 34, 1, fg);
		house.rect(x + 3, y + 17, 34, 1, fg);
		house.rect(x + 3, y + 2, 1, 16, fg);
		house.rect(x + 36, y + 2, 1, 16, fg);
		house.text(label, x + 20 - label.length * 4, y + 5, fg);
	}

	// A box one pixel wide round the edge.
	outline(x, y, w, h) {
		const { house } = this;
		house.rect(x, y, w, h, HOUSE_BG);
		house.rect(x, y, w, 1, HOUSE_FG);
		house.rect(x, y + h - 1, w, 1, HOUSE_FG);
		house.rect(x, y, 1, h, HOUSE_FG);
		house.rect(x + w - 1, y, 1, h, HOUSE_FG);
	}

	get pointerHidden() {
		return this.mode === 'menu' || this.mode === 'error' || !!(this.hold && this.hold.kind === 'scroll');
	}

	// White on blue on highlighted text and icons too (measured).
	drawPointer(ctx) {
		EDITOR_POINTER.forEach((row, dy) => [...row].forEach((dot, dx) => {
			const x = this.x + dx - 2, y = this.y + dy - 1;
			if (dot === '.' || x < 0 || x > 639 || y < 0 || y > 239) return;
			ctx.fillStyle = dot === '#' ? HOUSE_FG : HOUSE_BG;
			ctx.fillRect(x, y * 2, 1, 2);
		}));
	}

	render() {
		const { house } = this;
		this.renderText();
		const on = this.mode === 'edit' ? this.target() : {};
		const lit = this.menu ? (this.menu.lines === EDITOR_PENCIL ? 'pencil' : 'jar')
			: this.hold ? this.hold.name : on.kind === 'icon' ? on.name : null;
		const end = this.inClip ? 480 : 440;
		// A message stays up behind its help window.
		const error = this.mode === 'error' || this.mode === 'help' && this.help.back === 'error';
		for (const icon of this.icons()) {
			if (icon.y && error) continue;
			this.drawIcon(icon.name, icon.x, icon.y, icon.name === lit);
		}
		// The bars beside the name. The name keeps the usual font (help screen).
		house.rect(40, 0, 2, 20, HOUSE_FG);
		house.rect(end, 0, 2, 20, lit === 'pencil' ? HOUSE_BG : HOUSE_FG);
		const cells = (end - 40) / 8;
		this.write(this.doc.name, 40 + Math.ceil((cells - this.doc.name.length) / 2) * 8, 5, HOUSE_FG, this.ownFont);
		house.rect(0, 20, 640, 1, HOUSE_FG);
		if (error) {
			house.rect(0, 219, 640, 21, HOUSE_BG);
			house.rect(0, 219, 640, 1, HOUSE_FG);
			house.rect(0, 225, 640, 10, HOUSE_FG);
			this.write((this.french ? EDITOR_FRENCH_MSG : EDITOR_MSG)[this.errorNumber], 0, 225, HOUSE_BG);
		} else if (!this.browse) {
			house.rect(0, 219, 640, 1, HOUSE_FG);
			this.renderCounter();
		}
		if (this.mode === 'menu') this.renderMenu();
		if (this.mode === 'box') this.renderBox();
		if (this.mode === 'help') this.renderHelp();
	}

	renderText() {
		const { house, doc } = this;
		for (let row = 0; row < this.rows; row++) {
			const l = doc.top + row;
			const y = EDITOR_TOP + row * 10;
			const line = doc.lineAt(l);
			const shown = line.t.slice(doc.left, doc.left + 80);
			this.write(shown, 0, y);
			for (let i = 0; i < shown.length; i++) {
				if (line.u[doc.left + i] === '1') house.rect(i * 8, y + 9, 8, 1, HOUSE_FG);
			}
			const just = doc.just;
			if (just && l >= just.start && l < just.start + just.count) {
				// Dots every fourth pixel between the margins (measured).
				const from = Math.max(0, (this.margins.left - 1 - doc.left) * 8);
				const to = Math.min(640, (this.margins.right - doc.left) * 8);
				for (let x = from + 3; x < to; x += 4) house.rect(x, y + 9, 1, 1, HOUSE_FG);
			}
			this.renderSelection(l, y, line);
		}
	}

	renderSelection(l, y, line) {
		const { doc, house } = this;
		const sel = doc.sel;
		if (!sel || l < sel.a.l || l > sel.b.l) return;
		const from = l === sel.a.l ? Math.max(0, (sel.a.c - doc.left) * 8) : 0;
		const whole = l < sel.b.l || doc.selTakesEnd();
		const to = whole ? 640 : Math.min(640, (sel.b.c + 1 - doc.left) * 8);
		if (to <= from) return;
		house.rect(from, y, to - from, 10, HOUSE_FG);
		const first = doc.left + from / 8;
		const shown = line.t.slice(first, doc.left + Math.ceil(to / 8));
		this.write(shown, from, y, HOUSE_BG);
		for (let i = 0; i < shown.length; i++) {
			if (line.u[first + i] === '1') house.rect(from + i * 8, y + 9, 8, 1, HOUSE_BG);
		}
	}

	renderCounter() {
		// It stands still while a menu, box or help window is open (measured).
		if (this.mode === 'edit' || !this.counted) this.counted = this.place();
		const { l, c } = this.counted;
		const number = (n) => String(n).padStart(5);
		if (this.french) {
			// 'ligne   13  col   38  taille    3' at x 360 (seen on 4.10.05).
			this.write('ligne' + number(l + 1) + '  col' + number(c + 1) + '  taille' + number(this.doc.lines.length), 360, 225);
			return;
		}
		this.write('line' + number(l + 1) + '  col' + number(c + 1) + '  size' + number(this.doc.lines.length), 368, 225);
	}

	renderMenu() {
		const m = this.menu;
		this.outline(m.x, m.y, m.w, m.h);
		m.shown.forEach((text, i) => {
			const y = m.y + 4 + i * 10;
			const x = m.x + 8 + Math.floor((m.cells - text.length) / 2) * 8;
			if (i === m.line) this.house.rect(m.x + 8, y, m.w - 16, 10, HOUSE_FG);
			this.write(text, x, y, i === m.line ? HOUSE_BG : HOUSE_FG);
		});
	}

	renderBox() {
		const box = this.box;
		this.outline(box.x, box.y, box.w, box.h);
		const cells = (box.w - 2) / 8;
		const x = box.x + 1;
		this.writeInverse(box.title, x + Math.floor((cells - 2 - box.title.length) / 2) * 8, box.y + 1);
		this.write('col' + String(box.at + 1).padStart(4), x + (cells - 8) * 8, box.y + 1);
		this.write(box.text.slice(0, cells), x, box.y + 11);
	}

	renderHelp() {
		const { house, help } = this;
		const { x } = this;
		house.rect(47, 41, 544, 160, HOUSE_BG);
		for (const y of [41, 62, 189, 200]) house.rect(47, y, 544, 1, HOUSE_FG);
		this.helpText(help.title, 72, 47);
		help.pages[help.page].forEach((line, i) => this.helpText(line, 72, 70 + i * 10));
		const count = `${help.page + 1} of ${help.pages.length}`;
		this.write(count, 576 - count.length * 8, 190);
		const icons = this.helpIcons();
		icons.forEach((icon) => {
			const inverse = x >= icon.x && x < icon.x + 40;
			house.rect(icon.x, 42, 40, 20, inverse ? HOUSE_FG : HOUSE_BG);
			const pictures = HouseEditor.iconCache;
			if (pictures) house.bitmap(pictures[icon.name], icon.x, 42, inverse ? HOUSE_BG : HOUSE_FG);
			else house.text(EDITOR_ICON_LABELS[icon.name], icon.x + 12, 47, inverse ? HOUSE_BG : HOUSE_FG);
		});
		// The line before the icons is part of the first one, and turns over with it.
		house.rect(icons[0].x, 42, 2, 20, x >= icons[0].x && x < icons[0].x + 40 ? HOUSE_BG : HOUSE_FG);
		house.rect(47, 41, 2, 160, HOUSE_FG);
		house.rect(589, 41, 2, 160, HOUSE_FG);
	}

	helpText(line, x, y) {
		const t = line.t.slice(0, 64);
		this.write(t, x, y);
		for (let i = 0; i < t.length; i++) if (line.u[i] === '1') this.house.rect(x + i * 8, y + 9, 8, 1, HOUSE_FG);
	}
}

window.HouseEditor = HouseEditor;
