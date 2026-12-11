// Printed by DOS after a program ends, as the last line of its autoexec. js-dos
// doesn't report that DOS has finished, so EmulatorProgram watches for this.
const DOS_FINISHED = "~ICON-DOS-FINISHED~";

// Files that DOS programs have saved, kept in the visitor's own browser
// (IndexedDB). There is one entry per program: a Map from path to contents of
// the files that are new or differ from the ones on the server.
const SavedFiles = {
    // Saves still being written. A relaunch waits for them.
    pending: new Map(),

    async run(mode, action) {
        const db = await new Promise((resolve, reject) => {
            const request = indexedDB.open("icon-simulator", 1);
            request.onupgradeneeded = () =>
                request.result.createObjectStore("saved-files");
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });

        try {
            return await new Promise((resolve, reject) => {
                const transaction = db.transaction("saved-files", mode);
                const request = action(transaction.objectStore("saved-files"));
                transaction.oncomplete = () => resolve(request.result);
                transaction.onerror = () => reject(transaction.error);
                transaction.onabort = () => reject(transaction.error);
            });
        } finally {
            db.close();
        }
    },

    async load(key) {
        await this.pending.get(key);
        return this.run("readonly", (store) => store.get(key));
    },

    store(key, files) {
        return this.run("readwrite", (store) => store.put(files, key));
    }
};

class EmulatorProgram extends Program {
    constructor(simulator) {
        super(simulator);

        this.container = null;
        this.emulatorCanvas = null;
        this.emulatorCtx = null;
        this.emulatorFont = null;

        // Active emulator backend
        this.emulatorType = null;
        this.viceModule = null;
        this.viceFrame = null;
        this.viceAudioContext = null;
        this.viceKeypressForwarder = null;

        // Reused for every DOS video frame: an ImageData the size of the
        // emulator's screen, and the same pixels as 32-bit values.
        this.frameImage = null;
        this.framePixels = null;

        this.ci = null;

        this.starting = false;
        this.stopping = false;
        // Set once stop() has run. Program instances are single-use, so an
        // asynchronous start() that is still loading checks this after each
        // await and abandons the launch instead of starting an orphaned
        // emulator in the background.
        this.stopped = false;

        this.pressedKeyCodes = new Set();

        // For programs with keepFiles: the files as they are on the server,
        // and the timer that saves regularly.
        this.originalFiles = new Map();
        this.saveTimer = null;

        // Web Audio state
        this.audioContext = null;
        this.audioGain = null;
        this.audioSampleRate = 44100;
        this.audioNextTime = 0;
        this.audioResumeHandler = null;
		this.volume =
			Number.isFinite(this.simulator.emulatorVolume)
				? this.simulator.emulatorVolume
				: 0.30;
    }

    /*
     * ------------------------------------------------------------------------
     * Emulator configuration
     * ------------------------------------------------------------------------
     *
     * Derived programs normally only need to provide:
     *
     * static get emulatorConfig() {
     *     return {
     *         title: "...",
     *         baseUrl: "...",
     *         files: [...],
     *         dosbox: {
     *             autoexec: [...]
     *         },
     *         jsdos: {
     *             version: "8"
     *         }
     *     };
     * }
     */

    static get emulatorConfig() {
        throw new Error(
            "Derived emulator program must define emulatorConfig."
        );
    }

    getEmulatorConfig() {
        const config = this.constructor.emulatorConfig;

        if (!config || typeof config !== "object") {
            throw new Error(
                "Invalid emulator configuration."
            );
        }

        return config;
    }

    // Shown after the title on the menu.
    static get menuKind() {
        return this.emulatorConfig.emulator?.type === "vice" ? "C64" : "DOS";
    }

    getEmulatorTitle() {
        const config = this.getEmulatorConfig();

        return config.title || this.constructor.name;
    }
	
	getEmulatorType(config = this.getEmulatorConfig()) {
        const type = config.emulator?.type || "dosbox";
        return String(type).toLowerCase();
    }

    /*
     * Asset locations.
     *
     * All paths are relative, resolved against the simulator page itself,
     * so the simulator works from any folder on any host. A deployment can
     * keep the emulator runtimes and/or the software somewhere else by
     * defining, before the scripts load:
     *
     *     window.ICON_CONFIG = {
     *         runtimeBase:  "https://example.com/icon/",   // js-dos/ and vice/ live here
     *         softwareBase: "https://example.com/icon/"    // software/ lives here
     *     };
     *
     * (A different host must allow cross-origin requests for those files.)
     */

    static resolveAsset(path, baseKey) {
        const config = window.ICON_CONFIG || {};
        const base = config[baseKey]
            ? new URL(config[baseKey], document.baseURI).href
            : document.baseURI;
        return new URL(path, base).href;
    }

    static get EMULATORS_SCRIPT() {
        return EmulatorProgram.resolveAsset("js-dos/emulators/emulators.js", "runtimeBase");
    }

    static get EMULATORS_PATH() {
        return EmulatorProgram.resolveAsset("js-dos/emulators/", "runtimeBase");
    }

	static get VICE_SCRIPT() {
        return EmulatorProgram.resolveAsset("vice/x64.js", "runtimeBase");
    }

    /*
     * ------------------------------------------------------------------------
     * Start / stop lifecycle
     * ------------------------------------------------------------------------
     */

