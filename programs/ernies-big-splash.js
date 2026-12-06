class ErniesBigSplashProgram extends EmulatorProgram {

    static get emulatorConfig() {
        return {
            title: "Ernie's Big Splash",

            baseUrl:
                "software/ernies-big-splash/",

            files: [
                "BIRD.HDR",
                "BIRD_O.VOL",
                "BOT.HDR",
                "BOX_O.BOT",
                "BOX_O.DEF",
                "BOX_O.HRZ",
                "BOX_O.PAL",
                "BOX_O.TOP",
                "BOX_O.VRT",
                "DEF.HDR",
                "HORZ.HDR",
                "PAL.HDR",
                "SPLASH.HDR",
                "SPLASH.LIB",
                "SPLASH.MUS",
                "TOP.HDR",
                "TUTOR_O.LIB",
                "VERT.HDR",
                "YN.LIB",
                "CTW.EXE"
            ],

            dosbox: {
                machine: "cga",
                autoexec: [
                    "CTW.EXE"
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

window.ICON_PROGRAMS[3] =
    ErniesBigSplashProgram;
