// Icon-QNX accent composition (Unisys/Burroughs ICON)
//
// Source of truth for the VERIFIED table below: GNU recode 3.7.14, src/iconqnx.c
// ("Unisys' Icon way to represent diacritics with code 25 escape sequences,
// under the system QNX"). A composed character is a 3-byte sequence:
//
//     ESC (byte 25)  +  accent letter  +  base letter
//
// e.g. "é" is 25,'B','e'  ("escape, acute, e").
//
// WHAT IS VERIFIED vs. INFERRED
//   * VERIFIED (documented in recode): accent letters A, B, C, H, K and the 15
//     combinations in ICON_ACCENT_TABLE. recode only documents combinations that
//     exist in CP437, so the real ICON may have supported more.
//   * INFERRED (not in recode): the letters for the other keycap glyphs. The five
//     verified letters line up exactly with the ISO 6937 non-spacing diacritic
//     positions (letter = 'A' + (code - 0xC1): grave C1=A, acute C2=B,
//     circumflex C3=C, diaeresis C8=H, cedilla CB=K), so the remaining letters
//     are extrapolated from that pattern. The ISO 6937 positions themselves were
//     recalled from memory. Treat all of this as a hypothesis until confirmed
//     against real hardware or documentation.
//
// Invalid combinations (an accent followed by a letter with no composed form)
// are a DESIGN CHOICE here, not documented ICON behaviour: the accent is dropped
// and the base letter passes through unchanged.

const ICON_ESCAPE = 25;

// Verified compositions from iconqnx.c. Each entry: [unicode char, CP437 byte].
const ICON_ACCENT_TABLE = {
    A: { name: 'grave',      combos: { a: ['à', 133], e: ['è', 138], u: ['ù', 151] } },
    B: { name: 'acute',      combos: { e: ['é', 130], E: ['É', 144] } },
    C: { name: 'circumflex', combos: { a: ['â', 131], e: ['ê', 136], i: ['î', 140],
                                      o: ['ô', 147], u: ['û', 150] } },
    H: { name: 'diaeresis',  combos: { e: ['ë', 137], i: ['ï', 139], u: ['ü', 129] } },
    K: { name: 'cedilla',    combos: { c: ['ç', 135], C: ['Ç', 128] } },
};

// All 12 diacritics printed on the ICON 2 keycaps. 'verified' = documented in recode.
const ICON_ACCENT_NAMES = {
    grave:      { letter: 'A', iso6937: 0xC1, verified: true  },
    acute:      { letter: 'B', iso6937: 0xC2, verified: true  },
    circumflex: { letter: 'C', iso6937: 0xC3, verified: true  },
    tilde:      { letter: 'D', iso6937: 0xC4, verified: false },
    macron:     { letter: 'E', iso6937: 0xC5, verified: false },
    breve:      { letter: 'F', iso6937: 0xC6, verified: false },
    dotAbove:   { letter: 'G', iso6937: 0xC7, verified: false },
    diaeresis:  { letter: 'H', iso6937: 0xC8, verified: true  },
    ring:       { letter: 'J', iso6937: 0xCA, verified: false },
    cedilla:    { letter: 'K', iso6937: 0xCB, verified: true  },
    ogonek:     { letter: 'N', iso6937: 0xCE, verified: false },
    caron:      { letter: 'O', iso6937: 0xCF, verified: false },
};

// The six grey dead keys on the ICON 2 keyboard, by data-key. Each keycap carries
// two glyphs (shifted on top, unshifted below). A click gives the unshifted
// accent; with Shift held (on the real keyboard, or a latched on-screen Shift)
// it gives the shifted one.
const ICON_DEAD_KEYS = {
    DeadKey1: { unshifted: 'cedilla',    shifted: 'breve'    },   // \u02D8 / \u00B8
    DeadKey2: { unshifted: 'circumflex', shifted: 'macron'   },   // \u00AF / \u02C6
    DeadKey3: { unshifted: 'tilde',      shifted: 'ogonek'   },   // \u02DB / \u02DC
    DeadKey4: { unshifted: 'acute',      shifted: 'ring'     },   // \u02DA / \u00B4
    DeadKey5: { unshifted: 'grave',      shifted: 'caron'    },   // \u02C7 / `
    DeadKey6: { unshifted: 'diaeresis',  shifted: 'dotAbove' },   // \u00B7 / \u00A8
    // CEMCORP keyboard: the single ^ / \u00A8 dead key beside \u00C9 and \u00C7 (keycap shows
    // ^ on top, \u00A8 below). Which glyph is the unshifted one is an assumption that
    // follows the ICON 2 convention of the lower glyph being unshifted.
    CircumflexDiaeresis: { unshifted: 'diaeresis', shifted: 'circumflex' },
    // CEMCORP keyboard: the 00DF / grave key beside Enter. Shift types 00DF, which is not
    // an accent. That the grave is a dead key is an assumption: the keyboard has
    // no other way to type 00E0, 00E8 and 00F9.
    GraveEszett: { unshifted: 'grave', shifted: null },
};