    async start() {
        if (this.starting || this.ci) {
            return;
        }

        this.starting = true;
        this.stopping = false;

        const startTime = performance.now();
        const title = this.getEmulatorTitle();

        // Keep the normal ICON canvas available for the initial status/error
        // display until the emulator viewport is created.
        this.clearScreen();
        this.drawText(
            `Starting ${title}...`,
            16,
            16
        );

        try {
            const config = this.getEmulatorConfig();
            const emulatorType = this.getEmulatorType(config);

            this.emulatorType = emulatorType;

            if (emulatorType === "vice") {
                await this.startViceBackend(config);
                this.starting = false;
                return;
            }

            if (emulatorType !== "dosbox") {
                throw new Error(
                    `Unsupported emulator backend: ${emulatorType}`
                );
            }

            this.createEmulatorCanvas();
            this.showEmulatorStatus(
                `Loading ${title}...`
            );

            // The emulator may already be here: see preload().
            await EmulatorProgram.loadDosRuntime((bytes) => {
                this.showDownload("DOS emulator", bytes);
            });

            if (this.stopped) {
                return;
            }

            this.showEmulatorStatus(
                `Loading ${title}...`
            );

            const initFs =
                await this.buildInitFs(config);

            if (this.stopped) {
                return;
            }

            this.showEmulatorStatus(
                `Launching ${title}...`
            );

            // Leave the loading screen up long enough to read.
            await this.waitUntil(startTime + 1500);

            if (this.stopped) {
                return;
            }

            this.ci =
                await emulators.dosboxWorker(initFs);

            if (this.stopped) {
                const ci = this.ci;
                this.ci = null;

                if (ci) {
                    await this.exitEmulator(ci);
                }

                return;
            }

            this.attachEmulatorEvents();

			this.syncInitialEmulatorFrame();

			this.initAudio();

			// DOS starts with its Caps Lock off.
			if (this.simulator.capsLock) {
				this.ci.sendKeyEvent(EmulatorProgram.DOS_KEYS.CapsLock, true);
				this.ci.sendKeyEvent(EmulatorProgram.DOS_KEYS.CapsLock, false);
			}

			if (config.keepFiles) {
				// In case the page is closed without leaving the program.
				this.saveTimer =
					setInterval(() => this.saveFiles(this.ci), 15000);
			}

			this.starting = false;

            console.log(
                `[ICON Emulator] ${title} started.`
            );
        } catch (error) {
            this.starting = false;

            if (this.stopped) {
                return;
            }

            console.error(
                `[ICON Emulator] ${title} startup failed:`,
                error
            );

            this.stopAudio();
            this.ci = null;
            this.destroyViewport();

            this.clearScreen();

            this.drawText(
                `${title} could not be started.`,
                16,
                40
            );

            this.drawText(
                String(error),
                16,
                64
            );
        }
    }

    stop() {
        if (this.stopping) {
            return;
        }

        this.stopping = true;
        this.stopped = true;
        this.starting = false;

        const ci = this.ci;
        this.ci = null;

        this.pressedKeyCodes.clear();

        this.stopAudio();

        /*
         * Destroy the visible emulator viewport immediately.
         *
         * ProgramManager.stop() is synchronous, so the ICON menu can be
         * restored immediately without waiting for the emulator worker.
         * The actual js-dos shutdown is allowed to complete in the
         * background.
         */
        this.destroyViewport();

        clearInterval(this.saveTimer);

        if (ci) {
            this.saveFiles(ci).then(() => this.exitEmulator(ci)).catch((error) => {
                console.warn(
                    "[ICON Emulator] Error while stopping emulator:",
                    error
                );
            });
        }
		
        this.exitViceRuntime();

        this.stopping = false;
    }

    waitUntil(time) {
        return new Promise((resolve) => {
            setTimeout(resolve, time - performance.now());
        });
    }

    /*
     * Keep the files a program has saved, if its configuration asks for it
     * (keepFiles). Never throws: a program still has to close if its files
     * can't be kept.
     */
    async saveFiles(ci) {
        const { keepFiles, baseUrl } = this.getEmulatorConfig();

        if (!keepFiles || !ci) {
            return;
        }

        const previous = SavedFiles.pending.get(baseUrl);

        const save = (async () => {
            await previous;

            try {
                // js-dos never answers if it has crashed, so don't wait forever.
                const files = await Promise.race([
                    this.readChangedFiles(ci),
                    this.waitUntil(performance.now() + 5000)
                ]);

                if (files) {
                    await SavedFiles.store(baseUrl, files);
                }
            } catch (error) {
                console.warn("[ICON Emulator] Files not kept:", error);
            }
        })();

        SavedFiles.pending.set(baseUrl, save);
        await save;
    }

    // The files on the DOS C: drive that are new or differ from the server's.
    // A server file that was deleted isn't recorded, so it comes back.
    async readChangedFiles(ci) {
        const paths = [];
        const list = (node, path) => {
            for (const child of node.nodes || []) {
                if (child.name === ".jsdos") continue;
                if (child.nodes) list(child, `${path}${child.name}/`);
                else paths.push(path + child.name);
            }
        };
        list(await ci.fsTree(), "");

        const files = new Map();
        for (const path of paths) {
            const contents = await ci.fsReadFile(path);
            const original = this.originalFiles.get(path);
            if (
                original?.length !== contents.length ||
                original.some((byte, i) => byte !== contents[i])
            ) {
                files.set(path, contents);
            }
        }
        return files;
    }

    async exitEmulator(ci) {
        if (!ci) {
            return;
        }

        try {
            if (typeof ci.exit === "function") {
                await ci.exit();
            } else if (typeof ci.stop === "function") {
                ci.stop();
            }
        } catch (error) {
            console.warn(
                "[ICON Emulator] Emulator exit error:",
                error
            );
        }
    }

    /*
     * ------------------------------------------------------------------------
     * js-dos runtime
     * ------------------------------------------------------------------------
     */

    /*
     * Download and compile the DOS emulator. It is shared by every DOS program
     * and needed only once per visit; a failed download is tried again at the
     * next launch. onProgress is told how many bytes have arrived.
     */
    static loadDosRuntime(onProgress = null) {
        EmulatorProgram.dosRuntimeProgress = onProgress;

        EmulatorProgram.dosRuntime ??=
            EmulatorProgram.fetchDosRuntime().catch((error) => {
                EmulatorProgram.dosRuntime = null;

                // js-dos remembers the failure too, in both of these places.
                if (window.emulators) {
                    emulators.wasmModulesPromise = undefined;
                }
                window.compiled = undefined;
                document.querySelector("script[data-js-dos]")?.remove();
                window.emulators = undefined;

                throw error;
            });

        return EmulatorProgram.dosRuntime;
    }

    // Fetch the DOS emulator ahead of time, so the first DOS program starts
    // sooner. Skipped when the browser asks sites to save data.
    static preload() {
        if (navigator.connection?.saveData) return;
        EmulatorProgram.loadDosRuntime().catch((error) => {
            console.warn("[ICON Emulator] Preload failed:", error);
        });
    }

