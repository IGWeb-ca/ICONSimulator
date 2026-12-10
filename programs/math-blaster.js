class MathBlasterProgram extends EmulatorProgram {
    static get emulatorConfig() {
        return {
            title: "Math Blaster!",
            baseUrl: "software/math-blaster/",
            files: [
				"ADD1",
				"ADD2",
				"ADD3",
				"ADD4",
				"ADD5",
				"BASICA.COM",
				"BLASTER.BAS",
				"C-BLAST.BAS",
				"C-PREVU.BAS",
				"COLOR.BAS",
				"COLOR.BAT",
				"DISP8300.TBL",
				"DISP8B00.TBL",
				"DIV1",
				"DIV2",
				"DIV3",
				"DIV4",
				"DIV5",
				"EDITOR.BAS",
				"FRA1",
				"FRA2",
				"FRA3",
				"FRA4",
				"FRA5",
				"M-BLAST.BAS",
				"M-PREVU.BAS",
				"MONO.BAS",
				"MONO.BAT",
				"MUL1",
				"MUL2",
				"MUL3",
				"MUL4",
				"MUL5",
				"PREMATH",
				"SUB1",
				"SUB2",
				"SUB3",
				"SUB4",
				"SUB5"
			],
            dosbox: {
                machine: "cga",
                memsize: 16,
                autoexec: [
                    // Math Blaster suggests drive A for its data disk: the
                    // same files are there too, so Enter works.
                    "mount a . -t floppy",
                    "call COLOR.BAT"
                ]
            },
            jsdos: {
                version: "8"
            }
        };
    }
}

window.ICON_PROGRAMS = window.ICON_PROGRAMS || {};
window.ICON_PROGRAMS[8] = MathBlasterProgram;