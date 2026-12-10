class CrossCountryProgram extends EmulatorProgram {

    static get emulatorConfig() {
        return {
            title: "Cross Country Canada",

            baseUrl:
                "software/crosscanada/",

            files: [
                "CCAN/AUTHOR.EXE",
                "CCAN/C2.EXE",
                "CCAN/CCAN.EXE",
                "CCAN/CCANDEMO.EXE",
                "CCAN/CCANPARM.DAT",
                "CCAN/CONFIG.EXE",
                "CCAN/XDATA.DAT",
                "CCAN/XGR.DAT",
                "CCAN/CCANDAT/EG.DAT",
                "CCAN/CCANDAT/SAMPLE.UMG",
                "CCAN/CCANDAT/TABLE0"
            ],

            dosbox: {
				machine: "cga",
				memsize: 16,
				autoexec: [
					"cd \\CCAN",
					"C2.EXE"
				]
			},

            // Keep what the visitor saves, in their own browser.
            keepFiles: true,
            jsdos: {
                version: "8"
            }
        };
    }
}

window.ICON_PROGRAMS =
    window.ICON_PROGRAMS || {};

window.ICON_PROGRAMS[2] =
    CrossCountryProgram;