    static async fetchDosRuntime() {
        await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.dataset.jsDos = "";
            script.src = EmulatorProgram.EMULATORS_SCRIPT;
            script.onload = resolve;
            script.onerror = () => {
                reject(new Error("Unable to load js-dos emulators runtime."));
            };
            document.head.appendChild(script);
        });

        emulators.pathPrefix = EmulatorProgram.EMULATORS_PATH;

        // js-dos downloads its .wasm with XMLHttpRequest and has no progress
        // callback, so listen in on that one request.
        const originalOpen = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (method, url, ...rest) {
            if (/wdosbox\.wasm$/.test(url)) {
                this.addEventListener("progress", (event) => {
                    EmulatorProgram.dosRuntimeProgress?.(event.loaded);
                });
            }
            return originalOpen.call(this, method, url, ...rest);
        };

        try {
            const modules = await emulators.wasmModules();
            await modules.dosbox();
        } finally {
            XMLHttpRequest.prototype.open = originalOpen;
        }

        console.log(
            "[ICON Emulator] js-dos runtime:",
            emulators.version || "loaded"
        );
    }

    // Download a file, reporting the bytes received so far.
    static async download(url, onProgress) {
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(
                `Unable to load ${url} ` +
                `(${response.status} ${response.statusText}).`
            );
        }

        const reader = response.body.getReader();
        const chunks = [];
        let bytes = 0;

        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            bytes += value.length;
            onProgress(bytes);
        }

        return new Blob(chunks, { type: "text/javascript" });
    }

    showDownload(what, bytes) {
        if (this.stopped) return;

        this.showEmulatorStatus(
            `Loading ${this.getEmulatorTitle()}... ` +
            `(${what}: ${Math.round(bytes / 1024)} KB)`
        );
    }

    /*
     * ------------------------------------------------------------------------
     * Filesystem construction
     * ------------------------------------------------------------------------
     */

    async buildInitFs(config) {
        const files = Array.isArray(config.files)
            ? config.files
            : [];

        // Fetch several files at once, keeping them in their listed order.
        const initFs = new Array(files.length);
        let next = 0;
        const fetchFiles = async () => {
            while (next < files.length && !this.stopped) {
                const index = next++;
                try {
                    initFs[index] = await this.buildFileEntry(config, files[index]);
                } catch (error) {
                    next = files.length;   // the launch has failed: fetch no more
                    throw error;
                }
            }
        };
        await Promise.all(Array.from({ length: 6 }, fetchFiles));

        if (config.keepFiles && !this.stopped) {
            for (const { path, contents } of initFs) {
                // A copy: js-dos may take the original away to its worker.
                this.originalFiles.set(path, contents.slice());
            }

            // The visitor's own files from last time replace the server's.
            try {
                const saved = await SavedFiles.load(config.baseUrl) || [];
                for (const [path, contents] of saved) {
                    const entry = initFs.find((file) => file.path === path);
                    if (entry) entry.contents = contents;
                    else initFs.push({ path, contents });
                }
            } catch (error) {
                console.warn("[ICON Emulator] No saved files:", error);
            }
        }

        initFs.push({
            dosboxConf:
                this.buildDosboxConfig(config),

            jsdosConf: {
                version: "8",
                ...(config.jsdos || {})
            }
        });

        return initFs;
    }

    async buildFileEntry(config, definition) {
        if (typeof definition === "string") {
            return {
                path: definition,
                contents:
                    await this.fetchEmulatorFile(
                        config,
                        definition
                    )
            };
        }

        if (
            !definition ||
            typeof definition !== "object"
        ) {
            throw new Error(
                "Invalid emulator filesystem entry."
            );
        }

        const source =
            definition.source ||
            definition.path;

        const path =
            definition.path ||
            definition.source;

        if (!source || !path) {
            throw new Error(
                "Emulator filesystem entries require a path."
            );
        }

        if (
            Object.prototype.hasOwnProperty.call(
                definition,
                "contents"
            )
        ) {
            return {
                path,
                contents: definition.contents
            };
        }

        return {
            path,
            contents:
                await this.fetchEmulatorFile(
                    config,
                    source
                )
        };
    }

    async fetchEmulatorFile(config, relativePath) {
        const baseUrl =
            EmulatorProgram.resolveAsset(
                (config.baseUrl || ".").replace(/\/?$/, "/"),
                "softwareBase"
            );

        const url =
            new URL(
                relativePath.replace(/^\/+/, ""),
                baseUrl
            ).href;

        console.log(
            "[ICON Emulator] Loading",
            relativePath,
            "..."
        );

        const response =
            await fetch(url);

        if (!response.ok) {
            throw new Error(
                `Unable to load ${relativePath} ` +
                `(${response.status} ${response.statusText}).`
            );
        }

        return new Uint8Array(
            await response.arrayBuffer()
        );
    }

    /*
     * ------------------------------------------------------------------------
     * DOSBox configuration
     * ------------------------------------------------------------------------
     */

    buildDosboxConfig(config) {
        /*
         * Allow a program to provide a complete raw DOSBox configuration
         * when something unusual is required.
         */
        if (typeof config.dosboxConf === "string") {
            return config.dosboxConf;
        }

        const dosbox =
            config.dosbox || {};

        const lines = [];

        const dosboxSettings = {
            ...dosbox
        };

        delete dosboxSettings.autoexec;

        const settings =
            Object.entries(dosboxSettings);

        if (settings.length > 0) {
            lines.push("[dosbox]");

            for (const [key, value] of settings) {
                lines.push(
                    `${key}=${value}`
                );
            }

            lines.push("");
        }

        if (
			Array.isArray(dosbox.autoexec)
		) {
			lines.push("[autoexec]");

			// The filesystem supplied through the emulator configuration
			// becomes the DOS C: drive by default.
			lines.push("mount c .");
			lines.push("c:");

			for (const line of dosbox.autoexec) {
				lines.push(String(line));
			}

			lines.push(`@echo ${DOS_FINISHED}`);
		}

        return lines.join("\n");
    }

    /*
     * ------------------------------------------------------------------------
     * Emulator viewport
     * ------------------------------------------------------------------------
     */

    createEmulatorCanvas() {
        if (this.emulatorCanvas) {
            return;
        }

        const parent =
            this.canvas.parentElement;

        if (!parent) {
            throw new Error(
                "ICON screen canvas has no parent element."
            );
        }

        const style =
            getComputedStyle(this.canvas);

        this.container =
            document.createElement("div");

        this.container.className =
            "icon-emulator";

        this.container.style.position =
            "absolute";

        this.container.style.left =
            style.left;

        this.container.style.top =
            style.top;

        this.container.style.width =
            style.width;

        this.container.style.height =
            style.height;

        this.container.style.zIndex =
            "10";

        this.container.style.background =
            "#000";

        this.container.style.overflow =
            "hidden";

        this.container.style.opacity =
			style.opacity;

		this.emulatorCanvas =
			document.createElement("canvas");

		this.emulatorCanvas.className =
			"icon-emulator-canvas";

		this.emulatorCanvas.style.opacity =
			"1";

        /*
         * The emulator's initial framebuffer is independent of the
         * simulator's real ICON canvas.
         */
        this.emulatorCanvas.width =
            this.canvas.width;

        this.emulatorCanvas.height =
            this.canvas.height;

        this.emulatorCanvas.style.display =
            "block";

        this.emulatorCanvas.style.width =
            "100%";

        this.emulatorCanvas.style.height =
            "100%";
			
		this.emulatorCanvas.style.objectFit =
            "contain";

        this.emulatorCanvas.style.objectPosition =
            "center";

        this.emulatorCanvas.style.imageRendering =
            "pixelated";

        this.emulatorCanvas.style.pointerEvents =
            "none";

        this.emulatorCtx =
			this.emulatorCanvas.getContext(
				"2d",
				{ alpha: false }
			);

		this.emulatorCtx.imageSmoothingEnabled =
			false;

		/*
		 * Use the same ICON bitmap font as the real simulator screen,
		 * but render it into the emulator canvas context.
		 */
		this.emulatorFont =
			new BitmapFont(this.emulatorCtx, this.font);

		this.container.appendChild(
			this.emulatorCanvas
		);

        parent.appendChild(
            this.container
        );

        /*
         * The simulator's actual ICON framebuffer remains untouched.
         */
        this.canvas.style.visibility =
            "hidden";
    }

    destroyViewport() {
        // Already removed. An emulator can report its exit after another
        // program has started, whose screen must be left alone.
        if (!this.container) {
            return;
        }

        this.container.remove();

        this.container = null;
        this.emulatorCanvas = null;
        this.emulatorCtx = null;
		this.emulatorFont = null;
        this.frameImage = null;
        this.framePixels = null;

        this.canvas.style.visibility =
            "visible";
    }

    resizeEmulatorCanvas(width, height) {
        if (
            !this.emulatorCanvas ||
            !this.emulatorCtx
        ) {
            return;
        }

        if (
            this.emulatorCanvas.width !== width ||
            this.emulatorCanvas.height !== height
        ) {
            this.emulatorCanvas.width =
                width;

            this.emulatorCanvas.height =
                height;

            this.emulatorCtx.imageSmoothingEnabled =
                false;
        }
    }

    drawEmulatorFrame(rgba, rgb) {
        if (
            !this.emulatorCanvas ||
            !this.emulatorCtx
        ) {
            return;
        }

        const { width, height } = this.emulatorCanvas;

        if (
            !this.frameImage ||
            this.frameImage.width !== width ||
            this.frameImage.height !== height
        ) {
            this.frameImage =
                this.emulatorCtx.createImageData(width, height);
            this.framePixels =
                new Uint32Array(this.frameImage.data.buffer);
        }

        const pixels = this.framePixels;

        if (rgba && rgba.length === pixels.length * 4) {
            this.frameImage.data.set(rgba);
        } else if (rgb && rgb.length === pixels.length * 3) {
            // One opaque pixel at a time: alpha, blue, green, red.
            for (let i = 0, j = 0; j < pixels.length; i += 3, j++) {
                pixels[j] =
                    0xff000000 |
                    rgb[i + 2] << 16 |
                    rgb[i + 1] << 8 |
                    rgb[i];
            }
        } else {
            return;
        }

        this.emulatorCtx.putImageData(this.frameImage, 0, 0);
    }

    showEmulatorStatus(message) {
		if (
			!this.emulatorCanvas ||
			!this.emulatorCtx ||
			!this.emulatorFont
		) {
			return;
		}

		const width =
			this.emulatorCanvas.width;

		const height =
			this.emulatorCanvas.height;

		this.emulatorCtx.fillStyle =
			"#000000";

		this.emulatorCtx.fillRect(
			0,
			0,
			width,
			height
		);

		const lines = [
			message,
			"",
			...(this.getEmulatorConfig().loadingNote || []),
			"Press Ctrl+C at any time to return to the menu."
		];

		lines.forEach((line, i) => {
			this.emulatorFont.drawText80(
				line,
				16,
				16 + i * TEXT_CELL_HEIGHT,
				"#FFFFFF"
			);
		});
	}

    setScreenOpacity(opacity) {
		if (this.container) {
			this.container.style.opacity =
				opacity;
		}
	}
	
	setVolume(volume) {
		if (!Number.isFinite(volume)) {
			return;
		}

		this.volume =
			Math.max(0, Math.min(1, volume));

		if (
			this.audioGain &&
			this.audioContext
		) {
			const now =
				this.audioContext.currentTime;

			this.audioGain.gain.cancelScheduledValues(
				now
			);

			this.audioGain.gain.setValueAtTime(
				this.volume,
				now
			);
		}

		const viceGain =
			this.viceAudioContext &&
			this.viceAudioContext.__iconGain;

		if (viceGain) {
			viceGain.gain.value = this.volume;
		}
	}
	
	async startViceBackend(config) {
        const startTime = performance.now();
        const title = this.getEmulatorTitle();
        const vice = config.vice || {};

        this.createEmulatorCanvas();
        this.showEmulatorStatus(
            `Loading ${title}...`
        );

        const diskImage =
            vice.diskImage ||
            config.diskImage ||
            (Array.isArray(config.files)
                ? config.files.find((file) => typeof file === "string" && /\.d64$/i.test(file))
                : null);

        if (!diskImage) {
            throw new Error(
                "VICE emulator configuration requires a D64 disk image."
            );
        }

        const diskData =
            await this.fetchEmulatorFile(
                config,
                diskImage
            );

        if (this.stopped) {
            return;
        }

        this.showEmulatorStatus(
            `Launching ${title}...`
        );

        const diskName =
            diskImage.split("/").pop();

        await this.loadViceRuntime(
            config,
            diskName,
            diskData
        );

        // The C64 is already starting behind the loading screen. Leave that up
        // long enough to read.
        await this.waitUntil(startTime + 6000);

        if (this.emulatorCanvas) {
            this.emulatorCanvas.style.display = "none";
        }
    }

    buildViceArguments(config, diskName) {
        const vice = config.vice || {};

        if (Array.isArray(vice.arguments)) {
            return [...vice.arguments];
        }

        const args = [];

        if (vice.machine || vice.model) {
            args.push(
                "-model",
                vice.machine || vice.model
            );
        }

        if (vice.ntsc) {
            args.push("-ntsc");
        }

        if (Number.isInteger(vice.keymap)) {
            args.push(
                "-keymap",
                String(vice.keymap)
            );
        }

        if (vice.autoStart !== false) {
            args.push(
                "-autostart",
                diskName
            );
        }

        if (vice.sound === false) {
            args.push("+sound");
        } else {
            args.push("-sound");
        }

        if (Number.isFinite(vice.soundRate)) {
            args.push(
                "-soundrate",
                String(vice.soundRate)
            );
        }

        if (Number.isInteger(vice.soundFragmentSize)) {
            args.push(
                "-soundfragsize",
                String(vice.soundFragmentSize)
            );
        }

        if (Number.isInteger(vice.soundSync)) {
			args.push(
				"-soundsync",
				String(vice.soundSync)
			);
		}

		args.push(
			"-VICIIfilter",
			"0",
			"+VICIIdsize",
			"+VICIIdscan"
		);

		return args;
    }

    /*
     * VICE.js runs inside its own iframe, created fresh for every launch.
     *
     * VICE.js is a classic (non-modular) Emscripten build: it can only be
     * initialised once per JavaScript realm, and it installs keyboard
     * listeners on its document that it never removes. Giving each launch
     * a new iframe means a C64 program can be started any number of times,
     * and removing the iframe tears the whole runtime down (CPU loop, audio,
     * listeners) cleanly.
     *
     * The iframe never takes focus (pointer-events: none, tabIndex -1), so
     * the simulator keeps receiving every keystroke and forwards them.
     */
    async loadViceRuntime(config, diskName, diskData) {
        const vice = config.vice || {};
        const scriptUrl = vice.script
            ? EmulatorProgram.resolveAsset(vice.script, "runtimeBase")
            : this.constructor.VICE_SCRIPT;

        const runtime = await EmulatorProgram.download(
            scriptUrl,
            (bytes) => this.showDownload("C64 emulator", bytes)
        );

        if (this.stopped) {
            return;
        }

        const runtimeUrl = URL.createObjectURL(runtime);

        const args =
            this.buildViceArguments(
                config,
                diskName
            );

        const frame = document.createElement("iframe");
        frame.className = "icon-vice-frame";
        frame.tabIndex = -1;
        frame.setAttribute("aria-hidden", "true");
        Object.assign(frame.style, {
            position: "absolute",
            left: "0",
            top: "0",
            width: "100%",
            height: "100%",
            border: "0",
            background: "#000",
            pointerEvents: "none"
        });

        // Underneath the loading screen: see startViceBackend().
        this.container.prepend(frame);
        this.emulatorCanvas.style.position = "relative";
        this.viceFrame = frame;

        const doc = frame.contentDocument;
        doc.open();
        doc.write(
            "<!DOCTYPE html><html><head><style>" +
            "html,body{margin:0;height:100%;background:#000;overflow:hidden}" +
            "canvas{display:block;width:100%;height:100%;object-fit:contain;" +
            "image-rendering:pixelated}" +
            "</style></head><body><canvas id=\"canvas\"></canvas></body></html>"
        );
        doc.close();

        const win = frame.contentWindow;
        const canvas = doc.getElementById("canvas");

        this.installViceVolumeControl(win);

        await new Promise((resolve, reject) => {
            let settled = false;

            const finishResolve = () => {
                if (settled) return;
                settled = true;
                resolve();
            };

            const finishReject = (error) => {
                if (settled) return;
                settled = true;
                reject(error);
            };

            win.Module = {
                arguments: args,
                canvas: canvas,

                preRun: [
                    () => {
                        if (!win.FS) {
                            throw new Error(
                                "VICE.js filesystem is not available."
                            );
                        }

                        win.FS.createDataFile(
                            "/",
                            diskName,
                            diskData,
                            true,
                            true
                        );
                    }
                ],

                print: (text) => console.log("[ICON VICE]", text),
                printErr: (text) => console.warn("[ICON VICE]", text),

                onRuntimeInitialized: () => {
                    if (this.viceFrame !== frame) {
                        return; // stopped while loading
                    }

                    this.viceModule = win.Module;

                    console.log(
                        "[ICON VICE] VICE runtime initialized."
                    );

                    finishResolve();
                },

                onExit: (status) => {
                    if (this.viceFrame === frame) {
                        this.handleViceExit(status);
                    }
                }
            };

            const script =
                doc.createElement("script");

            script.src = runtimeUrl;
            script.async = false;

            script.onload = () => {
                URL.revokeObjectURL(runtimeUrl);

                if (
                    win.Module &&
                    win.Module.calledRun &&
                    !this.viceModule &&
                    this.viceFrame === frame
                ) {
                    this.viceModule = win.Module;
                    finishResolve();
                }
            };

            script.onerror = () => {
                URL.revokeObjectURL(runtimeUrl);

                finishReject(
                    new Error(
                        `Unable to load VICE.js runtime from ${scriptUrl}.`
                    )
                );
            };

            doc.head.appendChild(script);
        });

        // VICE's SDL layer also listens for keypress (to pick up character
        // codes); the simulator only routes keydown/keyup to programs.
        this.viceKeypressForwarder = (event) => {
            this.forwardKeyToVice(event);
        };
        window.addEventListener("keypress", this.viceKeypressForwarder);
    }

    /*
     * Route all of the iframe's Web Audio output through one gain node so
     * the simulator's Emulator Volume slider controls VICE too. Must run
     * before VICE.js creates its AudioContext.
     */
    installViceVolumeControl(win) {
        const NodeClass = win.AudioNode;
        if (!NodeClass || !NodeClass.prototype.connect) {
            return;
        }

        const program = this;
        const originalConnect = NodeClass.prototype.connect;

        NodeClass.prototype.connect = function (destination, ...rest) {
            const context = this.context;
            if (context && destination === context.destination) {
                if (!context.__iconGain) {
                    context.__iconGain = context.createGain();
                    context.__iconGain.gain.value = program.volume;
                    originalConnect.call(context.__iconGain, context.destination);
                    program.viceAudioContext = context;
                }
                return originalConnect.call(this, context.__iconGain, ...rest);
            }
            return originalConnect.call(this, destination, ...rest);
        };
    }

    // Hand a real browser keyboard event to VICE's SDL event handler.
    forwardKeyToVice(event) {
        const win = this.viceFrame && this.viceFrame.contentWindow;
        if (!win || !win.SDL || typeof win.SDL.receiveEvent !== "function") {
            return;
        }
        try {
            win.SDL.receiveEvent(event);
        } catch (error) {
            console.warn("[ICON VICE] Key forwarding failed:", error);
        }
    }

    handleViceExit(status) {
        this.stopAudio();

        // Called from inside the VICE iframe's own script, so remove the
        // iframe on the next tick rather than out from under it.
        setTimeout(() => {
            this.exitViceRuntime();
            this.destroyViewport();
        }, 0);

        if (
            !this.stopping &&
            this.simulator.programManager &&
            this.simulator.programManager.currentProgram === this
        ) {
            console.log(
                `[ICON Emulator] VICE exited with status ${status ?? 0}.`
            );

            this.simulator.programManager.stop();
        }
    }

    exitViceRuntime() {
        if (this.viceKeypressForwarder) {
            window.removeEventListener("keypress", this.viceKeypressForwarder);
            this.viceKeypressForwarder = null;
        }

        const frame = this.viceFrame;
        this.viceFrame = null;
        this.viceModule = null;

        if (!frame) {
            return;
        }

        const win = frame.contentWindow;

        // Silence and stop the runtime before discarding its document.
        try {
            if (win && win.Module && typeof win.Module.pauseMainLoop === "function") {
                win.Module.pauseMainLoop();
            }
        } catch (error) {
            // Ignore: the frame is being thrown away regardless.
        }

        const contexts = new Set([
            this.viceAudioContext,
            win && win.SDL && win.SDL.audioContext
        ]);
        contexts.forEach((context) => {
            if (context && context.state !== "closed") {
                try { context.close(); } catch (error) { /* ignore */ }
            }
        });
        this.viceAudioContext = null;

        frame.remove();
    }

    /*
     * ------------------------------------------------------------------------
     * Emulator events
     * ------------------------------------------------------------------------
     */
	 
	 async syncInitialEmulatorFrame() {
		if (!this.ci) {
			return;
		}

		/*
		 * Some DOS programs can switch into graphics mode and produce their
		 * first frame before our event handlers are attached. js-dos keeps the
		 * current framebuffer internally, so recover the current dimensions
		 * and framebuffer here.
		 */

		if (
			typeof this.ci.width === "function" &&
			typeof this.ci.height === "function"
		) {
			const width = this.ci.width();
			const height = this.ci.height();

			if (
				Number.isFinite(width) &&
				Number.isFinite(height) &&
				width > 0 &&
				height > 0
			) {
				this.resizeEmulatorCanvas(
					width,
					height
				);
			}
		}

		if (
			typeof this.ci.screenshot === "function"
		) {
			try {
				const imageData =
					await this.ci.screenshot();

				if (
					imageData &&
					this.emulatorCtx &&
					imageData.width === this.emulatorCanvas.width &&
					imageData.height === this.emulatorCanvas.height
				) {
					this.emulatorCtx.putImageData(
						imageData,
						0,
						0
					);
				}
			} catch (error) {
				/*
				 * No framebuffer may exist yet. That's normal for an emulator
				 * that hasn't produced its first frame, so just let the normal
				 * frame event handlers take over.
				 */
				console.log(
					"[ICON Emulator] Initial framebuffer not available yet."
				);
			}
		}
	}

    attachEmulatorEvents() {
        if (!this.ci) {
            return;
        }

        const events =
            this.ci.events();

        events.onFrameSize(
			(width, height) => {
				console.log(
					`[ICON Emulator] Video mode: ${width}x${height}`
				);

				this.resizeEmulatorCanvas(
					width,
					height
				);
			}
		);

        events.onFrame(
			(rgb, rgba) => {
				this.drawEmulatorFrame(
					rgba,
					rgb
				);
			}
		);

        events.onSoundPush(
            (samples) => {
                this.pushAudio(samples);
            }
        );

        events.onExit(
            () => {
                this.handleEmulatorExit();
            }
        );

        events.onStdout(
            (text) => {
                console.log(
                    `[ICON Emulator]`,
                    text
                );

                if (text.includes(DOS_FINISHED)) {
                    this.handleDosFinished();
                }
            }
        );
    }

    // The DOS program has ended: go back to the ICON menu rather than leaving
    // the user at a DOS prompt.
    handleDosFinished() {
        // Not from inside js-dos's own callback.
        setTimeout(() => {
            if (
                !this.stopped &&
                this.simulator.programManager.currentProgram === this
            ) {
                this.simulator.programManager.stop();
            }
        }, 0);
    }

    handleEmulatorExit() {
        const title =
            this.getEmulatorTitle();

        this.stopAudio();

        this.ci = null;

        this.pressedKeyCodes.clear();

        this.destroyViewport();

        /*
         * If the emulator exited by itself, return to the ICON menu.
         *
         * If we intentionally stopped it, ProgramManager.stop() is already
         * handling the return to the menu.
         */
        if (
            !this.stopping &&
            this.simulator.programManager &&
            this.simulator.programManager.currentProgram === this
        ) {
            console.log(
                `[ICON Emulator] ${title} exited.`
            );

            this.simulator.programManager.stop();
        }
    }

    /*
     * ------------------------------------------------------------------------
     * Keyboard input
     * ------------------------------------------------------------------------
     */

    handleInput(event) {
		if (this.emulatorType === "vice") {
            this.handleViceInput(event);
            return;
        }
		
        if (!this.ci) {
            /*
             * If startup failed, retain the normal Program behaviour,
             * including ESC returning to the menu.
             */
            super.handleInput(event);
            return;
        }

        const code =
            this.mapKey(event);

        if (code === null) {
            return;
        }

        const ctrlDown =
            event.ctrlKey ||
            this.pressedKeyCodes.has(
                "ControlLeft"
            ) ||
            this.pressedKeyCodes.has(
                "ControlRight"
            );

        /*
         * Ctrl+C is the emulator-level exit command.
         *
         * Tracking the modifier ourselves also makes Ctrl+C work with the
         * simulator's synthetic keyboard events, which do not necessarily
         * contain event.ctrlKey.
         */
        if (
            ctrlDown &&
            (
                event.key === "c" ||
                event.key === "C"
            )
        ) {
            event.preventDefault();
            event.stopPropagation();

            this.simulator.programManager.stop();

            return;
        }

        this.pressedKeyCodes.add(
            event.code
        );

        event.preventDefault();

        this.ci.sendKeyEvent(
            code,
            true
        );
    }

    handleRelease(event) {
		if (this.emulatorType === "vice") {
            this.handleViceRelease(event);
            return;
        }
        /*
         * Remove our modifier/key tracking even if the emulator has already
         * exited.
         */
        if (event.code) {
            this.pressedKeyCodes.delete(
                event.code
            );
        }

        if (!this.ci) {
            return;
        }

        const code =
            this.mapKey(event);

        if (code === null) {
            return;
        }

        event.preventDefault();

        this.ci.sendKeyEvent(
            code,
            false
        );
    }
	
	isSyntheticKeyboardEvent(event) {
        return !(event && "isTrusted" in event);
    }

    handleViceInput(event) {
        if (!event) {
            return;
        }

        // ESC remains the simulator-wide emulator exit key.
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();

            this.simulator.programManager.stop();
            return;
        }

        const ctrlDown =
            event.ctrlKey ||
            this.pressedKeyCodes.has("ControlLeft") ||
            this.pressedKeyCodes.has("ControlRight");

        if (
            ctrlDown &&
            (
                event.key === "c" ||
                event.key === "C"
            )
        ) {
            event.preventDefault();
            event.stopPropagation();

            this.simulator.programManager.stop();
            return;
        }

        // Real browser keyboard events go to VICE's own SDL handler inside
        // the VICE iframe. The simulator's on-screen keyboard creates plain
        // synthetic event objects, so those are translated explicitly below.
        if (!this.isSyntheticKeyboardEvent(event)) {
            this.forwardKeyToVice(event);
            return;
        }

        const code =
            this.mapViceKey(event);

        if (code === null || !this.viceModule) {
            return;
        }

        this.pressedKeyCodes.add(
            event.code
        );

        event.preventDefault?.();
        event.stopPropagation?.();

        this.viceModule.ccall(
            "keyboard_key_pressed",
            "undefined",
            ["number"],
            [code]
        );
    }

    handleViceRelease(event) {
        if (!event) {
            return;
        }

        if (event.code) {
            this.pressedKeyCodes.delete(
                event.code
            );
        }

        if (!this.isSyntheticKeyboardEvent(event)) {
            this.forwardKeyToVice(event);
            return;
        }

        if (!this.viceModule) {
            return;
        }

        const code =
            this.mapViceKey(event);

        if (code === null) {
            return;
        }

        event.preventDefault?.();
        event.stopPropagation?.();

        this.viceModule.ccall(
            "keyboard_key_released",
            "undefined",
            ["number"],
            [code]
        );
    }

    // SDL key codes, for VICE.
    static VICE_KEYS = {
        Escape: 27, Enter: 13, Tab: 9, Backspace: 8, Insert: 277, Delete: 127,
        ArrowUp: 273, ArrowDown: 274, ArrowRight: 275, ArrowLeft: 276,
        Home: 278, End: 279, PageUp: 280, PageDown: 281,
        F1: 282, F2: 283, F3: 284, F4: 285, F5: 286, F6: 287,
        F7: 288, F8: 289, F9: 290, F10: 291, F11: 292, F12: 293,
        NumLock: 300, CapsLock: 301, ScrollLock: 302,
        ShiftRight: 303, ShiftLeft: 304, ControlRight: 305, ControlLeft: 306,
        AltRight: 307, AltLeft: 308, MetaRight: 309, MetaLeft: 310,
        PrintScreen: 316, Pause: 318,
        Numpad0: 256, Numpad1: 257, Numpad2: 258, Numpad3: 259, Numpad4: 260,
        Numpad5: 261, Numpad6: 262, Numpad7: 263, Numpad8: 264, Numpad9: 265,
        NumpadDecimal: 266, NumpadDivide: 267, NumpadMultiply: 268,
        NumpadSubtract: 269, NumpadAdd: 270, NumpadEnter: 271, NumpadEqual: 272
    };

    // js-dos (Sokol) key codes, for DOSBox.
    static DOS_KEYS = {
        Escape: 256, Enter: 257, Tab: 258, Backspace: 259, Insert: 260, Delete: 261,
        ArrowRight: 262, ArrowLeft: 263, ArrowDown: 264, ArrowUp: 265,
        PageUp: 266, PageDown: 267, Home: 268, End: 269,
        CapsLock: 280, ScrollLock: 281, NumLock: 282, PrintScreen: 283, Pause: 284,
        F1: 290, F2: 291, F3: 292, F4: 293, F5: 294, F6: 295,
        F7: 296, F8: 297, F9: 298, F10: 299, F11: 300, F12: 301,
        Numpad0: 320, Numpad1: 321, Numpad2: 322, Numpad3: 323, Numpad4: 324,
        Numpad5: 325, Numpad6: 326, Numpad7: 327, Numpad8: 328, Numpad9: 329,
        NumpadDecimal: 330, NumpadDivide: 331, NumpadMultiply: 332,
        NumpadSubtract: 333, NumpadAdd: 334, NumpadEnter: 335, NumpadEqual: 336,
        ShiftLeft: 340, ControlLeft: 341, AltLeft: 342, MetaLeft: 343,
        ShiftRight: 344, ControlRight: 345, AltRight: 346, MetaRight: 347
    };

    // Keys that both emulators identify by their ASCII character.
    static ASCII_KEYS = {
        Space: " ", Semicolon: ";", Equal: "=", Comma: ",", Minus: "-", Period: ".",
        Slash: "/", Backquote: "`", BracketLeft: "[", Backslash: "\\", BracketRight: "]",
        Quote: "'", NumpadComma: ",", IntlBackslash: "\\"
    };

    // An emulator's code for a key, or null if it has none.
    lookUpKey(code, keys) {
        const character =
            /^(?:Key([A-Z])|Digit([0-9]))$/.exec(code);

        if (character) {
            return (character[1] || character[2]).charCodeAt(0);
        }

        return keys[code] ??
            EmulatorProgram.ASCII_KEYS[code]?.charCodeAt(0) ??
            null;
    }

    mapViceKey(event) {
        const key =
            this.lookUpKey(event.code, EmulatorProgram.VICE_KEYS);

        // SDL's letter codes are lowercase.
        return /^Key[A-Z]$/.test(event.code) ? key + 32 : key;
    }

    mapKey(event) {
        let code = event.code || "";

        if (this.simulator.bootStyle === "text") {
            // DOS starts with its Num Lock off, which would turn keypad digits
            // into cursor keys. The CEMCORP keypad is governed by CUR LOCK
            // instead, and the simulator has already applied it: what arrives
            // as a digit is a digit, so send the main keyboard's.
            if (code === "NumLock" || code === "ScrollLock") {
                return null;
            }

            code = code
                .replace(/^Numpad(?=[0-9]$)/, "Digit")
                .replace("NumpadDecimal", "Period");
        }

        return this.lookUpKey(code, EmulatorProgram.DOS_KEYS);
    }

    /*
     * ------------------------------------------------------------------------
     * Audio
     * ------------------------------------------------------------------------
     */

    initAudio() {
        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass || !this.ci) {
            return;
        }

        try {
            let frequency = 44100;

            if (
                typeof this.ci.soundFrequency ===
                "function"
            ) {
                const emulatorFrequency =
                    this.ci.soundFrequency();

                if (
                    Number.isFinite(
                        emulatorFrequency
                    ) &&
                    emulatorFrequency > 0
                ) {
                    frequency =
                        emulatorFrequency;
                }
            }

            this.audioSampleRate =
                frequency;

            this.audioContext =
                new AudioContextClass({
                    sampleRate:
                        this.audioSampleRate
                });

            this.audioGain =
				this.audioContext.createGain();

			this.audioGain.gain.setValueAtTime(
				this.volume,
				this.audioContext.currentTime
			);

            this.audioGain.connect(
                this.audioContext.destination
            );

            this.audioNextTime =
                this.audioContext.currentTime;

            this.audioResumeHandler =
                () => {
                    if (
                        this.audioContext &&
                        this.audioContext.state ===
                            "suspended"
                    ) {
                        this.audioContext
                            .resume()
                            .catch(() => {});
                    }
                };

            window.addEventListener(
                "pointerdown",
                this.audioResumeHandler,
                {
                    passive: true
                }
            );

            window.addEventListener(
                "keydown",
                this.audioResumeHandler,
                {
                    passive: true
                }
            );

            this.audioResumeHandler();

            console.log(
                "[ICON Emulator] Audio initialized at",
                this.audioSampleRate,
                "Hz"
            );
        } catch (error) {
            console.warn(
                "[ICON Emulator] Unable to initialize audio:",
                error
            );

            this.stopAudio();
        }
    }

    pushAudio(samples) {
        if (
            !this.audioContext ||
            !this.audioGain ||
            !samples
        ) {
            return;
        }

        let data = null;

        if (
            samples instanceof Float32Array
        ) {
            data = samples;
        } else if (
            samples instanceof Int16Array
        ) {
            data =
                new Float32Array(
                    samples.length
                );

            for (
                let i = 0;
                i < samples.length;
                i++
            ) {
                data[i] =
                    samples[i] / 32768;
            }
        } else if (
            ArrayBuffer.isView(samples)
        ) {
            data =
                Float32Array.from(
                    samples
                );
        } else if (
            Array.isArray(samples)
        ) {
            data =
                Float32Array.from(
                    samples
                );
        } else {
            console.warn(
                "[ICON Emulator] Unknown audio sample format:",
                samples
            );

            return;
        }

        if (data.length === 0) {
            return;
        }

        if (
            this.audioContext.state ===
            "suspended"
        ) {
            this.audioContext
                .resume()
                .catch(() => {});
        }

        const audioBuffer =
            this.audioContext.createBuffer(
                1,
                data.length,
                this.audioSampleRate
            );

        audioBuffer
            .getChannelData(0)
            .set(data);

        const source =
            this.audioContext
                .createBufferSource();

        source.buffer =
            audioBuffer;

        source.connect(
            this.audioGain
        );

        const now =
            this.audioContext.currentTime;

        if (
            this.audioNextTime <
            now
        ) {
            this.audioNextTime =
                now;
        }

        source.start(
            this.audioNextTime
        );

        this.audioNextTime +=
            audioBuffer.duration;
    }

    stopAudio() {
        if (
            this.audioResumeHandler
        ) {
            window.removeEventListener(
                "pointerdown",
                this.audioResumeHandler
            );

            window.removeEventListener(
                "keydown",
                this.audioResumeHandler
            );

            this.audioResumeHandler =
                null;
        }

        if (this.audioContext) {
            try {
                this.audioContext.close();
            } catch (error) {
                console.warn(
                    "[ICON Emulator] Error closing audio:",
                    error
                );
            }
        }

        this.audioContext = null;
        this.audioGain = null;
        this.audioNextTime = 0;
    }
}