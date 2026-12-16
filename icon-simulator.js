// ICON 2 Simulator - Accurate Recreation
// Based on real Unisys ICON 2 hardware photos

// CEMCORP keypad keys that carry a cursor legend, and what they send while
// CUR LOCK is lit (on-screen clicks and real keypad keys alike).
const CEMCORP_CURSOR_KEYS = {
    Numpad1: 'ArrowLeft', Numpad2: 'ArrowDown', Numpad3: 'ArrowRight',
    Numpad5: 'ArrowUp', Numpad0: 'Insert', NumpadDecimal: 'Delete'
};

class ICONSimulator {
    // Keyboard Scale (percent) on entering full screen (Rob, Dec 2026).
    static IMMERSIVE_KEYBOARD_SCALE = 40;

    constructor() {
        this.canvas = document.getElementById('icon-screen');
        this.ctx = this.canvas.getContext('2d');
        
        // Disable image smoothing for crisp pixel-perfect rendering
        this.ctx.imageSmoothingEnabled = false;
        
        // Initialize bitmap font
        this.font = new BitmapFont(this.ctx);
		this.initializeFonts();
        
        this.keys = document.querySelectorAll('.key');
        this.cemcorpKeys = document.querySelectorAll('.cemcorp-key');
        
        // Load ICONIX logo image
        this.iconixLogo = new Image();
        this.iconixLogo.src = 'iconix-logo.png';
        
        // Load CEMCORP logo image
        this.cemcorpLogo = new Image();
        this.cemcorpLogo.src = 'unisys-logo-cemcorp.png';
        
        // Lock state
        this.capsLock = false;
        this.scrollLock = false;
        this.numLock = false;
        // CEMCORP CUR LOCK. When lit, the dual-legend keypad keys
        // (1/2/3/5/0/. carrying arrows, INS and DEL) send their cursor
        // functions; when unlit they send digits. Off at power-on (Rob).
        this.curLock = false;
        // Real keypad keys held down on CEMCORP, and what each was sent as,
        // so its release matches even if CUR LOCK changed meanwhile.
        this.keypadDownAs = new Map();

        // Modifiers for on-screen typing (see "Modifier keys" below).
        this.physicalModifiers = { shiftKey: false, ctrlKey: false, altKey: false };
        this.latchedModifiers = new Set();
        
        // Lock lights, by lock: the drawn and photo ICON 2 keyboards, then the
        // keycap LEDs on the drawn and photo CEMCORP keyboards.
        const leds = (...ids) => ids.map(id => document.getElementById(id));
        this.lockLeds = {
            caps: leds('caps-led', 'photo-caps-led', 'cemcorp-caplock-led', 'cemcorp-photo-caplock-led'),
            scroll: leds('scroll-led', 'photo-scroll-led'),
            num: leds('num-led', 'photo-num-led'),
            cur: leds('cemcorp-curlock-led', 'cemcorp-photo-curlock-led')
        };
        // Real keys currently held down, by event.code (see releaseHeldKeys).
        this.heldKeys = new Map();
        
        // Boot sequence. bootId changes whenever the power is switched, so a
        // boot that is still waiting on a delay can tell it has been abandoned.
        this.bootStyle = 'iconix';
        this.bootId = 0;
        this.cursorInterval = null;
        
        // Login state
        this.loginState = 'username';  // 'username', 'password', 'loggedin'
        this.usernameInput = '';
        this.passwordInput = '';
        this.loginActive = false;
        
        // Program manager for modular software
		this.programManager = null;
		// Default volume for emulator audio.
		this.emulatorVolume = 0.30;
        
        // Icon-QNX dead-key accent composition (see icon-accents.js)
        this.accentComposer = (typeof IconAccentComposer !== 'undefined') ? new IconAccentComposer() : null;
        if (this.accentComposer) {
            this.accentComposer.onChange = (letter, tag) => this.updateDeadKeyIndicator(tag);
        }
        
        // Trackball state, shared by all the keyboards' trackballs: "ball" is
        // the one last dragged.
        this.trackballState = {
            ball: null,
            isDragging: false,
            startX: 0,
            startY: 0,
            currentRotation: 0,
            velocityX: 0,
            velocityY: 0
        };
        
        // Cursor position
        this.cursorX = 320;
        this.cursorY = 240;
        
        this.init();
    }
    
    init() {
        // Initialize black screen
        this.clearScreen();
        
        // Set up interactions
        this.setupKeyboard();
        this.setupTrackball();
        this.setupMouseTracking();
        this.setupActionKeys();
        this.setupKeyboardShape();
        this.setupSystemSelector();
        this.setupPowerSwitch();
        this.setupFullscreen();
        this.setupKeyboardToggle();
        this.setupScreenOpacityControl();
		this.setupEmulatorVolumeControl();
		this.setupFontSelector();
        this.setupKeyboardDragAndScale();
        this.setupPhotoKeyboard();
        this.setupCemcorpPhotoKeyboard();
        this.updateLockLEDs();
        this.setupFitMachine();

        // Hide default cursor over canvas
        this.canvas.style.cursor = 'none';
        
        // Don't auto-start - wait for power button
        this.isPoweredOn = false;
    }
	
	async initializeFonts() {
		try {
			await this.font.loadIconFonts();
			console.log("ICON fonts loaded.");
			this.redrawCurrentScreen();
		} catch (err) {
			console.warn("ICON font files not available; using the built-in font.");
			console.warn(err);
		}
		try {
			await this.font.loadIBMROMFromFile("./fonts/IBM_VGA_8x16.bin");
			console.log("IBM VGA font loaded.");
			if (this.ibmFontOption) {
				this.ibmFontOption.disabled = false;
			}
		} catch (err) {
			console.warn("IBM VGA font not available.");
			console.warn(err);
		}
	}
    
    setupKeyboardToggle() {
        const toggle = document.getElementById('photo-keyboard-toggle');
        const container = document.querySelector('.simulator-container');
        
        // Ensure checkbox is unchecked on page load
        toggle.checked = false;
        container.classList.remove('photo-keyboard-mode');
        
        toggle.addEventListener('change', () => {
            if (toggle.checked) {
                container.classList.add('photo-keyboard-mode');
                console.log('Switched to photo keyboard');
            } else {
                container.classList.remove('photo-keyboard-mode');
                console.log('Switched to rendered keyboard');
            }
        });
    }
    
    setupScreenOpacityControl() {
        const slider = document.getElementById('screen-opacity-input');
        const valueLabel = document.getElementById('screen-opacity-value');
        
        // Default matches the CSS default (50%)
        slider.value = 50;
        valueLabel.textContent = '50%';
        this.canvas.style.opacity = 0.5;
        
        slider.addEventListener('input', () => {
			const percent = parseInt(slider.value, 10);
			const opacity = percent / 100;
			valueLabel.textContent = `${percent}%`;
			this.canvas.style.opacity = opacity;
			if (
				this.programManager &&
				this.programManager.currentProgram &&
				typeof this.programManager.currentProgram.setScreenOpacity === 'function'
			) {
				this.programManager.currentProgram.setScreenOpacity(opacity);
			}
		});
    }
	
	setupEmulatorVolumeControl() {
		const slider =
			document.getElementById('emulator-volume-input');
		const valueLabel =
			document.getElementById('emulator-volume-value');
		// Default emulator volume: 30%
		slider.value = 30;
		valueLabel.textContent = '30%';
		this.emulatorVolume = 0.30;
		slider.addEventListener('input', () => {
			const percent =
				parseInt(slider.value, 10);
			const volume =
				percent / 100;
			valueLabel.textContent =
				`${percent}%`;
			this.emulatorVolume =
				volume;
			if (
				this.programManager &&
				this.programManager.currentProgram &&
				typeof this.programManager.currentProgram.setVolume ===
					'function'
			) {
				this.programManager.currentProgram.setVolume(
					volume
				);
			}
		});
	}
	
	setupFontSelector() {
		const selector = document.getElementById('font-selector');
		if (!selector) return;
		selector.value = 'icon';
		const ibmOption = selector.querySelector('option[value="ibm-vga"]');
		if (ibmOption) {
			ibmOption.disabled = !this.font.fonts['ibm-vga'];
		}
		this.fontSelector = selector;
		this.ibmFontOption = ibmOption;
		selector.addEventListener('change', () => {
			const selectedFont = selector.value;
			if (selectedFont === 'ibm-vga' && !this.font.fonts['ibm-vga']) {
				selector.value = this.font.activeFont;
				return;
			}
			this.font.setFont(selectedFont);
			console.log(`Font selected: ${selectedFont}`);
			this.redrawCurrentScreen();
		});
	}
	