// The combining mark for each accent letter.
const ICON_COMBINING = { A: '\u0300', B: '\u0301', C: '\u0302', D: '\u0303', H: '\u0308', K: '\u0327' };

// INFERRED: an accented letter that recode does not list, but that the ICON's
// own standard font draws (ICON_STANDARD_A1 in bitmap-font.js, taken from the
// disk's font), such as the capitals À Â Ê Î Ô Û È Ù Ë Ï Ü, is taken to
// compose the same way. Returns the character, or null.
function iconFontComposed(accent, base) {
    const mark = ICON_COMBINING[accent];
    if (!mark || !/^[A-Za-z]$/.test(base)) return null;
    const char = (base + mark).normalize('NFC');
    if (char.length !== 1) return null;
    const font = typeof ICON_STANDARD_A1 !== 'undefined' ? ICON_STANDARD_A1 : '';
    return font.includes(char) ? char : null;
}

class IconAccentComposer {
    constructor() {
        this.pending = null;     // accent LETTER (e.g. 'B') awaiting a base letter
        this.pendingTag = null;  // which dead key armed it (e.g. 'DeadKey4'), for UI
        this.onChange = null;    // optional callback(pendingLetter, pendingTag)
    }

    _changed() {
        if (typeof this.onChange === 'function') this.onChange(this.pending, this.pendingTag);
    }

    // Arm by accent letter. A second dead key before a base letter replaces the first.
    pressAccent(letter, tag = null) {
        this.pending = letter;
        this.pendingTag = tag;
        this._changed();
        return true;
    }

    // Arm by physical dead key (a key in ICON_DEAD_KEYS). Returns false if unknown.
    pressDeadKey(tag, shifted = false) {
        const def = ICON_DEAD_KEYS[tag];
        if (!def) return false;
        return this.pressAccent(ICON_ACCENT_NAMES[shifted ? def.shifted : def.unshifted].letter, tag);
    }

    cancel() {
        if (this.pending === null) return;
        this.pending = null;
        this.pendingTag = null;
        this._changed();
    }

    // Feed the next typed base character.
    // Returns { text, composed, rejectedAccent? }:
    //   composed=true   -> text is the accented character
    //   composed=false  -> text is the base char unchanged; rejectedAccent is set
    //                      if a pending accent had no valid composed form
    compose(base) {
        if (!this.pending) return { text: base, composed: false };
        const accent = this.pending;
        this.pending = null;
        this.pendingTag = null;
        this._changed();
        const entry = ICON_ACCENT_TABLE[accent];
        const hit = entry && entry.combos[base];
        if (hit) return { text: hit[0], composed: true };
        const drawn = iconFontComposed(accent, base);
        if (drawn) return { text: drawn, composed: true };
        return { text: base, composed: false, rejectedAccent: accent };
    }
}

// --- Raw Icon-QNX sequences (for future file I/O / program use, and testing) ---

// Reverse index: composed character -> { accent, base, cp437 }
const ICON_COMPOSED_INDEX = (() => {
    const idx = {};
    for (const [accent, entry] of Object.entries(ICON_ACCENT_TABLE)) {
        for (const [base, [ch, cp437]] of Object.entries(entry.combos)) {
            idx[ch] = { accent, base, cp437 };
        }
    }
    return idx;
})();

// Unicode text -> Icon-QNX byte string (composed chars become ESC+accent+base).
function encodeIconQNX(text) {
    let out = '';
    for (const ch of text) {
        const hit = ICON_COMPOSED_INDEX[ch];
        out += hit ? String.fromCharCode(ICON_ESCAPE) + hit.accent + hit.base : ch;
    }
    return out;
}

// Icon-QNX byte string -> Unicode text. Unrecognised sequences pass through
// literally (mirrors recode's behaviour of re-emitting ESC + accent + char).
function decodeIconQNX(str) {
    let out = '';
    for (let i = 0; i < str.length; i++) {
        if (str.charCodeAt(i) === ICON_ESCAPE && i + 2 < str.length) {
            const entry = ICON_ACCENT_TABLE[str[i + 1]];
            const hit = entry && entry.combos[str[i + 2]];
            if (hit) { out += hit[0]; i += 2; continue; }
        }
        out += str[i];
    }
    return out;
}

if (typeof window !== 'undefined') {
    window.ICON_ACCENT_TABLE = ICON_ACCENT_TABLE;
    window.ICON_ACCENT_NAMES = ICON_ACCENT_NAMES;
    window.ICON_DEAD_KEYS = ICON_DEAD_KEYS;
    window.IconAccentComposer = IconAccentComposer;
    window.encodeIconQNX = encodeIconQNX;
    window.decodeIconQNX = decodeIconQNX;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        ICON_ESCAPE, ICON_ACCENT_TABLE, ICON_ACCENT_NAMES, ICON_DEAD_KEYS, ICON_COMPOSED_INDEX,
        IconAccentComposer, encodeIconQNX, decodeIconQNX,
    };
}
