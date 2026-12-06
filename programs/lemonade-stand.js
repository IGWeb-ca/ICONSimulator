class LemonadeStandProgram extends EmulatorProgram {

    static get emulatorConfig() {
        return {
            title: "Lemonade Stand",

            baseUrl:
                "software/lemonade-stand/",

            files: [
                "LEMONADE.EXE"
            ],

            dosbox: {
                machine: "vga",
                autoexec: [
                    "LEMONADE.EXE"
                ]
            },

            jsdos: {
                version: "8"
            }
        };
    }
}

window.ICON_PROGRAMS =
    window.ICON_PROGRAMS || {};

window.ICON_PROGRAMS[4] =
    LemonadeStandProgram;