    setupKeyboardDragAndScale() {
        const wrapper = document.getElementById('keyboard-drag-wrapper');
        const onKeyboardHandle = document.getElementById('keyboard-onkeyboard-handle');
        const title = document.getElementById('keyboard-position-title');
        const offsetXInput = document.getElementById('kb-offset-x-input');
        const offsetYInput = document.getElementById('kb-offset-y-input');
        const scaleSlider = document.getElementById('keyboard-scale-input');
        const scaleValue = document.getElementById('keyboard-scale-value');
        const resetButton = document.getElementById('keyboard-reset-button');
        
        // Position/scale state, all relative to the wrapper's normal
        // (untransformed) layout position
        this.keyboardOffsetX = 0;
        this.keyboardOffsetY = 0;
        this.keyboardScale = 1;
        
        const applyTransform = () => {
            wrapper.style.transform =
                `translate(${this.keyboardOffsetX}px, ${this.keyboardOffsetY}px) scale(${this.keyboardScale})`;
            offsetXInput.value = Math.round(this.keyboardOffsetX);
            offsetYInput.value = Math.round(this.keyboardOffsetY);
        };
        
        // --- Dragging via the small handle on the keyboard itself ---
        let dragging = false;
        let dragStartMouseX = 0;
        let dragStartMouseY = 0;
        let dragStartOffsetX = 0;
        let dragStartOffsetY = 0;
        
        onKeyboardHandle.addEventListener('mousedown', (e) => {
            e.preventDefault();
            dragging = true;
            onKeyboardHandle.classList.add('dragging');
            dragStartMouseX = e.clientX;
            dragStartMouseY = e.clientY;
            dragStartOffsetX = this.immersive ? this.immKbDragX : this.keyboardOffsetX;
            dragStartOffsetY = this.immersive ? this.immKbDragY : this.keyboardOffsetY;
        });
        
        window.addEventListener('mousemove', (e) => {
            if (!dragging) return;
            // Offsets are in the machine's own (unscaled) pixels, and the
            // machine is drawn at this.simScale, so divide the mouse movement
            // by it to keep the keyboard under the pointer.
            // In full screen the keyboard has its own offset, in screen pixels
            // (see layoutImmersive).
            if (this.immersive) {
                this.immKbDragX = dragStartOffsetX + (e.clientX - dragStartMouseX);
                this.immKbDragY = dragStartOffsetY + (e.clientY - dragStartMouseY);
                this.applyImmersiveDrag();
                return;
            }
            const s = this.simScale || 1;
            this.keyboardOffsetX = dragStartOffsetX + (e.clientX - dragStartMouseX) / s;
            this.keyboardOffsetY = dragStartOffsetY + (e.clientY - dragStartMouseY) / s;
            applyTransform();
        });
        
        window.addEventListener('mouseup', () => {
            if (dragging) {
                dragging = false;
                onKeyboardHandle.classList.remove('dragging');
            }
        });
        
        // --- Arrow-key nudging: click the title to focus it, then use
        //     arrow keys (Shift+arrow for a bigger step). Lives on the
        //     title rather than the coordinate inputs so typing exact
        //     values doesn't fight with nudging. ---
        title.addEventListener('keydown', (e) => {
            const step = e.shiftKey ? 25 : 5;
            let moved = true;
            if (e.key === 'ArrowLeft') this.keyboardOffsetX -= step;
            else if (e.key === 'ArrowRight') this.keyboardOffsetX += step;
            else if (e.key === 'ArrowUp') this.keyboardOffsetY -= step;
            else if (e.key === 'ArrowDown') this.keyboardOffsetY += step;
            else moved = false;
            
            if (moved) {
                e.preventDefault(); // don't scroll the page
                e.stopPropagation(); // nor send the arrow to the ICON
                applyTransform();
            }
        });
        
        // --- Typed exact coordinates ---
        const commitOffsetX = () => {
            const val = parseInt(offsetXInput.value, 10);
            this.keyboardOffsetX = isNaN(val) ? 0 : val;
            applyTransform();
        };
        const commitOffsetY = () => {
            const val = parseInt(offsetYInput.value, 10);
            this.keyboardOffsetY = isNaN(val) ? 0 : val;
            applyTransform();
        };
        
        offsetXInput.addEventListener('change', commitOffsetX);
        offsetYInput.addEventListener('change', commitOffsetY);
        offsetXInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { commitOffsetX(); offsetXInput.blur(); }
        });
        offsetYInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { commitOffsetY(); offsetYInput.blur(); }
        });
        
        // --- Scale slider ---
        scaleSlider.addEventListener('input', () => {
            const percent = parseInt(scaleSlider.value, 10);
            scaleValue.textContent = `${percent}%`;
            this.keyboardScale = percent / 100;
            applyTransform();
            if (this.immersive) this.layoutImmersive();
        });
        
        // Set the Keyboard Scale (percent), slider and readout included.
        this.setKeyboardScalePercent = (percent) => {
            scaleSlider.value = percent;
            scaleValue.textContent = `${percent}%`;
            this.keyboardScale = percent / 100;
            applyTransform();
        };

        // --- Reset ---
        // (In full screen, back to the full screen default size.)
        resetButton.addEventListener('click', () => {
            wrapper.style.transition = 'transform 0.3s ease';
            this.keyboardOffsetX = 0;
            this.keyboardOffsetY = 0;
            this.setKeyboardScalePercent(this.immersive ? ICONSimulator.IMMERSIVE_KEYBOARD_SCALE : 100);
            if (this.immersive) {
                this.immKbDragX = 0;
                this.immKbDragY = 0;
                this.applyImmersiveDrag();
                this.layoutImmersive();
            }
            // Drop the transition after it completes so live dragging
            // afterward stays immediate/lag-free
            setTimeout(() => { wrapper.style.transition = ''; }, 300);
        });
        
        applyTransform(); // sync the readout to 0/0 on load
    }
    
    setupPhotoKeyboard() {
        // The photos (loading="lazy" in the page) wait until everything else has
        // loaded, then come in quietly, ready for when the box is ticked.
        window.addEventListener('load', () => {
            document.querySelectorAll('img[loading="lazy"]').forEach(img => { img.loading = 'eager'; });
        });
        const overlayContainer = document.getElementById('photo-keyboard-overlays');
        if (!overlayContainer) return;
        const count = this.createPhotoKeyOverlays(
            overlayContainer, this.getPhotoKeyboardLayout(), 'photo-key-overlay');
        console.log(`Photo keyboard: ${count} key overlays created`);
    }

    // Create clickable overlays over a keyboard photo.
    // layout entries: [left%, top%, width%, height%, data-key] (percent of image size).
    // Uses pointer events with capture, so a press always gets its matching release.
    createPhotoKeyOverlays(overlayContainer, keyLayout, className) {
        let count = 0;
        keyLayout.forEach(([left, top, width, height, dataKey]) => {
            if (!dataKey) return; // unlabelled keycap: nothing to send
            const overlay = document.createElement('div');
            overlay.className = className;
            overlay.style.left = `${left}%`;
            overlay.style.top = `${top}%`;
            overlay.style.width = `${width}%`;
            overlay.style.height = `${height}%`;
            overlay.setAttribute('data-key', dataKey);

            let pressed = false;
            const release = (e) => {
                if (!pressed) return;
                pressed = false;
                e.preventDefault();
                overlay.classList.remove('active');
                this.handleKeyRelease(dataKey);
                if (e.pointerId !== undefined && overlay.hasPointerCapture &&
                    overlay.hasPointerCapture(e.pointerId)) {
                    overlay.releasePointerCapture(e.pointerId);
                }
            };
            overlay.addEventListener('pointerdown', (e) => {
                if (pressed) return;
                e.preventDefault();
                pressed = true;
                overlay.classList.add('active');
                if (overlay.setPointerCapture) overlay.setPointerCapture(e.pointerId);
                this.handleKeyPress(dataKey);
            });
            overlay.addEventListener('pointerup', release);
            overlay.addEventListener('pointercancel', release);

            overlayContainer.appendChild(overlay);
            count++;
        });
        return count;
    }
    
    getPhotoKeyboardLayout() {
        // Key positions as percentages of image dimensions
        // Format: [left%, top%, width%, height%, data-key]
        //
        // These values were measured directly from icon-keyboard.webp (1512x756px)
        // by detecting actual pixel-level gaps between keys (dark bands that run
        // the full height of each row, distinguishing true key gaps from printed
        // glyph ink). Row boundaries and key edges were extracted per-row, so
        // this reflects the real photographed keyboard rather than an estimate.
        //
        // Notable findings from measurement:
        //   - The number row (row 2) is ~10.2% tall vs ~6.6-6.9% for other rows,
        //     due to its stepped/dual-tier keycap design (top symbol + bottom digit
        //     are physically separate planes on the keycap).
        //   - Action keys are ~9% wide (much wider than initially assumed ~4.5%).
        //   - Rubout and CapsLock are narrower than originally assumed.
        //   - Numpad columns land consistently around 67.5%, 71%, 74.5%, 78% across
        //     all rows that have them, confirming the keyboard photo has no
        //     perspective skew (verified separately by sampling multiple x-columns).
        //
        // Manual corrections applied after visual review:
        //   - Left edge of ActionL, `, Tab, ControlLeft, ShiftLeft, Pause moved
        //     60px to the right (their hitbox left edge was extending past the
        //     true key edge, into the housing/bezel margin to its left).
        //   - Row 2 (number row) top edge moved down 25px: the initially measured
        //     top (389px) was actually the shadow/bezel gap between row 1 and row 2,
        //     not the start of row 2's key surface. True top is 414px, which makes
        //     row 2's height (52px) consistent with all other rows (~51-52px).
        const layout = [
        [4.233, 44.709, 5.093, 6.746, 'ActionL'],
        [9.325, 44.709, 5.225, 6.746, 'F1'],
        [14.550, 44.709, 5.093, 6.746, 'F2'],
        [19.643, 44.709, 5.225, 6.746, 'F3'],
        [24.868, 44.709, 5.159, 6.746, 'F4'],
        [32.738, 44.709, 5.026, 6.746, 'F5'],
        [37.765, 44.709, 5.093, 6.746, 'F6'],
        [42.857, 44.709, 5.026, 6.746, 'F7'],
        [47.884, 44.709, 5.093, 6.746, 'F8'],
        [55.556, 44.709, 5.093, 6.746, 'F9'],
        [60.648, 44.709, 5.093, 6.746, 'F10'],
        [65.741, 44.709, 5.093, 6.746, 'F11'],
        [70.833, 44.709, 5.225, 6.746, 'F12'],
        [76.058, 44.709, 4.960, 6.746, 'ActionR'],
        [4.299, 54.762, 3.770, 6.878, '`'],
        [8.069, 54.762, 3.505, 6.878, '1'],
        [11.574, 54.762, 3.373, 6.878, '2'],
        [14.947, 54.762, 3.439, 6.878, '3'],
        [18.386, 54.762, 3.439, 6.878, '4'],
        [21.825, 54.762, 3.439, 6.878, '5'],
        [25.265, 54.762, 3.439, 6.878, '6'],
        [28.704, 54.762, 3.439, 6.878, '7'],
        [32.143, 54.762, 3.439, 6.878, '8'],
        [35.582, 54.762, 3.439, 6.878, '9'],
        [39.021, 54.762, 3.307, 6.878, '0'],
        [42.328, 54.762, 3.373, 6.878, '-'],
        [45.701, 54.762, 3.373, 6.878, '='],
        [49.074, 54.762, 4.894, 6.878, 'Backspace'],
        [53.968, 54.762, 3.307, 6.878, 'DeadKey1'],  // diacritic ˘/¸
        [57.275, 54.762, 3.439, 6.878, 'DeadKey2'],  // diacritic ¯/ˆ
        [60.714, 54.762, 3.439, 6.878, 'DeadKey3'],  // diacritic ˛/˜
        [64.153, 54.762, 3.307, 6.878, 'ScrollLock'],
        [67.460, 54.762, 3.307, 6.878, 'NumLock'],
        [70.767, 54.762, 3.439, 6.878, 'NumpadDivide'],
        [74.206, 54.762, 3.373, 6.878, 'NumpadMultiply'],
        [77.579, 54.762, 3.373, 6.878, 'NumpadSubtract'],
        [4.299, 61.640, 5.556, 6.746, 'Tab'],
        [9.854, 61.640, 3.571, 6.746, 'q'],
        [13.426, 61.640, 3.439, 6.746, 'w'],
        [16.865, 61.640, 3.373, 6.746, 'e'],
        [20.238, 61.640, 3.439, 6.746, 'r'],
        [23.677, 61.640, 3.439, 6.746, 't'],
        [27.116, 61.640, 3.439, 6.746, 'y'],
        [30.556, 61.640, 3.373, 6.746, 'u'],
        [33.929, 61.640, 3.373, 6.746, 'i'],
        [37.302, 61.640, 3.439, 6.746, 'o'],
        [40.741, 61.640, 3.307, 6.746, 'p'],
        [44.048, 61.640, 3.439, 6.746, '['],
        [47.487, 61.640, 3.175, 6.746, ']'],
        [50.661, 61.640, 3.373, 6.746, '\\'],
        [54.034, 61.640, 3.241, 6.746, 'DeadKey4'],  // diacritic ˚/´
        [57.275, 61.640, 3.439, 6.746, 'DeadKey5'],  // diacritic ˇ/`
        [60.714, 61.640, 3.439, 6.746, 'DeadKey6'],  // diacritic ·/¨
        [64.153, 61.640, 3.307, 6.746, 'PrintScreen'],
        [67.460, 61.640, 3.373, 6.746, 'Numpad7'],
        [70.833, 61.640, 3.373, 6.746, 'Numpad8'],
        [74.206, 61.640, 3.373, 6.746, 'Numpad9'],
        [77.579, 61.640, 3.373, 13.624, 'NumpadAdd'],
        [4.365, 68.386, 6.548, 6.878, 'ControlLeft'],
        [10.913, 68.386, 3.505, 6.878, 'a'],
        [14.418, 68.386, 3.439, 6.878, 's'],
        [17.857, 68.386, 3.307, 6.878, 'd'],
        [21.164, 68.386, 3.439, 6.878, 'f'],
        [24.603, 68.386, 3.505, 6.878, 'g'],
        [28.108, 68.386, 3.373, 6.878, 'h'],
        [31.481, 68.386, 3.439, 6.878, 'j'],
        [34.921, 68.386, 3.307, 6.878, 'k'],
        [38.228, 68.386, 3.373, 6.878, 'l'],
        [41.601, 68.386, 3.373, 6.878, ';'],
        [44.974, 68.386, 3.307, 6.878, "'"],
        [48.280, 68.386, 5.688, 6.878, 'Enter'],
        [53.968, 68.386, 3.307, 6.878, 'Help'],
        [64.087, 68.386, 3.241, 6.878, 'Escape'],
        [67.328, 68.386, 3.439, 6.878, 'Numpad4'],
        [70.767, 68.386, 3.439, 6.878, 'Numpad5'],
        [74.206, 68.386, 3.307, 6.878, 'Numpad6'],
        [4.365, 75.265, 8.069, 6.746, 'ShiftLeft'],
        [12.434, 75.265, 3.571, 6.746, 'z'],
        [16.005, 75.265, 3.505, 6.746, 'x'],
        [19.511, 75.265, 3.373, 6.746, 'c'],
        [22.884, 75.265, 3.439, 6.746, 'v'],
        [26.323, 75.265, 3.439, 6.746, 'b'],
        [29.762, 75.265, 3.439, 6.746, 'n'],
        [33.201, 75.265, 3.307, 6.746, 'm'],
        [36.508, 75.265, 3.439, 6.746, ','],
        [39.947, 75.265, 3.307, 6.746, '.'],
        [43.254, 75.265, 3.307, 6.746, '/'],
        [46.561, 75.265, 7.474, 6.746, 'ShiftRight'],
        [59.127, 75.265, 3.175, 6.746, 'ArrowUp'],
        [67.460, 75.265, 3.439, 6.746, 'Numpad1'],
        [70.899, 75.265, 3.307, 6.746, 'Numpad2'],
        [74.206, 75.265, 3.439, 6.746, 'Numpad3'],
        [77.646, 75.265, 3.307, 13.360, 'NumpadEnter'],
        [4.365, 82.011, 7.011, 6.614, 'Pause'],
        [11.376, 82.011, 3.571, 6.614, 'AltLeft'],
        [14.947, 82.011, 30.688, 6.614, 'Space'],
        [45.635, 82.011, 3.307, 6.614, 'CapsLock'],
        [48.942, 82.011, 5.026, 6.614, 'Rubout'],
        [55.688, 82.011, 3.307, 6.614, 'ArrowLeft'],
        [58.995, 82.011, 3.439, 6.614, 'ArrowDown'],
        [62.434, 82.011, 3.307, 6.614, 'ArrowRight'],
        [67.460, 82.011, 6.878, 6.614, 'Numpad0'],
        [74.339, 82.011, 3.307, 6.614, 'NumpadDecimal'],
        ];
        return layout;
    }
    setupCemcorpPhotoKeyboard() {
        const overlayContainer = document.getElementById('cemcorp-photo-keyboard-overlays');
        if (!overlayContainer) return;
        const count = this.createPhotoKeyOverlays(
            overlayContainer, this.getCemcorpPhotoKeyboardLayout(), 'cemcorp-photo-key-overlay');
        console.log(`CEMCORP photo keyboard: ${count} key overlays created`);
    }
    getCemcorpPhotoKeyboardLayout() {
        // Key positions as percentages of image dimensions, measured directly from
        // icon-cemcorp-keyboard.webp (1938x970px) using the same pixel-level gap
        // detection method used for the ICON 2 photo keyboard.
        //
        // Confidence notes:
        //   - Rows and the main QWERTY/number section are high-confidence: row
        //     boundaries were detected via full-height dark-fraction analysis and
        //     letter/number key widths came out consistently ~74-82px throughout.
        //   - Row 2 (number row) showed the same stepped-keycap seam pattern found
        //     on the ICON 2 keyboard (~10% taller than other rows due to a two-tier
        //     keycap); the top boundary was moved past that seam so its height
        //     matches the other rows (~52px), consistent with the ICON 2 finding.
        //   - This specific physical unit has two unlabeled/blank keycaps in the
        //     F-key row, and "F5" appears out of sequence near the end (between
        //     F10 and the right Action key) rather than F11/F12 -- this reflects
        //     the actual photographed hardware, not a mapping error.
        //   - Rotation/skew was checked and found negligible (~0.02 deg via
        //     least-squares fit across the full width), so no de-skewing was needed.
        //   - LOWER CONFIDENCE areas (estimated where boundary data was noisy or
        //     incomplete): the exact split between "/", right Shift, the guillemet
        //     key, and Help in row 5; and some numpad-adjacent positions in rows
        //     4-6. These may need the same kind of visual refinement pass the
        //     ICON 2 overlay went through.
        const layout = [
        [5.521, 28.660, 6.037, 5.361, 'ActionL'],
        [11.558, 28.660, 6.398, 5.361, null],  // blank keycap
        [17.957, 28.660, 6.089, 5.361, 'F1'],
        [24.045, 28.660, 5.986, 5.361, 'F2'],
        [30.031, 28.660, 5.986, 5.361, 'F3'],
        [36.017, 28.660, 5.986, 5.361, 'F4'],
        [42.002, 28.660, 5.779, 5.361, 'F5'],
        [47.781, 28.660, 5.779, 5.361, 'F6'],
        [53.560, 28.660, 5.676, 5.361, 'F7'],
        [59.236, 28.660, 5.676, 5.361, 'F8'],
        [64.912, 28.660, 5.779, 5.361, 'F9'],
        [70.691, 28.660, 5.676, 5.361, 'F10'],
        [76.367, 28.660, 5.573, 5.361, null],  // blank keycap
        [81.940, 28.660, 5.573, 5.361, 'ActionR'],
        [5.263, 38.763, 4.231, 5.361, 'Escape'],
        [9.494, 38.763, 4.128, 5.361, '1'],
        [13.622, 38.763, 4.128, 5.361, '2'],
        [17.750, 38.763, 4.025, 5.361, '3'],
        [21.775, 38.763, 4.025, 5.361, '4'],
        [25.800, 38.763, 4.076, 5.361, '5'],
        [29.876, 38.763, 4.076, 5.361, '6'],
        [33.953, 38.763, 4.025, 5.361, '7'],
        [37.977, 38.763, 3.973, 5.361, '8'],
        [41.950, 38.763, 3.973, 5.361, '9'],
        [45.924, 38.763, 3.818, 5.361, '0'],
        [49.742, 38.763, 3.818, 5.361, '-'],
        [53.560, 38.763, 3.818, 5.361, '='],
        [57.379, 38.763, 3.664, 5.361, '`'],
        [61.042, 38.763, 5.934, 5.361, 'Backspace'],
        [66.976, 38.763, 3.560, 5.361, 'Reset'],
        [72.291, 38.763, 4.231, 5.361, 'HomeClr'],
        [76.522, 38.763, 3.767, 5.361, 'NumpadAdd'],
        [80.289, 38.763, 3.664, 5.361, 'NumpadMultiply'],
        [83.953, 38.763, 3.767, 5.361, 'NumpadDivide'],
        [5.366, 46.804, 6.347, 5.567, 'Tab'],
        [11.713, 46.804, 4.076, 5.567, 'q'],
        [15.789, 46.804, 4.025, 5.567, 'w'],
        [19.814, 46.804, 4.128, 5.567, 'e'],
        [23.942, 46.804, 4.076, 5.567, 'r'],
        [28.019, 46.804, 4.076, 5.567, 't'],
        [32.095, 46.804, 4.025, 5.567, 'y'],
        [36.120, 46.804, 3.973, 5.567, 'u'],
        [40.093, 46.804, 3.973, 5.567, 'i'],
        [44.066, 46.804, 3.818, 5.567, 'o'],
        [47.884, 46.804, 3.922, 5.567, 'p'],
        [51.806, 46.804, 3.818, 5.567, 'EAcute'],
        [55.624, 46.804, 3.767, 5.567, 'CCedilla'],
        [59.391, 46.804, 3.767, 5.567, 'CircumflexDiaeresis'],
        [63.158, 46.804, 3.818, 5.567, '['],
        [66.976, 46.804, 3.664, 5.567, ']'],
        [72.394, 46.804, 4.180, 5.567, 'Numpad7'],
        [76.574, 46.804, 3.715, 5.567, 'Numpad8'],
        [80.289, 46.804, 3.715, 5.567, 'Numpad9'],
        [84.004, 46.804, 3.767, 5.567, 'NumpadSubtract'],
        [5.418, 54.433, 6.863, 5.773, 'ControlLeft'],
        [12.281, 54.433, 4.438, 5.773, 'a'],
        [16.718, 54.433, 4.076, 5.773, 's'],
        [20.795, 54.433, 4.128, 5.773, 'd'],
        [24.923, 54.433, 4.076, 5.773, 'f'],
        [28.999, 54.433, 4.025, 5.773, 'g'],
        [33.024, 54.433, 4.025, 5.773, 'h'],
        [37.049, 54.433, 4.128, 5.773, 'j'],
        [41.176, 54.433, 3.818, 5.773, 'k'],
        [44.995, 54.433, 3.922, 5.773, 'l'],
        [48.916, 54.433, 3.922, 5.773, ';'],
        [52.838, 54.433, 3.922, 5.773, "'"],
        [56.760, 54.433, 6.502, 5.773, 'Enter'],
        [63.261, 54.433, 3.818, 5.773, 'GraveEszett'],  // \u00DF / grave accent
        [67.079, 54.433, 3.612, 5.773, 'NumLock'],  // CUR LOCK
        [72.549, 54.433, 4.128, 5.773, 'Numpad4'],
        [76.677, 54.433, 3.715, 5.773, 'Numpad5'],
        [80.392, 54.433, 3.715, 5.773, 'Numpad6'],
        [84.108, 54.433, 3.663, 5.773, 'NumpadComma'],
        [5.470, 62.268, 8.720, 5.361, 'ShiftLeft'],
        [14.190, 62.268, 4.489, 5.361, 'z'],
        [18.679, 62.268, 4.025, 5.361, 'x'],
        [22.704, 62.268, 4.128, 5.361, 'c'],
        [26.832, 62.268, 4.076, 5.361, 'v'],
        [30.908, 62.268, 3.973, 5.361, 'b'],
        [34.881, 62.268, 4.128, 5.361, 'n'],
        [39.009, 62.268, 4.128, 5.361, 'm'],
        [43.137, 62.268, 3.922, 5.361, ','],
        [47.059, 62.268, 3.922, 5.361, '.'],
        [50.980, 62.268, 4.025, 5.361, '/'],
        [55.005, 62.268, 8.256, 5.361, 'ShiftRight'],
        [63.261, 62.268, 3.818, 5.361, 'GuillemetsAngled'],
        [67.079, 62.268, 3.818, 13.814, 'Help'],
        [72.755, 62.268, 4.128, 5.361, 'Numpad1'],
        [76.883, 62.268, 3.818, 5.361, 'Numpad2'],
        [80.702, 62.268, 3.818, 5.361, 'Numpad3'],
        [84.520, 62.268, 3.819, 13.814, 'NumpadEnter'],
        [4.799, 70.103, 7.792, 5.979, 'Pause'],
        [12.590, 70.103, 4.231, 5.979, 'CapsLock'],
        [16.821, 70.103, 36.120, 5.979, 'Space'],
        [52.941, 70.103, 3.715, 5.979, null],  // blank keycap
        [56.656, 70.103, 6.605, 5.979, 'Rubout'],
        [63.261, 70.103, 3.818, 5.979, 'IntlBackslash'],
        [72.859, 70.103, 7.946, 5.979, 'Numpad0'],  // INS / 0
        [80.805, 70.103, 3.818, 5.979, 'NumpadDecimal'],  // DEL / .
        ];
        return layout;
    }
    // ==================== IMMERSIVE FULL SCREEN ====================
    // The full screen button (or F11) puts the page in full screen and
    // switches to an immersive layout (body.immersive, styled in
    // icon-styles.css): the bezel goes, and the simulated screen is zoomed
    // to the full height of the real one (or its full width, on a screen
    // narrower than 4:3). The power switch, the control panel and the
    // on-screen keyboard stay available:
    // - the keyboard sits at the bottom, scaled to fit, in one of three
    //   modes: "Overlay" (over the bottom of the screen, which keeps its full
    //   height), "Below" (the screen shrinks to fit above it) or "Off";
    // - the control panel can be shown or hidden; it starts hidden if it
    //   would cover the screen;
    // - the buttons and the panel fade out after a few seconds without
    //   mouse movement and come back as soon as the mouse moves.
    // Leaving full screen (the button, F11 or Esc) restores the normal page.
    // If the browser refuses full screen, the immersive layout still fills
    // the window, and the button leaves it.
    setupFullscreen() {
        const btn = document.getElementById('fullscreen-btn');
        
        btn.addEventListener('click', () => {
            btn.blur();
            this.toggleFullscreen();
        });
        
        window.addEventListener('keydown', (e) => {
            if (e.key === 'F11') {
                e.preventDefault();
                this.toggleFullscreen();
            }
        });
        
        document.addEventListener('fullscreenchange', () => { this.onFullscreenChange(); });
        document.addEventListener('webkitfullscreenchange', () => { this.onFullscreenChange(); });
        document.addEventListener('mozfullscreenchange', () => { this.onFullscreenChange(); });

        this.immersive = false;
        this.immKeyboardMode = 'overlay';   // 'overlay', 'below' or 'off'
        this.immKeyboardScale = 1;
        // Where the keyboard has been dragged to, from its place at the
        // bottom centre, in screen pixels (the grip handle; Reset clears it).
        this.immKbDragX = 0;
        this.immKbDragY = 0;
        this.immIdleTimer = null;

        const kbBtn = document.getElementById('imm-keyboard-btn');
        kbBtn.addEventListener('click', () => {
            kbBtn.blur();
            const next = { overlay: 'below', below: 'off', off: 'overlay' };
            this.immKeyboardMode = next[this.immKeyboardMode];
            this.layoutImmersive();
        });
        const panelBtn = document.getElementById('imm-panel-btn');
        panelBtn.addEventListener('click', () => {
            panelBtn.blur();
            document.body.classList.toggle('imm-panel-hidden');
            this.updateImmersiveButtons();
        });

        // Fade the controls while the mouse is still (see wakeImmersiveChrome).
        const wake = () => this.wakeImmersiveChrome();
        window.addEventListener('mousemove', wake);
        window.addEventListener('pointerdown', wake);
        this.updateImmersiveButtons();
    }

    isFullscreen() {
        return !!(document.fullscreenElement ||
                  document.webkitFullscreenElement ||
                  document.mozFullScreenElement);
    }
    
    toggleFullscreen() {
        if (this.immersive) {
            this.exitImmersive();
        } else {
            this.enterImmersive();
        }
    }

    enterImmersive() {
        // The whole page goes full screen, not just the screen, so the
        // control panel, power switch and keyboard stay available.
        const page = document.documentElement;
        this.immersive = true;
        // The keyboard starts small (Rob); its size on the page comes back
        // on leaving.
        this.pageKeyboardScale = Math.round((this.keyboardScale || 1) * 100);
        this.setKeyboardScalePercent(ICONSimulator.IMMERSIVE_KEYBOARD_SCALE);
        document.body.classList.add('immersive');
        this.layoutImmersive();
        // Start with the panel hidden if it would cover the screen.
        const panel = document.querySelector('.system-selector');
        const screenLeft = this.canvas.getBoundingClientRect().left;
        document.body.classList.toggle('imm-panel-hidden',
            panel.getBoundingClientRect().right + 10 > screenLeft);
        this.updateImmersiveButtons();
        this.wakeImmersiveChrome();

        if (this.isFullscreen()) return;
        const request = page.requestFullscreen || page.webkitRequestFullscreen ||
                        page.mozRequestFullScreen || page.msRequestFullscreen;
        if (!request) return;
        try {
            const result = request.call(page);
            // Refused (in a frame, say): the layout still fills the window.
            if (result && result.catch) result.catch(err => console.log('Full screen refused:', err.message));
        } catch (err) {
            console.log('Full screen refused:', err.message);
        }
    }

    exitImmersive() {
        this.immersive = false;
        document.body.classList.remove('immersive', 'imm-idle', 'imm-panel-hidden',
                                       'imm-kb-off', 'imm-kb-below');
        clearTimeout(this.immIdleTimer);
        if (this.pageKeyboardScale) this.setKeyboardScalePercent(this.pageKeyboardScale);
        const mc = document.querySelector('.monitor-container');
        mc.style.removeProperty('--imm-kb-dock');
        this.updateImmersiveButtons();
        if (this.isFullscreen()) {
            const exit = document.exitFullscreen || document.webkitExitFullscreen ||
                         document.mozCancelFullScreen || document.msExitFullscreen;
            if (exit) {
                const result = exit.call(document);
                if (result && result.catch) result.catch(() => {});
            }
        }
        this.scheduleFitMachine();
    }
    
    onFullscreenChange() {
        const isFullscreen = this.isFullscreen();
        console.log(isFullscreen ? 'Entered fullscreen mode' : 'Exited fullscreen mode');
        // Esc (or the browser's own controls) left full screen.
        if (!isFullscreen && this.immersive) {
            this.exitImmersive();
            return;
        }
        this.scheduleFitMachine();
    }

    // Size the keyboard to the screen and, in "Below" mode, make room for it.
    // The screen's own size and position are CSS (icon-styles.css), from
    // --imm-kb-dock, the height kept free for the keyboard.
    layoutImmersive() {
        const body = document.body;
        const mode = this.immKeyboardMode;
        body.classList.toggle('imm-kb-off', mode === 'off');
        body.classList.toggle('imm-kb-below', mode === 'below');
        this.updateImmersiveButtons();
        // Shown smaller than 640x480 (a small window), blend rather than drop
        // pixel rows; see fitMachineToWindow().
        const shownH = this.canvas.getBoundingClientRect().height;
        this.canvas.style.imageRendering = shownH * window.devicePixelRatio < 480 ? 'auto' : '';

        const wrapper = document.getElementById('keyboard-drag-wrapper');
        const mc = document.querySelector('.monitor-container');
        if (mode === 'off') {
            mc.style.removeProperty('--imm-kb-dock');
            return;
        }
        const unit = Array.from(wrapper.querySelectorAll('.keyboard-unit'))
            .find(el => el.offsetParent !== null);
        if (!unit) return;
        // The keyboard's size as drawn now, at the current scale, gives its
        // natural size.
        const rect = unit.getBoundingClientRect();
        const s0 = this.immKeyboardScale;
        const naturalW = rect.width / s0, naturalH = rect.height / s0;
        if (!naturalW || !naturalH) return;
        const vw = window.innerWidth, vh = window.innerHeight;
        // At most the full width, and at most 45% of the height; the
        // Keyboard Scale slider scales that up or down.
        let scale = Math.min(vw * 0.98 / naturalW, vh * 0.45 / naturalH) * (this.keyboardScale || 1);
        scale = Math.min(scale, vw / naturalW, vh * 0.9 / naturalH);
        this.immKeyboardScale = scale;
        wrapper.style.setProperty('--imm-kb-scale', scale);
        // Then nudge it so the keyboard itself (not the wrapper, which can
        // be a little larger) is centred and sits on the bottom edge.
        // (Measured without the distance it has been dragged.)
        const placed = unit.getBoundingClientRect();
        const shiftX = (parseFloat(wrapper.style.getPropertyValue('--imm-kb-x')) || 0) +
                       vw / 2 - (placed.left + placed.width / 2 - this.immKbDragX);
        const shiftY = (parseFloat(wrapper.style.getPropertyValue('--imm-kb-y')) || 0) +
                       vh - (placed.bottom - this.immKbDragY);
        wrapper.style.setProperty('--imm-kb-x', `${shiftX}px`);
        wrapper.style.setProperty('--imm-kb-y', `${shiftY}px`);
        // "Below" mode keeps the keyboard's height free for it, measured from
        // the top of its keys (a trackball that rises above them sits beside
        // the screen, or overlaps its corner on a narrow screen).
        const keys = unit.querySelector('.keyboard-housing, .cemcorp-keyboard-housing, img') || unit;
        const kbTop = keys.getBoundingClientRect().top - this.immKbDragY;
        const dock = Math.ceil(vh - kbTop);
        if (mode === 'below') {
            mc.style.setProperty('--imm-kb-dock', `${Math.max(0, Math.min(dock, vh * 0.9))}px`);
        } else {
            mc.style.removeProperty('--imm-kb-dock');
        }
    }

    applyImmersiveDrag() {
        const wrapper = document.getElementById('keyboard-drag-wrapper');
        wrapper.style.setProperty('--imm-kb-dx', `${this.immKbDragX}px`);
        wrapper.style.setProperty('--imm-kb-dy', `${this.immKbDragY}px`);
    }

    updateImmersiveButtons() {
        const labels = { overlay: 'Overlay', below: 'Below', off: 'Off' };
        const titles = {
            overlay: 'Keyboard over the screen. Click: keyboard below the screen',
            below: 'Keyboard below the screen. Click: hide the keyboard',
            off: 'Keyboard hidden. Click: show the keyboard over the screen'
        };
        const label = document.getElementById('imm-keyboard-label');
        const kbBtn = document.getElementById('imm-keyboard-btn');
        if (label) label.textContent = labels[this.immKeyboardMode];
        if (kbBtn) kbBtn.title = titles[this.immKeyboardMode];
        const panelBtn = document.getElementById('imm-panel-btn');
        if (panelBtn) {
            panelBtn.classList.toggle('active', !document.body.classList.contains('imm-panel-hidden'));
        }
        const fsBtn = document.getElementById('fullscreen-btn');
        if (fsBtn) fsBtn.title = this.immersive ? 'Leave full screen (F11 or Esc)' : 'Full screen (F11)';
    }

    // In full screen, the buttons and the panel fade after 3 seconds
    // without mouse movement, unless the mouse is over one of them.
    wakeImmersiveChrome() {
        if (!this.immersive) return;
        document.body.classList.remove('imm-idle');
        clearTimeout(this.immIdleTimer);
        const fade = () => {
            if (!this.immersive) return;
            if (document.querySelector('.imm-chrome:hover') ||
                document.activeElement && document.activeElement.closest &&
                document.activeElement.closest('.imm-chrome input, .imm-chrome select')) {
                this.immIdleTimer = setTimeout(fade, 1000);
                return;
            }
            document.body.classList.add('imm-idle');
        };
        this.immIdleTimer = setTimeout(fade, 3000);
    }

    // ==================== FIT MACHINE TO WINDOW ====================
    // Scales .simulator-container so the monitor (and the keyboard, where it
    // reaches up beside them) clears the fixed control panel on the left and
    // the fullscreen/power controls on the right. Replaces the old stepped
    // @media scale rules, which also scaled at widths where nothing overlapped.
    setupFitMachine() {
        const container = document.querySelector('.simulator-container');
        this.simScale = 1;
        window.addEventListener('resize', () => this.scheduleFitMachine());
        window.addEventListener('load', () => this.scheduleFitMachine());
        // Model switch / photo keyboard toggle change classes on the container;
        // images loading or keyboards switching change its layout size.
        new MutationObserver(() => this.scheduleFitMachine())
            .observe(container, { attributes: true, attributeFilter: ['class'] });
        if (window.ResizeObserver) {
            const ro = new ResizeObserver(() => this.scheduleFitMachine());
            ro.observe(container);
            // In full screen the keyboard is out of the container's flow.
            ro.observe(document.getElementById('keyboard-drag-wrapper'));
        }
        this.fitMachineToWindow();
    }

    scheduleFitMachine() {
        if (this.fitMachinePending) return;
        this.fitMachinePending = true;
        // setTimeout rather than requestAnimationFrame: rAF doesn't run in a
        // hidden tab, which would leave a stale scale until it is shown.
        setTimeout(() => {
            this.fitMachinePending = false;
            this.fitMachineToWindow();
        }, 0);
    }

    fitMachineToWindow() {
        if (this.immersive) {
            this.layoutImmersive();
            return;
        }
        const container = document.querySelector('.simulator-container');
        const panel = document.querySelector('.system-selector');
        const rightControls = [document.getElementById('fullscreen-btn'),
                               document.getElementById('power-switch')];
        if (!container || !panel) return;

        const GAP = 15;          // clearance between machine and controls
        const MIN_SCALE = 0.3;   // below this, let the panel overlap instead
        const s0 = this.simScale || 1;

        // Everything in page coordinates (viewport + scroll), since the
        // controls are positioned on the page and scroll with it.
        const sy = window.scrollY;
        const cRect = container.getBoundingClientRect();
        const cTop = cRect.top + sy;
        const centerX = cRect.left + cRect.width / 2;

        // Machine parts, in unscaled units relative to the container's
        // top-centre (the transform origin). A keyboard the user has moved or
        // resized is measured where it normally sits, so moving it doesn't
        // change the size of the machine.
        const wrapper = document.getElementById('keyboard-drag-wrapper');
        const wRect = wrapper.getBoundingClientRect();
        const moved = new DOMMatrix(getComputedStyle(wrapper).transform);
        const anchorX = wRect.left + wRect.width / 2, anchorY = wRect.top;
        const homeX = (x) => anchorX - moved.e * s0 + (x - anchorX) / moved.a;
        const homeY = (y) => anchorY - moved.f * s0 + (y - anchorY) / moved.a;
        const parts = [];
        container.querySelectorAll('.monitor-unit, .keyboard-unit').forEach(el => {
            if (el.offsetParent === null) return;           // hidden variant
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) return;
            let { left, right, top, bottom } = r;
            if (wrapper.contains(el)) {
                left = homeX(left); right = homeX(right);
                top = homeY(top); bottom = homeY(bottom);
            }
            parts.push({
                half: Math.max(centerX - left, right - centerX) / s0,
                top: (top + sy - cTop) / s0,
                bottom: (bottom + sy - cTop) / s0
            });
        });

        const p = panel.getBoundingClientRect();
        const bands = [{ top: p.top + sy, bottom: p.bottom + sy, room: centerX - (p.right + GAP) }];
        rightControls.forEach(el => {
            if (!el) return;
            const r = el.getBoundingClientRect();
            bands.push({ top: r.top + sy, bottom: r.bottom + sy, room: (r.left - GAP) - centerX });
        });

        const fits = (s) => parts.every(part => bands.every(b => {
            const top = cTop + part.top * s, bottom = cTop + part.bottom * s;
            const besideBand = top < b.bottom && bottom > b.top;
            return !besideBand || part.half * s <= b.room;
        }));

        let scale = 1;
        while (scale > MIN_SCALE && !fits(scale)) scale = Math.round((scale - 0.01) * 100) / 100;
        scale = Math.max(scale, MIN_SCALE);

        this.simScale = scale;
        container.style.setProperty('--sim-scale', scale);
        // Shown smaller than 640x480, hard-edged pixels would drop whole rows and
        // columns, and with them the ICON font's one-pixel strokes: blend instead.
        this.canvas.style.imageRendering = scale * window.devicePixelRatio < 1 ? 'auto' : '';
        // A transform doesn't change layout size; pull the margins in so the
        // page scrolls to the scaled size, not the unscaled one.
        const w = container.offsetWidth, h = container.offsetHeight;
        const sideMargin = scale < 1 ? `${-w * (1 - scale) / 2}px` : '';
        container.style.marginLeft = sideMargin;
        container.style.marginRight = sideMargin;
        container.style.marginBottom = scale < 1 ? `${-h * (1 - scale)}px` : '';
    }
    
    setupPowerSwitch() {
        const powerSwitch = document.getElementById('power-switch');
        const container = document.querySelector('.simulator-container');
        
        powerSwitch.addEventListener('click', () => {
            this.isPoweredOn = !this.isPoweredOn;
            
            const boot = ++this.bootId;   // also abandons any boot in progress
            if (this.isPoweredOn) {
                powerSwitch.classList.add('on');
                container.classList.add('powered-on');
                console.log('Power ON');
                this.resetLocks();
                setTimeout(() => this.startBoot(boot), 500);
            } else {
                powerSwitch.classList.remove('on');
                container.classList.remove('powered-on');
                console.log('Power OFF');
                if (this.accentComposer) this.accentComposer.cancel();
                if (this.programManager.isRunning()) {
                    this.programManager.stop({ showScreen: false });
                }
                this.programManager.resetMenu();
                this.stopCursorBlink();
                this.clearScreen();
                this.updateLockLEDs();   // lock lights go dark while off
                this.loginState = 'username';
                this.usernameInput = '';
                this.passwordInput = '';
                this.loginActive = false;
            }
        });
    }
    
    setupSystemSelector() {
        const container = document.querySelector('.simulator-container');
        const icon2Button = document.getElementById('icon2-button');
        const burroughsButton = document.getElementById('burroughs-button');
        const icon2Led = document.getElementById('icon2-led');
        const burroughsLed = document.getElementById('burroughs-led');
        const powerSwitch = document.getElementById('power-switch');
        
        this.bootStyle = 'iconix';
        icon2Led.classList.add('active');
        
        icon2Button.addEventListener('click', () => {
            if (this.bootStyle !== 'iconix') {
                this.bootStyle = 'iconix';
                icon2Led.classList.add('active');
                burroughsLed.classList.remove('active');
                container.classList.remove('cemcorp-mode');
                console.log('System selected: ICON 2 (ICONIX)');
                if (this.isPoweredOn) {
                    powerSwitch.click();
                    setTimeout(() => { powerSwitch.click(); }, 400);
                }
            }
        });
        
        burroughsButton.addEventListener('click', () => {
            if (this.bootStyle !== 'text') {
                this.bootStyle = 'text';
                burroughsLed.classList.add('active');
                icon2Led.classList.remove('active');
                container.classList.add('cemcorp-mode');
                console.log('System selected: Burroughs/CEMCORP');
                if (this.isPoweredOn) {
                    powerSwitch.click();
                    setTimeout(() => { powerSwitch.click(); }, 400);
                }
            }
        });
    }
    
    async startBoot(boot) {
        const abandoned = () => boot !== this.bootId;
        if (abandoned()) return;
        this.showDiagnostics();
        await this.delay(2000);
        if (abandoned()) return;
        this.clearScreen();
        await this.showBootCodeWithCursor(abandoned);
        if (abandoned()) return;
        this.redrawLogin();
    }
    
    showDiagnostics() {
        this.clearScreen();
        const color = this.bootStyle === 'iconix' ? '#FFFFFF' : '#00FFFF';
        const boxLeft = 11 * 8;
        const boxTop = 6 * TEXT_CELL_HEIGHT - 2;
        const boxWidth = 56 * 8;
        const boxHeight = 12 * TEXT_CELL_HEIGHT;
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(boxLeft, boxTop, boxWidth, boxHeight);
        const titleLineY = boxTop + 24;
        this.ctx.beginPath();
        this.ctx.moveTo(boxLeft, titleLineY);
        this.ctx.lineTo(boxLeft + boxWidth, titleLineY);
        this.ctx.stroke();
        const titleY = boxTop + 2;
        this.font.drawText80('>>>   Diagnostics Report Rev. 1.1   <<<', boxLeft + 40, titleY, color);
        const bodyY = titleLineY + 2;
        this.font.drawText80('Diagnostics report complete, loading boot file', boxLeft + 20, bodyY, color);
    }
    
    async showBootCodeWithCursor(abandoned) {
        const color = this.bootStyle === 'iconix' ? '#FFFFFF' : '#00FFFF';
        const x = 10;
        const y = 10;
        const block = (fill, blockY) => {
            this.ctx.fillStyle = fill;
            this.ctx.fillRect(x, blockY, 8, TEXT_CELL_HEIGHT);
        };
        block(color, y);
        let activityVisible = true;
        const activityInterval = setInterval(() => {
            if (abandoned()) { clearInterval(activityInterval); return; }
            this.ctx.fillStyle = activityVisible ? color : '#000000';
            this.ctx.fillRect(this.canvas.width - 20, 10, 6, 6);
            activityVisible = !activityVisible;
        }, 200);
        await this.delay(2000);
        if (abandoned()) return;
        block('#000000', y);
        this.font.drawText80('0307', x, y, color);
        await this.delay(200);
        if (abandoned()) return;
        block(color, y + TEXT_CELL_HEIGHT);
        await this.delay(2000);
        clearInterval(activityInterval);
    }
    
    // Start a fresh login unless one is already being typed.
    beginLogin() {
        if (this.loginActive) return;
        this.loginState = 'username';
        this.usernameInput = '';
        this.passwordInput = '';
        this.loginActive = true;
    }
    
    // Today's date and time, in the parts the two login screens show.
    loginClock() {
        const now = new Date();
        const months = ['January', 'February', 'March', 'April', 'May', 'June',
                       'July', 'August', 'September', 'October', 'November', 'December'];
        const two = (n) => n.toString().padStart(2, '0');
        const hours = now.getHours();
        return {
            monthDay: `${months[now.getMonth()]} ${now.getDate()}`,
            year: now.getFullYear(),
            time: `${hours % 12 || 12}:${two(now.getMinutes())}:${two(now.getSeconds())} ${hours >= 12 ? 'pm' : 'am'}`
        };
    }
    
    showIconixLogin() {
        this.beginLogin();
        this.clearScreen();
        this.drawIconixLogo();
        const { monthDay, year, time } = this.loginClock();
        const dateStr = `${monthDay}, ${year}`;
        const y = 310;
        this.font.drawText80('UNISYS ICON', 8, y, '#FFFFFF');
        this.font.drawText80('Cluster:  1', 104, y, '#FFFFFF');
        this.font.drawText80('Node: 254', 264, y, '#FFFFFF');
        this.font.drawText80('System Release: 5.00', 392, y, '#FFFFFF');
        this.font.drawText80(dateStr, 104, y + TEXT_CELL_HEIGHT, '#FFFFFF');
        this.font.drawText80(time, 264, y + TEXT_CELL_HEIGHT, '#FFFFFF');
        const promptY = y + 50;
        this.font.drawText40('Login', 64, promptY + 1, '#FFFFFF');
        const loginBoxX = 232;
        const loginBoxWidth = 280;
        const loginBoxY = promptY;
        const loginBoxHeight = TEXT_CELL_HEIGHT + 2;
        if (this.loginState === 'username') {
            this.ctx.fillStyle = '#FFFFFF';
            this.ctx.fillRect(loginBoxX, loginBoxY, loginBoxWidth, loginBoxHeight);
            if (this.usernameInput) {
                this.font.drawText40(this.usernameInput, loginBoxX + 6, loginBoxY + 1, '#000000');
            }
        } else {
            this.ctx.strokeStyle = '#FFFFFF';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(loginBoxX, loginBoxY, loginBoxWidth, loginBoxHeight);
            if (this.usernameInput) {
                this.font.drawText40(this.usernameInput, loginBoxX + 6, loginBoxY + 1, '#FFFFFF');
            }
        }
        this.font.drawText40('Password', 64, promptY + 31, '#FFFFFF');
        const passwordBoxX = 232;
        const passwordBoxWidth = 348;
        const passwordBoxY = promptY + 30;
        if (this.loginState === 'password') {
            this.ctx.fillStyle = '#FFFFFF';
            this.ctx.fillRect(passwordBoxX, passwordBoxY, passwordBoxWidth, loginBoxHeight);
            if (this.passwordInput) {
                const maskedPassword = '·'.repeat(this.passwordInput.length);
                this.font.drawText40(maskedPassword, passwordBoxX + 6, passwordBoxY + 1, '#000000');
            }
        } else {
            this.ctx.strokeStyle = '#FFFFFF';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(passwordBoxX, passwordBoxY, passwordBoxWidth, loginBoxHeight);
        }
        this.font.drawText80('For information, press the HELP key', 8, promptY + 70, '#FFFFFF');
    }
    
    drawIconixLogo() {
        const centerX = this.canvas.width / 2;
        const logoWidth = 500;
        const logoHeight = 294;
        const logoX = centerX - (logoWidth / 2);
        const logoY = 20;
        this.ctx.drawImage(this.iconixLogo, logoX, logoY, logoWidth, logoHeight);
    }
    
    showTextLogin() {
        this.beginLogin();
        this.clearScreen();
        const logo = this.cemcorpLogo;
        if (!logo.complete) {
            // Draw the screen once the logo arrives, if it is still wanted.
            logo.onload = () => {
                if (this.loginActive && this.bootStyle === 'text') this.showTextLogin();
            };
            return;
        }
        const logoWidth = 500;
        const logoHeight = (logo.height / logo.width) * logoWidth;
        this.ctx.drawImage(logo, 62, 0, logoWidth, logoHeight);
        // The text fills the last eight of the screen's 24 lines, just below the logo.
        this.drawTextLoginContent(16 * TEXT_CELL_HEIGHT);
    }
    
    drawTextLoginContent(startY) {
        const { monthDay, year, time } = this.loginClock();
        const dateStr = `${monthDay} ${year} ${time}`;
        const lineHeight = TEXT_CELL_HEIGHT;
        let y = startY;
        const indent = 50;
        const extraIndent = 162;
        this.font.drawText80('ICON Series SSW Release 4.04.01 - August 1991', extraIndent, y, '#00FFFF');
        y += lineHeight;
        this.font.drawText80('Based on QNX 2.05b from Quantum Software Systems', extraIndent, y, '#00FFFF');
        y += lineHeight;
        this.font.drawText80('Copyright (c) 1983, 1985        DISKETTE BOOTFILE', extraIndent, y, '#00FFFF');
        y += lineHeight * 2;
        this.font.drawText80('UNISYS ICON SSW Release 4.04 Node 16', indent, y, '#00FFFF');
        y += lineHeight;
        this.font.drawText80(dateStr, indent, y, '#00FFFF');
        y += lineHeight;
        this.font.drawText80('Login: ' + this.usernameInput, indent, y, '#00FFFF');
        if (this.loginState === 'username') {
            this.ctx.fillStyle = '#00FFFF';
            this.ctx.fillRect(indent + 56 + (this.usernameInput.length * 8), y, 8, TEXT_CELL_HEIGHT);
        } else if (this.loginState === 'password') {
            y += lineHeight;
            this.font.drawText80('Password:', indent, y, '#00FFFF');
            this.ctx.fillStyle = '#00FFFF';
            this.ctx.fillRect(indent + 80, y, 8, TEXT_CELL_HEIGHT);
        }
    }
    
    startCursorBlink(x, y, color = '#FFFFFF') {
        this.stopCursorBlink();
        this.cursorX = x;
        this.cursorY = y;
        let visible = true;
        this.cursorInterval = setInterval(() => {
            this.ctx.fillStyle = visible ? color : '#000000';
            this.ctx.fillRect(x, y, 8, TEXT_CELL_HEIGHT);
            visible = !visible;
        }, 500);
    }
    
    stopCursorBlink() {
        clearInterval(this.cursorInterval);
        this.cursorInterval = null;
    }
    
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    
    setupKeyboardShape() {
        const housing = document.querySelector('.keyboard-housing');
        const body    = document.querySelector('.keyboard-body');
        const W = housing.offsetWidth;
        const H = housing.offsetHeight;
        const R  = 10;
        const TW = 200;
        const TR = 100;
        const TH = 130;
        const p = (n) => Math.round(n);
        const path = [
            `M ${p(R)} ${p(TH)}`,
            `Q 0 ${p(TH)}, 0 ${p(TH+R)}`,
            `L 0 ${p(TH+H-R)}`,
            `Q 0 ${p(TH+H)}, ${p(R)} ${p(TH+H)}`,
            `L ${p(W-R)} ${p(TH+H)}`,
            `Q ${p(W)} ${p(TH+H)}, ${p(W)} ${p(TH+H-R)}`,
            `L ${p(W)} ${p(TH)}`,
            `L ${p(W)} ${p(TR)}`,
            `A ${TR} ${TR} 0 1 0 ${p(W-TW)} ${p(TR)}`,
            `L ${p(W-TW)} ${p(TH)}`,
            `L ${p(R)} ${p(TH)}`,
            `Z`
        ].join(' ');
        body.style.clipPath = `path('${path}')`;
    }
    
    // A clicked control (the power switch, a slider, the font menu...) keeps
    // keyboard focus, so Enter or Space would "click" the power switch again
    // and the arrow keys would move a slider. While the machine is on, the
    // keyboard belongs to the ICON: the first key takes focus off the control.
    // (The keyboard-position text boxes are left alone so they can be typed in.)
    releaseControlFocus(e) {
        const el = document.activeElement;
        if (!this.isPoweredOn || !el || !el.matches) return;
        if (el.matches('button, select, input[type="range"], input[type="checkbox"]')) {
            e.preventDefault();
            el.blur();
        }
    }

    clearScreen() {
        this.ctx.fillStyle = '#000000';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    
    setupKeyboard() {
        // Whatever modifiers are held on the real keyboard when a simulated
        // key is clicked apply to that click. Capture phase, so this runs
        // before any key's own pointerdown handler.
        window.addEventListener('pointerdown', (e) => {
            this.physicalModifiers = {
                shiftKey: !!e.shiftKey, ctrlKey: !!e.ctrlKey, altKey: !!e.altKey
            };
        }, true);

        window.addEventListener('keydown', (e) => {
            if (this.isTextField(e.target)) return;
            this.heldKeys.set(e.code, { key: e.key, code: e.code, keyCode: e.keyCode, location: e.location });
            this.releaseControlFocus(e);
            this.handleKeyDown(e);
            this.deliverKey(this.composeAccent(this.cemcorpKeypadEvent(e, false)));
        });
        
        window.addEventListener('keyup', (e) => {
            const held = this.heldKeys.delete(e.code);
            if (!held && this.isTextField(e.target)) return;
            this.handleKeyUp(e);
            e = this.cemcorpKeypadEvent(e, true);
            if (this.programManager.isRunning()) {
                this.programManager.handleRelease(e);
            }
            // A latched on-screen modifier is used up by the next key, real or simulated.
            if (!['Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) {
                this.releaseLatchedModifiers();
            }
        });
        
        window.addEventListener('blur', () => this.releaseHeldKeys());
        
        const activeSimulatedKeys = new Map();
		const pressSimulatedKey = (key, pointerId) => {
			const keyValue = key.getAttribute('data-key');
			if (!keyValue) {
				return;
			}
			key.classList.add('active');
			activeSimulatedKeys.set(pointerId, {
				key,
				keyValue
			});
			this.handleKeyPress(keyValue);
		};
		const releaseSimulatedKey = (pointerId) => {
			const active = activeSimulatedKeys.get(pointerId);
			if (!active) {
				return;
			}
			activeSimulatedKeys.delete(pointerId);
			active.key.classList.remove('active');
			this.handleKeyRelease(active.keyValue);
		};
		const bindSimulatedKey = (key) => {
			key.addEventListener('pointerdown', (e) => {
				if (activeSimulatedKeys.has(e.pointerId)) {
					return;
				}
				e.preventDefault();
				pressSimulatedKey(key, e.pointerId);
			});
		};
		this.keys.forEach(bindSimulatedKey);
		this.cemcorpKeys.forEach(bindSimulatedKey);
		window.addEventListener('pointerup', (e) => {
			releaseSimulatedKey(e.pointerId);
		});
		window.addEventListener('pointercancel', (e) => {
			releaseSimulatedKey(e.pointerId);
		});
    }

    // The panel's text boxes keep their own keystrokes; the ICON never sees them.
    isTextField(el) {
        return !!el && !!el.matches &&
            el.matches('textarea, [contenteditable], input:not([type="range"]):not([type="checkbox"])');
    }

    // When the window loses focus (Alt+Tab, Ctrl+Tab...) the browser never
    // reports the keys being let go, which would leave Ctrl held down in the
    // running program. Release them all here, by the normal keyup route.
    releaseHeldKeys() {
        for (const key of [...this.heldKeys.values()]) {
            window.dispatchEvent(new KeyboardEvent('keyup', key));
        }
    }

    // Send a key press to whatever has the keyboard: program, login or menu.
    deliverKey(event) {
        if (this.programManager.isRunning()) {
            this.programManager.handleInput(event);
        } else if (this.loginActive) {
            this.handleLoginInput(event);
        } else if (this.programManager.isMenuActive()) {
            this.programManager.handleMenuInput(event);
        }
    }
	
	// Physical key identity.
	//
	// Every on-screen key has a data-key name, and that name is the key's
	// identity everywhere in the simulator: on-screen clicks carry it as
	// event.physicalKey, and dataKeyForCode() gives it for a real keyboard
	// event (from event.code, the physical key, so the keypad 1 and the main
	// 1 stay distinct). Returns '' for real keys the active ICON keyboard lacks.
	dataKeyForCode(code) {
		if (!code) return '';
		const cemcorp = this.bootStyle === 'text';

		let m = /^Digit([0-9])$/.exec(code);
		if (m) return m[1];
		m = /^Key([A-Z])$/.exec(code);
		if (m) return m[1].toLowerCase();

		const common = {
			Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
			Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
			// The ICON keyboards have one Control key; modern F13/F14 stand in for Action.
			ControlRight: 'ControlLeft', F13: 'ActionL', F14: 'ActionR',
			MetaLeft: '', MetaRight: '', ContextMenu: ''
		};
		const icon2 = {
			AltRight: 'AltLeft', Delete: 'Rubout', IntlBackslash: '',
			Insert: '', Home: '', End: '', PageUp: '', PageDown: ''
		};
		const cem = {
			// CUR LOCK keypad: the dual-legend keys carry the cursor functions.
			ArrowLeft: 'Numpad1', ArrowDown: 'Numpad2', ArrowRight: 'Numpad3',
			ArrowUp: 'Numpad5', Insert: 'Numpad0', Delete: 'NumpadDecimal',
			Home: 'HomeClr',
			// Both PC backslash keys are the one \ key, on the bottom row.
			Backslash: 'IntlBackslash', IntlBackslash: 'IntlBackslash',
			AltLeft: '', AltRight: '', ScrollLock: 'NumLock', PrintScreen: '',  // Scroll Lock = CUR LOCK
			NumLock: '',  // no Num Lock on the CEMCORP keyboard
			End: '', PageUp: '', PageDown: ''
		};
		const specific = cemcorp ? cem : icon2;
		if (code in specific) return specific[code];
		if (code in common) return common[code];
		return code;
	}

	// Light (or release) every on-screen key with this data-key name.
	setKeyActive(dataKey, active) {
		if (!dataKey) return;
		document.querySelectorAll('[data-key]').forEach(el => {
			if (el.getAttribute('data-key') === dataKey) {
				el.classList.toggle('active', active);
			}
		});
	}

	highlightKey(code, pressed) {
		this.setKeyActive(this.dataKeyForCode(code), pressed);
	}
    
    // lock: 'capsLock', 'scrollLock', 'numLock' or 'curLock'.
    toggleLock(lock) {
        this[lock] = !this[lock];
        this.updateLockLEDs();
    }

    handleKeyDown(e) {
        const cemcorp = this.bootStyle === 'text';
        if (!e.repeat) {   // a held lock key toggles once
            if (e.key === 'CapsLock') this.toggleLock('capsLock');
            // On the CEMCORP keyboard a real Scroll Lock key is CUR LOCK.
            if (e.key === 'ScrollLock') this.toggleLock(cemcorp ? 'curLock' : 'scrollLock');
            // The CEMCORP keyboard has no Num Lock (its keypad uses CUR LOCK, which
            // a real Scroll Lock key toggles), so a real Num Lock does nothing there.
            if (e.key === 'NumLock' && !cemcorp) this.toggleLock('numLock');
        }
        this.highlightKey(e.code, true);
        // Function keys belong to the ICON, but while it is off F5 and Ctrl+F5
        // can still reload the page.
        const reload = e.key === 'F5' && !this.isPoweredOn;
        if (e.key.startsWith('F') && e.key.length <= 3 && !reload) {
            e.preventDefault();
        }
    }

    handleKeyUp(e) {
        this.highlightKey(e.code, false);
    }
    
    handleKeyPress(keyValue) {
        if (!keyValue) return;
        if (this.isModifierKey(keyValue)) {
            if (this.latchedModifiers.has(keyValue)) {
                // Clicking a latched modifier again cancels it; its release
                // is sent when this click lets go (handleKeyRelease).
                this.latchedModifiers.delete(keyValue);
                return;
            }
            this.latchedModifiers.add(keyValue);
        }
        let syntheticEvent = this.makeSyntheticKeyEvent(keyValue);
        // Lock keys toggle their state, then still reach the running program
        // (so emulated software and Input Test see them, as with a real keyboard).
        if (keyValue === 'CapsLock') this.toggleLock('capsLock');
        if (keyValue === 'ScrollLock') this.toggleLock('scrollLock');
        // On the CEMCORP keyboard this key is CUR LOCK.
        if (keyValue === 'NumLock') this.toggleLock(this.bootStyle === 'text' ? 'curLock' : 'numLock');
        // Action keys double as the trackball buttons.
        if (keyValue === 'ActionL' || keyValue === 'ActionR') {
            this.handleTrackballClick(keyValue === 'ActionL' ? 'left' : 'right', true);
        }
        if (this.accentComposer) {
            if (syntheticEvent.key === 'Dead') {
                // Dead key: arm the pending accent. The event still flows on as key 'Dead' so
                // programs (e.g. Input Test) can show it; login and menu ignore it.
                this.accentComposer.pressDeadKey(keyValue, !!syntheticEvent.shiftKey);
            } else {
                syntheticEvent = this.composeAccent(syntheticEvent);
            }
        }
        this.deliverKey(syntheticEvent);
    }
    
    handleKeyRelease(keyValue) {
		if (!keyValue) return;
		if (this.latchedModifiers.has(keyValue)) {
			// A latched modifier stays down (and lit) until the next key.
			this.setKeyActive(keyValue, true);
			return;
		}
		this.dispatchKeyRelease(keyValue);
		if (keyValue === 'ActionL' || keyValue === 'ActionR') {
			this.handleTrackballClick(keyValue === 'ActionL' ? 'left' : 'right', false);
		}
		if (!this.isModifierKey(keyValue)) {
			this.releaseLatchedModifiers();
		}
	}

	dispatchKeyRelease(keyValue) {
		if (this.programManager.isRunning()) {
			this.programManager.handleRelease(this.makeSyntheticKeyEvent(keyValue));
		}
	}

    // ---- Modifier keys for on-screen typing ----
    // Two ways to type shifted (or Ctrl / Alt) characters with the simulated
    // keyboards:
    //  * hold Shift / Ctrl / Alt on the real keyboard while clicking a key;
    //  * click an on-screen Shift / Ctrl / Alt key: it latches (stays down and
    //    lit) and applies to the next key, then releases. Clicking it again
    //    cancels it. Programs receive a normal modifier press and release, so
    //    emulated DOS and C64 software see the modifier held as well.
    isModifierKey(keyValue) {
        return keyValue === 'ShiftLeft' || keyValue === 'ShiftRight' ||
               keyValue === 'ControlLeft' || keyValue === 'AltLeft';
    }

    currentModifiers() {
        const latched = this.latchedModifiers;
        const physical = this.physicalModifiers;
        return {
            shiftKey: physical.shiftKey || latched.has('ShiftLeft') || latched.has('ShiftRight'),
            ctrlKey: physical.ctrlKey || latched.has('ControlLeft'),
            altKey: physical.altKey || latched.has('AltLeft')
        };
    }

    releaseLatchedModifiers() {
        if (!this.latchedModifiers.size) return;
        const keys = [...this.latchedModifiers];
        this.latchedModifiers.clear();
        keys.forEach(keyValue => {
            this.setKeyActive(keyValue, false);
            this.dispatchKeyRelease(keyValue);
        });
    }

    // The character a key types, given Shift and Caps Lock, following the
    // legends printed on the active keyboard's keycaps.
    applyShift(dataKey, key, shift) {
        const upper = shift !== this.capsLock;
        if (/^[a-z]$/.test(dataKey)) return upper ? dataKey.toUpperCase() : dataKey;
        if (dataKey === 'EAcute') return upper ? '\u00C9' : '\u00E9';
        if (dataKey === 'CCedilla') return upper ? '\u00C7' : '\u00E7';
        if (!shift) return key;
        const common = {
            '`': '~', '1': '!', '2': '@', '3': '#', '4': '$', '5': '%', '6': '^',
            '7': '&', '8': '*', '9': '(', '0': ')', '-': '_', '=': '+',
            '[': '{', ']': '}', '\\': '|', ';': ':', "'": '"', ',': '<', '.': '>', '/': '?'
        };
        // The CEMCORP \ keycap shows the pipe as a broken bar, as was usual then.
        const cemcorp = { IntlBackslash: '|', GraveEszett: '\u00DF', GuillemetsAngled: '\u00BB' };
        return common[dataKey] || cemcorp[dataKey] || key;
    }
    
    // Build the event object an on-screen key click delivers. On the CEMCORP
    // keyboard, the dual-legend keypad keys send their cursor function while
    // CUR LOCK is lit; physicalKey keeps the key that was actually pressed.
    makeSyntheticKeyEvent(keyValue) {
        let effective = keyValue;
        if (this.bootStyle === 'text' && this.curLock && CEMCORP_CURSOR_KEYS[keyValue]) {
            effective = CEMCORP_CURSOR_KEYS[keyValue];
        }
        const modifiers = this.currentModifiers();
        let key = this.mapKeyValueToKey(effective);
        if (this.isDeadKey(keyValue, modifiers.shiftKey)) {
            key = 'Dead';
        } else if (effective === keyValue) {
            key = this.applyShift(keyValue, key, modifiers.shiftKey);
        }
        return {
            key,
            code: this.mapKeyValueToCode(effective),
            physicalKey: keyValue,
            shiftKey: modifiers.shiftKey,
            ctrlKey: modifiers.ctrlKey,
            altKey: modifiers.altKey,
            metaKey: false,
            preventDefault: () => {},
            stopPropagation: () => {}
        };
    }

    // A real keypad key on the CEMCORP keyboard, rebuilt the way the
    // on-screen key sends it. That keyboard has no Num Lock, so the PC's own
    // Num Lock state (which only changes event.key) is ignored: the key is
    // identified by event.code, and sends its cursor function while CUR LOCK
    // is lit (dual-legend keys only), otherwise its digit or point.
    // ICON 2, and every other key, pass through unchanged.
    cemcorpKeypadEvent(e, release) {
        if (this.bootStyle !== 'text' || !/^Numpad([0-9]|Decimal)$/.test(e.code)) return e;
        let effective;
        if (release) {
            effective = this.keypadDownAs.get(e.code) || e.code;
            this.keypadDownAs.delete(e.code);
        } else {
            effective = (this.curLock && CEMCORP_CURSOR_KEYS[e.code]) || e.code;
            this.keypadDownAs.set(e.code, effective);
        }
        // Also stops the browser's keypress, so VICE never gets the PC's character.
        e.preventDefault();
        return {
            key: this.mapKeyValueToKey(effective),
            code: this.mapKeyValueToCode(effective),
            physicalKey: e.code,
            shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey,
            repeat: e.repeat,
            preventDefault: () => e.preventDefault(),
            stopPropagation: () => e.stopPropagation()
        };
    }

    // Does this key, with or without Shift, arm an accent for the next letter?
    isDeadKey(keyValue, shift) {
        const accents = this.accentComposer && ICON_DEAD_KEYS[keyValue];
        return !!accents && !!(shift ? accents.shifted : accents.unshifted);
    }

    // The event.key for a data-key name; names not listed are already key names.
    mapKeyValueToKey(keyValue) {
        const keyMap = {
            // CEMCORP-specific keys
            'HomeClr': 'Home', 'EAcute': 'é', 'CCedilla': 'ç',
            'GuillemetsAngled': '«', 'NumpadComma': ',', 'IntlBackslash': '\\', 'GraveEszett': '`',
            'Space': ' ', 'NumpadEnter': 'Enter',
            'ShiftLeft': 'Shift', 'ShiftRight': 'Shift',
            'ControlLeft': 'Control', 'AltLeft': 'Alt',
            'NumpadDecimal': '.', 'NumpadAdd': '+', 'NumpadSubtract': '-',
            'NumpadMultiply': '*', 'NumpadDivide': '/'
        };
        if (keyMap[keyValue]) return keyMap[keyValue];
        const digit = /^Numpad([0-9])$/.exec(keyValue);
        return digit ? digit[1] : keyValue;
    }

    // The event.code for a data-key name; names not listed are already codes.
    mapKeyValueToCode(keyValue) {
        if (/^[a-z]$/.test(keyValue)) return `Key${keyValue.toUpperCase()}`;
        if (/^[0-9]$/.test(keyValue)) return `Digit${keyValue}`;
        const codeMap = {
            'HomeClr': 'Home',
            '`': 'Backquote', '-': 'Minus', '=': 'Equal', '[': 'BracketLeft', ']': 'BracketRight',
            '\\': 'Backslash', ';': 'Semicolon', "'": 'Quote', ',': 'Comma', '.': 'Period', '/': 'Slash'
        };
        return codeMap[keyValue] || keyValue;
    }
    
    // ---- Icon-QNX dead-key accent composition (see icon-accents.js) ----
    // Returns the event to dispatch: the ORIGINAL event, untouched, unless an accent is
    // pending and this key completes it -- then a copy carrying the composed character.
    composeAccent(e) {
        const c = this.accentComposer;
        if (!c || !c.pending || !e || typeof e.key !== 'string') return e;
        const k = e.key;
        // Modifier / lock keys neither complete nor cancel a pending accent.
        if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'NumLock', 'ScrollLock', 'Dead'].includes(k)) return e;
        if (e.ctrlKey || e.altKey || e.metaKey) { c.cancel(); return e; }
        if (k.length === 1) {
            const result = c.compose(k);
            return result.composed ? this.makeComposedEvent(e, result.text) : e; // no form: accent dropped
        }
        c.cancel(); // Backspace, Enter, Escape, arrows, F-keys...: cancel, then pass through
        return e;
    }

    makeComposedEvent(e, text) {
        return {
            key: text,
            code: e.code,
            ctrlKey: false, altKey: false, metaKey: false,
            shiftKey: !!e.shiftKey,
            composedFrom: e.key,
            physicalKey: e.physicalKey,
            preventDefault: () => { if (e.preventDefault) e.preventDefault(); },
            stopPropagation: () => { if (e.stopPropagation) e.stopPropagation(); }
        };
    }

    updateDeadKeyIndicator(tag) {
        const deadKeys = (typeof ICON_DEAD_KEYS !== 'undefined') ? ICON_DEAD_KEYS : {};
        document.querySelectorAll('[data-key]').forEach(el => {
            const key = el.getAttribute('data-key');
            if (!deadKeys[key]) return;
            el.classList.toggle('dead-pending', !!tag && key === tag);
        });
    }

    updateLockLEDs() {
        for (const [lock, leds] of Object.entries(this.lockLeds)) {
            // All lock lights are dark while the machine is off.
            const lit = !!this.isPoweredOn && this[`${lock}Lock`];
            leds.forEach(led => led.classList.toggle('active', lit));
        }
    }

    // Lock state at power-on: everything off, CUR LOCK included.
    resetLocks() {
        this.capsLock = false;
        this.scrollLock = false;
        this.numLock = false;
        this.curLock = false;
        this.updateLockLEDs();
    }

    setupActionKeys() {
        // On-screen Action keys (both keyboards, rendered and photo) reach
        // handleTrackballClick() through handleKeyPress(). F13/F14 on a real
        // keyboard stand in for them.
        // Programs get the key events themselves too (handleInput/handleRelease,
        // ActionL/ActionR as the data-key); this hook is for programs that only
        // want the buttons.
        const button = { F13: 'left', F14: 'right' };
        window.addEventListener('keydown', (e) => {
            if (button[e.key] && !e.repeat && !this.isTextField(e.target)) this.handleTrackballClick(button[e.key], true);
        });
        window.addEventListener('keyup', (e) => {
            if (button[e.key] && !this.isTextField(e.target)) this.handleTrackballClick(button[e.key], false);
        });
    }

    // An ACTION key ('left' or 'right') pressed or let go: passed to the
    // running program's optional handleTrackballButton(button, pressed).
    handleTrackballClick(button, pressed = true) {
        if (!this.isPoweredOn || !this.programManager) return;
        this.programManager.currentProgram?.handleTrackballButton?.(button, pressed);
    }
    
    setupTrackball() {
        const startDrag = (e) => {
            e.preventDefault();
            this.trackballState.ball = e.currentTarget;
            this.trackballState.isDragging = true;
            this.trackballState.startX = e.clientX;
            this.trackballState.startY = e.clientY;
            this.trackballState.velocityX = 0;
            this.trackballState.velocityY = 0;
        };
        // The drawn balls, and the areas over the balls in the keyboard photos.
        document.querySelectorAll('.trackball-ball, .photo-trackball').forEach(ball => {
            ball.addEventListener('mousedown', startDrag);
        });
        window.addEventListener('mousemove', (e) => {
            if (this.trackballState.isDragging) {
                const deltaX = e.clientX - this.trackballState.startX;
                const deltaY = e.clientY - this.trackballState.startY;
                const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
                this.trackballState.currentRotation += distance * 0.3;
                this.trackballState.ball.style.transform = `rotate(${this.trackballState.currentRotation}deg)`;
                this.trackballState.velocityX = deltaX * 0.3;
                this.trackballState.velocityY = deltaY * 0.3;
                this.cursorX = Math.max(0, Math.min(640, this.cursorX + deltaX * 0.4));
                this.cursorY = Math.max(0, Math.min(480, this.cursorY + deltaY * 0.4));
                this.trackballState.startX = e.clientX;
                this.trackballState.startY = e.clientY;
            }
        });
        window.addEventListener('mouseup', () => {
            if (this.trackballState.isDragging) {
                this.trackballState.isDragging = false;
                this.applyMomentum();
            }
        });
    }
    
    setupMouseTracking() {
        // Lets the real mouse drive the same cursorX/cursorY used by the
        // trackball, so programs (like Input Test) can be controlled by
        // either input method interchangeably.
        // pointermove, not mousemove: the ACTION press below calls
        // preventDefault() on pointerdown, which stops the browser sending
        // mouse events (mousemove included) until the button is let go, so
        // the pointer would not follow the mouse while ACTION is held.
        this.canvas.addEventListener('pointermove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const scaleX = this.canvas.width / rect.width;
            const scaleY = this.canvas.height / rect.height;
            const x = (e.clientX - rect.left) * scaleX;
            const y = (e.clientY - rect.top) * scaleY;
            this.cursorX = Math.max(0, Math.min(640, x));
            this.cursorY = Math.max(0, Math.min(480, y));
        });

        // In programs that ask for it (screenClicksAreAction, e.g. House), a
        // mouse button on the ICON screen is an ACTION key: the left button the
        // left ACTION, the right button the right one. Press and release go the
        // same way as a click on the on-screen ACTION key, which lights up.
        const screenActions = new Map();   // pointerId -> 'ActionL' / 'ActionR'
        const wantsClicks = () => this.isPoweredOn &&
            !!this.programManager?.currentProgram?.screenClicksAreAction;
        this.canvas.addEventListener('pointerdown', (e) => {
            if (!wantsClicks() || (e.button !== 0 && e.button !== 2) || screenActions.has(e.pointerId)) return;
            e.preventDefault();
            const rect = this.canvas.getBoundingClientRect();
            this.cursorX = Math.max(0, Math.min(640, (e.clientX - rect.left) * this.canvas.width / rect.width));
            this.cursorY = Math.max(0, Math.min(480, (e.clientY - rect.top) * this.canvas.height / rect.height));
            const key = e.button === 2 ? 'ActionR' : 'ActionL';
            screenActions.set(e.pointerId, key);
            // Keep the moves coming while the button is held, even off the screen.
            try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
            this.setKeyActive(key, true);
            this.screenActionPress = true;   // tells the program the press came from the screen
            try {
                this.handleKeyPress(key);
            } finally {
                this.screenActionPress = false;
            }
        });
        const releaseScreenAction = (e) => {
            const key = screenActions.get(e.pointerId);
            if (!key) return;
            screenActions.delete(e.pointerId);
            try {
                if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
            } catch (err) { /* already released */ }
            this.setKeyActive(key, false);
            this.handleKeyRelease(key);
        };
        window.addEventListener('pointerup', releaseScreenAction);
        window.addEventListener('pointercancel', releaseScreenAction);
        this.canvas.addEventListener('contextmenu', (e) => {
            if (wantsClicks()) e.preventDefault();
        });
    }

    applyMomentum() {
        const friction = 0.92;
        const animate = () => {
            const speed = Math.sqrt(this.trackballState.velocityX ** 2 + this.trackballState.velocityY ** 2);
            if (speed > 0.5) {
                this.trackballState.currentRotation += speed * 0.5;
                this.trackballState.ball.style.transform = `rotate(${this.trackballState.currentRotation}deg)`;
                this.trackballState.velocityX *= friction;
                this.trackballState.velocityY *= friction;
                requestAnimationFrame(animate);
            }
        };
        if (Math.abs(this.trackballState.velocityX) > 0.5 || Math.abs(this.trackballState.velocityY) > 0.5) {
            requestAnimationFrame(animate);
        }
    }
    
    handleLoginInput(e) {
        if (e.key === 'Enter' || e.key === 'Backspace' || (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey)) {
            e.preventDefault();
        }
        if (e.key === 'Enter') {
            if (this.loginState === 'username') {
                this.loginState = 'password';
                this.redrawLogin();
            } else if (this.loginState === 'password') {
                this.validateLogin();
            }
        } else if (e.key === 'Backspace') {
            if (this.loginState === 'username') {
                this.usernameInput = this.usernameInput.slice(0, -1);
                this.redrawLogin();
            } else if (this.loginState === 'password') {
                this.passwordInput = this.passwordInput.slice(0, -1);
                this.redrawLogin();
            }
        } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
            if (this.loginState === 'username') {
                this.usernameInput += e.key;
                this.redrawLogin();
            } else if (this.loginState === 'password') {
                this.passwordInput += e.key;
                this.redrawLogin();
            }
        }
    }
    
    redrawLogin() {
        if (this.bootStyle === 'iconix') {
            this.showIconixLogin();
        } else {
            this.showTextLogin();
        }
    }
    
    validateLogin() {
        // Hidden QNX command line (QNX.md): with ?qnx in the page address,
        // logging in opens the shell instead of the menu.
        if (QnxShell.enabled() && QnxShell.canLogin(this.usernameInput, this.passwordInput)) {
            this.loginState = 'loggedin';
            this.loginActive = false;
            this.openQnxShell(this.usernameInput);
            return;
        }
        if (this.usernameInput === 'root' && this.passwordInput === 'superuser') {
            this.loginState = 'loggedin';
            this.loginActive = false;
            this.programManager.showMenu();
            EmulatorProgram.preload();
        } else {
            this.usernameInput = '';
            this.passwordInput = '';
            this.loginState = 'username';
            this.redrawLogin();
        }
    }
    
    // Open the hidden QNX command line as a user ('root' or 'icon'), from the
    // browser console too: iconSimulator.openQnxShell().
    openQnxShell(user = 'root') {
        if (!this.isPoweredOn || typeof QnxShell === 'undefined') return false;
        const manager = this.programManager;
        if (manager.currentProgram) manager.stop({ showScreen: false });
        manager.resetMenu();
        this.loginActive = false;
        this.loginState = 'loggedin';
        this.stopCursorBlink();
        manager.currentProgram = new QnxShell(this, user);
        manager.currentProgram.start();
        return true;
    }

    // The shell's logoff: back to the login screen.
    qnxLogoff() {
        this.programManager.stop({ showScreen: false });
        this.loginActive = false;
        this.redrawLogin();
    }

    redrawCurrentScreen() {
        if (!this.isPoweredOn) return;
        if (this.loginActive) this.redrawLogin();
        else if (this.programManager.isMenuActive()) this.programManager.showMenu();
    }
}
// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    const simulator = new ICONSimulator();
    window.iconSimulator = simulator;
    simulator.programManager = new ProgramManager(simulator);
    window.programManager = simulator.programManager;
    console.log('Simulator ready. Access: window.iconSimulator, window.programManager');
});
document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.trackball-ball') || e.target.closest('.key')) { e.preventDefault(); }
});
document.addEventListener('selectstart', (e) => {
    if (e.target.closest('.keyboard-housing') || e.target.closest('.trackball-housing-semicircle')) { e.preventDefault(); }
});