class LogoProgram extends EmulatorProgram {
    static get emulatorConfig() {
        return {
            title: "PC Logo 4.01.04",
            baseUrl: "software/logo/",
            files: [
                "LOGO.EXE",
                "LOGO.HLP",
                "LOGO.PDT",
                "MUSIC.LGO",
                "SHAPES.LGO",
                "SQUIRAL.LGO",
                "CGALOGO1.PCX",
                "EGALOGO2.PCX",
                "HERCLOGO.PCX",
                "VGALOGO2.PCX"
            ],
            dosbox: {
                machine: "vga",
                memsize: 16,
                autoexec: [
                    "LOGO.EXE"
                ]
            },
            // Keep what the visitor saves, in their own browser.
            keepFiles: true,
            jsdos: { version: "5" }
        };
    }
}

window.ICON_PROGRAMS = window.ICON_PROGRAMS || {};
window.ICON_PROGRAMS[5] = LogoProgram;
