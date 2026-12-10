// Menu state// ICON 2 Simulator - Accurate Recreation
// Based on real Unisys ICON 2 hardware photos

// CEMCORP keypad keys that carry a cursor legend, and what they send while
// CUR LOCK is lit (on-screen clicks and real keypad keys alike).
const CEMCORP_CURSOR_KEYS = {
    Numpad1: 'ArrowLeft', Numpad2: 'ArrowDown', Numpad3: 'ArrowRight',
    Numpad5: 'ArrowUp', Numpad0: 'Insert', NumpadDecimal: 'Delete'
};

class ICONSimulator {
    constructor() {
        this.canvas = document.getElementById('icon-screen');
        this.ctx = this.canvas.getContext('2d');
        
        // Disable image smoothing for crisp pixel-perfect rendering
        this.ctx.imageSmoothingEnabled = false;
        
        // Initialize bitmap font
        this.font = new BitmapFont(this.ctx);
		this.initializeFonts();
        
        this.trackball = document.getElementById('trackball');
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
        
        // Lock LEDs
        this.capsLed = document.getElementById('caps-led');
        this.scrollLed = document.getElementById('scroll-led');
        this.numLed = document.getElementById('num-led');
        // CEMCORP: LEDs on the CUR LOCK and CAP LOCK keycaps, drawn and photo
        this.cemcorpLeds = {
            cur: [document.getElementById('cemcorp-curlock-led'),
                  document.getElementById('cemcorp-photo-curlock-led')],
            caps: [document.getElementById('cemcorp-caplock-led'),
                   document.getElementById('cemcorp-photo-caplock-led')]
        };
        // The same three lights on the ICON 2 photo keyboard
        this.photoLeds = {
            caps: document.getElementById('photo-caps-led'),
            scroll: document.getElementById('photo-scroll-led'),
            num: document.getElementById('photo-num-led')
        };
        
        // Boot sequence
        this.bootStyle = 'iconix';
        this.hasBooted = false;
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
        
        // Trackball state
        this.trackballState = {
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
        console.log('═'.repeat(70));
        console.log('UNISYS ICON 2 SIMULATOR - ACCURATE HARDWARE RECREATION');
        console.log('Based on Real Hardware Photos');
        console.log('═'.repeat(70));
        console.log('');
        console.log('Key Features:');
        console.log('  • Extra-wide F1-F12 function keys');
        console.log('  • Action keys in top corners (for trackball clicks)');
        console.log('  • Grey diacritic cluster with French accents');
        console.log('  • Unique bottom row: Pause/Break, Alt, Space, Alt, Caps Lock, Rubout');
        console.log('  • Control key where Caps Lock normally is');
        console.log('  • BLACK trackball in semicircular housing (top right)');
        console.log('  • Lock indicators below grey cluster');
        console.log('  • Asymmetric monitor controls (large vent left, controls right)');
        console.log('');
        console.log('Controls:');
        console.log('  • Fullscreen button (top right) - Toggle fullscreen mode');
        console.log('  • Power switch (below fullscreen) - Turn system on/off');
        console.log('  • System selector buttons (top left) - Choose ICON 2 or Burroughs system');
        console.log('  • F11 - Toggle fullscreen');
        console.log('  • ESC - Exit fullscreen');
        console.log('');
        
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
			await this.font.loadIBMROMFromFile("./fonts/IBM_VGA_8x16.bin");
			console.log("IBM VGA font loaded.");
			if (this.ibmFontOption) {
				this.ibmFontOption.disabled = false;
			}
		} catch (err) {
			console.warn("Using built-in ICON font.");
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
            dragStartOffsetX = this.keyboardOffsetX;
            dragStartOffsetY = this.keyboardOffsetY;
        });
        
        window.addEventListener('mousemove', (e) => {
            if (!dragging) return;
            // Offsets are in the machine's own (unscaled) pixels, and the
            // machine is drawn at this.simScale, so divide the mouse movement
            // by it to keep the keyboard under the pointer.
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
        });
        
        // --- Reset ---
        resetButton.addEventListener('click', () => {
            wrapper.style.transition = 'transform 0.3s ease';
            this.keyboardOffsetX = 0;
            this.keyboardOffsetY = 0;
            this.keyboardScale = 1;
            scaleSlider.value = 100;
            scaleValue.textContent = '100%';
            applyTransform();
            // Drop the transition after it completes so live dragging
            // afterward stays immediate/lag-free
            setTimeout(() => { wrapper.style.transition = ''; }, 300);
        });
        
        applyTransform(); // sync the readout to 0/0 on load
    }
    
    setupPhotoKeyboard() {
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
        // These values were measured directly from icon-keyboard.png (1512x756px)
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
        // icon-cemcorp-keyboard.png (1938x970px) using the same pixel-level gap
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
        [63.261, 54.433, 3.818, 5.773, '\\'],  // \u00DF / \\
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
    setupFullscreen() {
        const container = document.querySelector('.simulator-container');
        const btn = document.getElementById('fullscreen-btn');
        
        btn.addEventListener('click', () => {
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
    }
    
    toggleFullscreen() {
        // The whole page goes fullscreen, not just .simulator-container, so the
        // control panel, fullscreen button and power switch stay available.
        const container = document.documentElement;

        if (!document.fullscreenElement && 
            !document.webkitFullscreenElement && 
            !document.mozFullScreenElement) {
            if (container.requestFullscreen) {
                container.requestFullscreen();
            } else if (container.webkitRequestFullscreen) {
                container.webkitRequestFullscreen();
            } else if (container.mozRequestFullScreen) {
                container.mozRequestFullScreen();
            } else if (container.msRequestFullscreen) {
                container.msRequestFullscreen();
            }
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen();
            } else if (document.webkitExitFullscreen) {
                document.webkitExitFullscreen();
            } else if (document.mozCancelFullScreen) {
                document.mozCancelFullScreen();
            } else if (document.msExitFullscreen) {
                document.msExitFullscreen();
            }
        }
    }
    
    onFullscreenChange() {
        const isFullscreen = !!(document.fullscreenElement || 
                                document.webkitFullscreenElement || 
                                document.mozFullScreenElement);
        console.log(isFullscreen ? 'Entered fullscreen mode' : 'Exited fullscreen mode');
        this.scheduleFitMachine();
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
            new ResizeObserver(() => this.scheduleFitMachine()).observe(container);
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
        const cTop = cRect.top + window.scrollY;
        const centerX = cRect.left + cRect.width / 2;

        // Machine parts, in unscaled units relative to the container's
        // top-centre (the transform origin).
        const parts = [];
        container.querySelectorAll('.monitor-unit, .keyboard-unit').forEach(el => {
            if (el.offsetParent === null) return;           // hidden variant
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) return;
            parts.push({
                half: Math.max(centerX - r.left, r.right - centerX) / s0,
                top: (r.top + window.scrollY - cTop) / s0,
                bottom: (r.bottom + window.scrollY - cTop) / s0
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
            
            if (this.isPoweredOn) {
                powerSwitch.classList.add('on');
                container.classList.add('powered-on');
                console.log('Power ON');
                this.resetLocks();
                setTimeout(() => this.startBoot(), 500);
            } else {
				powerSwitch.classList.remove('on');
				container.classList.remove('powered-on');
				console.log('Power OFF');
				if (this.accentComposer) this.accentComposer.cancel();
				if (
					this.programManager &&
					this.programManager.isRunning()
				) {
					this.programManager.stop({ showScreen: false });
				}
				this.clearCursor();
				if (this.cursorInterval) {
					clearInterval(this.cursorInterval);
					this.cursorInterval = null;
				}
				this.clearScreen();
				this.updateLockLEDs();   // lock lights go dark while off
				this.hasBooted = false;
				this.loginState = 'username';
				this.usernameInput = '';
				this.passwordInput = '';
				this.loginActive = false;
				if (this.programManager) {
					this.programManager.resetMenu();
				}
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
    
    async startBoot() {
        this.hasBooted = false;
        await this.showDiagnostics();
        await this.delay(2000);
        if (!this.isPoweredOn) return;
        this.clearScreen();
        await this.showBootCodeWithCursor();
        if (!this.isPoweredOn) return;
        this.clearScreen();
        if (this.bootStyle === 'iconix') {
            this.showIconixLogin();
        } else {
            this.showTextLogin();
        }
        this.hasBooted = true;
    }
    
    showDiagnostics() {
        this.clearScreen();
        const color = this.bootStyle === 'iconix' ? '#FFFFFF' : '#00FFFF';
        const boxLeft = 11 * 8;
        const boxTop = 6 * 16;
        const boxWidth = 56 * 8;
        const boxHeight = 14 * 16;
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(boxLeft, boxTop, boxWidth, boxHeight);
        const titleLineY = boxTop + 20;
        this.ctx.beginPath();
        this.ctx.moveTo(boxLeft, titleLineY);
        this.ctx.lineTo(boxLeft + boxWidth, titleLineY);
        this.ctx.stroke();
        const titleY = boxTop + 4;
        this.font.drawText8x16('>>>   Diagnostics Report Rev. 1.1   <<<', boxLeft + 40, titleY, color);
        const bodyY = titleLineY + 6;
        this.font.drawText8x16('Diagnostics report complete, loading boot file', boxLeft + 20, bodyY, color);
    }
    
    async showBootCodeWithCursor() {
        const color = this.bootStyle === 'iconix' ? '#FFFFFF' : '#00FFFF';
        const startX = 10;
        const startY = 10;
        let cursorX = startX;
        let cursorY = startY;
        this.ctx.fillStyle = color;
        this.ctx.fillRect(cursorX, cursorY, 8, 16);
        let activityVisible = true;
        let activityInterval = setInterval(() => {
            if (!this.isPoweredOn) { clearInterval(activityInterval); return; }
            const indicatorX = this.canvas.width - 20;
            const indicatorY = 10;
            this.ctx.fillStyle = activityVisible ? color : '#000000';
            this.ctx.fillRect(indicatorX, indicatorY, 6, 6);
            activityVisible = !activityVisible;
        }, 200);
        await this.delay(2000);
        if (!this.isPoweredOn) { clearInterval(activityInterval); return; }
        this.ctx.fillStyle = '#000000';
        this.ctx.fillRect(cursorX, cursorY, 8, 16);
        const bootCode = '0307';
        this.font.drawText8x16(bootCode, cursorX, cursorY, color);
        cursorX += bootCode.length * 8;
        await this.delay(200);
        if (!this.isPoweredOn) { clearInterval(activityInterval); return; }
        cursorX = startX;
        cursorY += 16;
        this.ctx.fillStyle = color;
        this.ctx.fillRect(cursorX, cursorY, 8, 16);
        await this.delay(2000);
        clearInterval(activityInterval);
    }
    
    showIconixLogin() {
        if (!this.loginActive) {
            this.loginState = 'username';
            this.usernameInput = '';
            this.passwordInput = '';
            this.loginActive = true;
        }
        this.clearScreen();
        this.drawIconixLogo();
        const now = new Date();
        const months = ['January', 'February', 'March', 'April', 'May', 'June',
                       'July', 'August', 'September', 'October', 'November', 'December'];
        const month = months[now.getMonth()];
        const day = now.getDate();
        const year = now.getFullYear();
        let hours = now.getHours();
        const minutes = now.getMinutes().toString().padStart(2, '0');
        const seconds = now.getSeconds().toString().padStart(2, '0');
        const ampm = hours >= 12 ? 'pm' : 'am';
        hours = hours % 12 || 12;
        const dateStr = `${month} ${day}, ${year}`;
        const timeStr = `${hours}:${minutes}:${seconds} ${ampm}`;
        const y = 310;
        this.font.drawText8x16('UNISYS ICON', 8, y, '#FFFFFF');
        this.font.drawText8x16('Cluster:  1', 104, y, '#FFFFFF');
        this.font.drawText8x16('Node: 254', 264, y, '#FFFFFF');
        this.font.drawText8x16('System Release: 5.00', 392, y, '#FFFFFF');
        this.font.drawText8x16(dateStr, 104, y + 20, '#FFFFFF');
        this.font.drawText8x16(timeStr, 264, y + 20, '#FFFFFF');
        const promptY = y + 50;
        this.font.drawText16x16('Login', 64, promptY, '#FFFFFF');
        const loginBoxX = 232;
        const loginBoxWidth = 280;
        const loginBoxY = promptY;
        const loginBoxHeight = 18;
        if (this.loginState === 'username') {
            this.ctx.fillStyle = '#FFFFFF';
            this.ctx.fillRect(loginBoxX, loginBoxY, loginBoxWidth, loginBoxHeight);
            if (this.usernameInput) {
                this.font.drawText16x16(this.usernameInput, loginBoxX + 6, loginBoxY + 1, '#000000');
            }
        } else {
            this.ctx.strokeStyle = '#FFFFFF';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(loginBoxX, loginBoxY, loginBoxWidth, loginBoxHeight);
            if (this.usernameInput) {
                this.font.drawText16x16(this.usernameInput, loginBoxX + 6, loginBoxY + 1, '#FFFFFF');
            }
        }
        this.font.drawText16x16('Password', 64, promptY + 30, '#FFFFFF');
        const passwordBoxX = 232;
        const passwordBoxWidth = 348;
        const passwordBoxY = promptY + 30;
        if (this.loginState === 'password') {
            this.ctx.fillStyle = '#FFFFFF';
            this.ctx.fillRect(passwordBoxX, passwordBoxY, passwordBoxWidth, loginBoxHeight);
            if (this.passwordInput) {
                const maskedPassword = '·'.repeat(this.passwordInput.length);
                this.font.drawText16x16(maskedPassword, passwordBoxX + 6, passwordBoxY + 1, '#000000');
            }
        } else {
            this.ctx.strokeStyle = '#FFFFFF';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(passwordBoxX, passwordBoxY, passwordBoxWidth, loginBoxHeight);
        }
        this.font.drawText8x16('For information, press the HELP key', 8, promptY + 70, '#FFFFFF');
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
        if (!this.loginActive) {
            this.loginState = 'username';
            this.usernameInput = '';
            this.passwordInput = '';
            this.loginActive = true;
        }
        this.clearScreen();
        if (!this.cemcorpLogo) {
            this.cemcorpLogo = new Image();
            this.cemcorpLogo.src = 'unisys-logo-cemcorp.png';
        }
        if (this.cemcorpLogo.complete) {
            const logoWidth = 500;
            const logoHeight = (this.cemcorpLogo.height / this.cemcorpLogo.width) * logoWidth;
            const logoX = 62;
            const logoY = 0;
            this.ctx.drawImage(this.cemcorpLogo, logoX, logoY, logoWidth, logoHeight);
            this.drawTextLoginContent(logoY + logoHeight + 5);
        } else {
            this.cemcorpLogo.onload = () => {
                const logoWidth = 500;
                const logoHeight = (this.cemcorpLogo.height / this.cemcorpLogo.width) * logoWidth;
                const logoX = 62;
                const logoY = 0;
                this.ctx.drawImage(this.cemcorpLogo, logoX, logoY, logoWidth, logoHeight);
                this.drawTextLoginContent(logoY + logoHeight + 5);
            };
        }
    }
    
    drawTextLoginContent(startY) {
        const now = new Date();
        const months = ['January', 'February', 'March', 'April', 'May', 'June',
                       'July', 'August', 'September', 'October', 'November', 'December'];
        const month = months[now.getMonth()];
        const day = now.getDate();
        const year = now.getFullYear();
        let hours = now.getHours();
        const minutes = now.getMinutes().toString().padStart(2, '0');
        const seconds = now.getSeconds().toString().padStart(2, '0');
        const ampm = hours >= 12 ? 'pm' : 'am';
        hours = hours % 12 || 12;
        const dateStr = `${month} ${day} ${year} ${hours}:${minutes}:${seconds} ${ampm}`;
        const lineHeight = 19;
        let y = startY;
        const indent = 50;
        const extraIndent = 162;
        this.font.drawText8x16('ICON Series SSW Release 4.04.01 - August 1991', extraIndent, y, '#00FFFF');
        y += lineHeight;
        this.font.drawText8x16('Based on QNX 2.05b from Quantum Software Systems', extraIndent, y, '#00FFFF');
        y += lineHeight;
        this.font.drawText8x16('Copyright (c) 1983, 1985        DISKETTE BOOTFILE', extraIndent, y, '#00FFFF');
        y += lineHeight * 2;
        this.font.drawText8x16('UNISYS ICON SSW Release 4.04 Node 16', indent, y, '#00FFFF');
        y += lineHeight;
        this.font.drawText8x16(dateStr, indent, y, '#00FFFF');
        y += lineHeight;
        this.font.drawText8x16('Login: ' + this.usernameInput, indent, y, '#00FFFF');
        if (this.loginState === 'username') {
            this.ctx.fillStyle = '#00FFFF';
            this.ctx.fillRect(indent + 56 + (this.usernameInput.length * 8), y, 8, 16);
        } else if (this.loginState === 'password') {
            y += lineHeight;
            this.font.drawText8x16('Password:', indent, y, '#00FFFF');
            this.ctx.fillStyle = '#00FFFF';
            this.ctx.fillRect(indent + 80, y, 8, 16);
        }
    }
    
    startCursorBlink(x, y, color = '#FFFFFF') {
        if (this.cursorInterval) {
            clearInterval(this.cursorInterval);
            this.cursorInterval = null;
        }
        this.cursorX = x;
        this.cursorY = y;
        this.cursorWidth = 8;
        this.cursorHeight = 16;
        let visible = true;
        this.cursorInterval = setInterval(() => {
            this.ctx.fillStyle = visible ? color : '#000000';
            this.ctx.fillRect(x, y, 8, 16);
            visible = !visible;
        }, 500);
    }
    
    clearCursor() {
        if (this.cursorX !== undefined && this.cursorY !== undefined) {
            this.ctx.fillStyle = '#000000';
            this.ctx.fillRect(this.cursorX, this.cursorY, this.cursorWidth || 8, this.cursorHeight || 16);
        }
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
            this.releaseControlFocus(e);
            this.handleKeyDown(e);
            e = this.cemcorpKeypadEvent(e, false);
            e = this.composeAccent(e);
            if (this.programManager && this.programManager.isRunning()) {
                this.programManager.handleInput(e);
                return;
            }
            if (
				this.loginActive &&
				this.loginState !== 'loggedin'
			) {
				this.handleLoginInput(e);
			}
			if (
				this.programManager &&
				this.programManager.isMenuActive()
			) {
				this.programManager.handleMenuInput(e);
			}
        });
        
        window.addEventListener('keyup', (e) => {
            this.handleKeyUp(e);
            e = this.cemcorpKeypadEvent(e, true);
            if (this.programManager && this.programManager.isRunning()) {
                this.programManager.handleRelease(e);
            }
            // A latched on-screen modifier is used up by the next key, real or simulated.
            if (!['Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) {
                this.releaseLatchedModifiers();
            }
        });
        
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
			Home: 'HomeClr', IntlBackslash: 'IntlBackslash',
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
    
    handleKeyDown(e) {
		if (e.key === 'CapsLock') {
			this.capsLock = !this.capsLock;
			this.updateLockLEDs();
		}
		if (e.key === 'ScrollLock') {
			// On the CEMCORP keyboard a real Scroll Lock key is CUR LOCK.
			if (this.bootStyle === 'text') this.curLock = !this.curLock;
			else this.scrollLock = !this.scrollLock;
			this.updateLockLEDs();
		}
		// The CEMCORP keyboard has no Num Lock (its keypad uses CUR LOCK, which
		// a real Scroll Lock key toggles), so a real Num Lock does nothing there.
		if (e.key === 'NumLock' && this.bootStyle !== 'text') {
			this.numLock = !this.numLock;
			this.updateLockLEDs();
		}
		this.highlightKey(e.code, true);
		if (e.key.startsWith('F') && e.key.length <= 3) {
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
        if (keyValue === 'CapsLock') { this.capsLock = !this.capsLock; this.updateLockLEDs(); }
        if (keyValue === 'ScrollLock') { this.scrollLock = !this.scrollLock; this.updateLockLEDs(); }
        if (keyValue === 'NumLock') {
            // On the CEMCORP keyboard this key is CUR LOCK.
            if (this.bootStyle === 'text') this.curLock = !this.curLock;
            else this.numLock = !this.numLock;
            this.updateLockLEDs();
        }
        // Action keys double as the trackball buttons.
        if (keyValue === 'ActionL' || keyValue === 'ActionR') {
            this.handleTrackballClick(keyValue === 'ActionL' ? 'left' : 'right');
        }
        if (this.accentComposer) {
            if (ICON_DEAD_KEYS[keyValue]) {
                // Dead key: arm the pending accent. The event still flows on as key 'Dead' so
                // programs (e.g. Input Test) can show it; login and menu ignore it.
                this.accentComposer.pressDeadKey(keyValue, !!syntheticEvent.shiftKey);
            } else {
                syntheticEvent = this.composeAccent(syntheticEvent);
            }
        }
        if (
			this.programManager &&
			this.programManager.isRunning()
		) {
			this.programManager.handleInput(
				syntheticEvent
			);
		} else if (
			this.loginActive &&
			this.loginState !== 'loggedin'
		) {
			this.handleLoginInput(
				syntheticEvent
			);
		} else if (
			this.programManager &&
			this.programManager.isMenuActive()
		) {
			this.programManager.handleMenuInput(
				syntheticEvent
			);
		}
    }
    
    handleKeyRelease(keyValue) {
		if (!keyValue) return;
		if (this.latchedModifiers.has(keyValue)) {
			// A latched modifier stays down (and lit) until the next key.
			this.setKeyActive(keyValue, true);
			return;
		}
		this.dispatchKeyRelease(keyValue);
		if (!this.isModifierKey(keyValue)) {
			this.releaseLatchedModifiers();
		}
	}

	dispatchKeyRelease(keyValue) {
		const syntheticEvent = this.makeSyntheticKeyEvent(keyValue);
		if (
			this.programManager &&
			this.programManager.isRunning()
		) {
			this.programManager.handleRelease(syntheticEvent);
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
            '[': '{', ']': '}', ';': ':', "'": '"', ',': '<', '.': '>', '/': '?'
        };
        const icon2 = { '\\': '|' };
        const cemcorp = { '\\': '\u00DF', IntlBackslash: '\u00A6', GuillemetsAngled: '\u00BB' };
        const specific = this.bootStyle === 'text' ? cemcorp : icon2;
        if (dataKey in specific) return specific[dataKey];
        if (dataKey in common) return common[dataKey];
        return key;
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
        if (effective === keyValue && key !== 'Dead') {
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
        const t = e.target;
        if (t && t.matches && t.matches('textarea, [contenteditable], input:not([type="range"]):not([type="checkbox"])')) {
            return e;  // typing into a control panel field
        }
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

    mapKeyValueToKey(keyValue) {
        const keyMap = {
            // CEMCORP-specific keys
            'HomeClr': 'Home', 'EAcute': 'é', 'CCedilla': 'ç',
            'GuillemetsAngled': '«', 'NumpadComma': ',', 'IntlBackslash': '\\',
            'Space': ' ', 'Enter': 'Enter', 'NumpadEnter': 'Enter',
            'Backspace': 'Backspace', 'Tab': 'Tab', 'Escape': 'Escape',
            'ArrowUp': 'ArrowUp', 'ArrowDown': 'ArrowDown',
            'ArrowLeft': 'ArrowLeft', 'ArrowRight': 'ArrowRight',
            'ShiftLeft': 'Shift', 'ShiftRight': 'Shift',
            'ControlLeft': 'Control', 'AltLeft': 'Alt',
            'Delete': 'Delete', 'Insert': 'Insert',
            'Home': 'Home', 'End': 'End', 'PageUp': 'PageUp', 'PageDown': 'PageDown',
            'Numpad0': '0', 'Numpad1': '1', 'Numpad2': '2', 'Numpad3': '3',
            'Numpad4': '4', 'Numpad5': '5', 'Numpad6': '6', 'Numpad7': '7',
            'Numpad8': '8', 'Numpad9': '9', 'NumpadDecimal': '.',
            'NumpadAdd': '+', 'NumpadSubtract': '-', 'NumpadMultiply': '*', 'NumpadDivide': '/'
        };
        if (this.accentComposer && ICON_DEAD_KEYS[keyValue]) return 'Dead';
        if (keyMap[keyValue]) return keyMap[keyValue];
        if (keyValue.length === 1) return keyValue.toLowerCase();
        if (keyValue.match(/^F\d+$/)) return keyValue;
        return keyValue;
    }
	
	mapKeyValueToCode(keyValue) {
		const codeMap = {
			'HomeClr': 'Home',
			'IntlBackslash': 'IntlBackslash',
			'Space': 'Space',
			'Enter': 'Enter',
			'NumpadEnter': 'NumpadEnter',
			'Backspace': 'Backspace',
			'Tab': 'Tab',
			'Escape': 'Escape',
			'ArrowUp': 'ArrowUp',
			'ArrowDown': 'ArrowDown',
			'ArrowLeft': 'ArrowLeft',
			'ArrowRight': 'ArrowRight',
			'ShiftLeft': 'ShiftLeft',
			'ShiftRight': 'ShiftRight',
			'ControlLeft': 'ControlLeft',
			'ControlRight': 'ControlRight',
			'AltLeft': 'AltLeft',
			'AltRight': 'AltRight',
			'Delete': 'Delete',
			'Insert': 'Insert',
			'Home': 'Home',
			'End': 'End',
			'PageUp': 'PageUp',
			'PageDown': 'PageDown',
			'CapsLock': 'CapsLock',
			'ScrollLock': 'ScrollLock',
			'NumLock': 'NumLock',
			'PrintScreen': 'PrintScreen',
			'Pause': 'Pause',
			'Numpad0': 'Numpad0',
			'Numpad1': 'Numpad1',
			'Numpad2': 'Numpad2',
			'Numpad3': 'Numpad3',
			'Numpad4': 'Numpad4',
			'Numpad5': 'Numpad5',
			'Numpad6': 'Numpad6',
			'Numpad7': 'Numpad7',
			'Numpad8': 'Numpad8',
			'Numpad9': 'Numpad9',
			'NumpadDecimal': 'NumpadDecimal',
			'NumpadDivide': 'NumpadDivide',
			'NumpadMultiply': 'NumpadMultiply',
			'NumpadSubtract': 'NumpadSubtract',
			'NumpadAdd': 'NumpadAdd',
		};
		if (codeMap[keyValue]) {
			return codeMap[keyValue];
		}
		if (/^[a-z]$/i.test(keyValue)) {
			return `Key${keyValue.toUpperCase()}`;
		}
		if (/^[0-9]$/.test(keyValue)) {
			return `Digit${keyValue}`;
		}
		const punctuation = {
			'`': 'Backquote',
			'-': 'Minus',
			'=': 'Equal',
			'[': 'BracketLeft',
			']': 'BracketRight',
			'\\': 'Backslash',
			';': 'Semicolon',
			"'": 'Quote',
			',': 'Comma',
			'.': 'Period',
			'/': 'Slash'
		};
		if (punctuation[keyValue]) {
			return punctuation[keyValue];
		}
		if (/^F([1-9]|1[0-2])$/.test(keyValue)) {
			return keyValue;
		}
		return keyValue;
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
        // All lock lights are dark while the machine is off.
        const on = !!this.isPoweredOn;
        const caps = on && this.capsLock, scroll = on && this.scrollLock,
              num = on && this.numLock, cur = on && this.curLock;
        this.capsLed.classList.toggle('active', caps);
        this.scrollLed.classList.toggle('active', scroll);
        this.numLed.classList.toggle('active', num);
        this.cemcorpLeds.cur.forEach(led => led && led.classList.toggle('active', cur));
        this.cemcorpLeds.caps.forEach(led => led && led.classList.toggle('active', caps));
        const photo = this.photoLeds || {};
        if (photo.caps) photo.caps.classList.toggle('active', caps);
        if (photo.scroll) photo.scroll.classList.toggle('active', scroll);
        if (photo.num) photo.num.classList.toggle('active', num);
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
        window.addEventListener('keydown', (e) => {
            if (e.key === 'F13') { console.log('Action Left (via keyboard)'); this.handleTrackballClick('left'); }
            if (e.key === 'F14') { console.log('Action Right (via keyboard)'); this.handleTrackballClick('right'); }
        });
    }
    
    handleTrackballClick(button) {
        console.log(`Trackball ${button} click`);
    }
    
    setupTrackball() {
        this.trackball.addEventListener('mousedown', (e) => {
            e.preventDefault();
            this.trackballState.isDragging = true;
            this.trackballState.startX = e.clientX;
            this.trackballState.startY = e.clientY;
            this.trackballState.velocityX = 0;
            this.trackballState.velocityY = 0;
        });
        window.addEventListener('mousemove', (e) => {
            if (this.trackballState.isDragging) {
                const deltaX = e.clientX - this.trackballState.startX;
                const deltaY = e.clientY - this.trackballState.startY;
                const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
                this.trackballState.currentRotation += distance * 0.3;
                this.trackball.style.transform = `rotate(${this.trackballState.currentRotation}deg)`;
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
        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const scaleX = this.canvas.width / rect.width;
            const scaleY = this.canvas.height / rect.height;
            const x = (e.clientX - rect.left) * scaleX;
            const y = (e.clientY - rect.top) * scaleY;
            this.cursorX = Math.max(0, Math.min(640, x));
            this.cursorY = Math.max(0, Math.min(480, y));
        });
    }
    
    applyMomentum() {
        const friction = 0.92;
        const animate = () => {
            const speed = Math.sqrt(this.trackballState.velocityX ** 2 + this.trackballState.velocityY ** 2);
            if (speed > 0.5) {
                this.trackballState.currentRotation += speed * 0.5;
                this.trackball.style.transform = `rotate(${this.trackballState.currentRotation}deg)`;
                this.trackballState.velocityX *= friction;
                this.trackballState.velocityY *= friction;
                requestAnimationFrame(animate);
            }
        };
        if (Math.abs(this.trackballState.velocityX) > 0.5 || Math.abs(this.trackballState.velocityY) > 0.5) {
            requestAnimationFrame(animate);
        }
    }
    
    powerOn() {
        console.log('Power on - boot sequence (Phase 2)');
        this.canvas.style.opacity = '0';
        setTimeout(() => {
            this.canvas.style.transition = 'opacity 1.2s ease-in-out';
            this.canvas.style.opacity = '1';
        }, 100);
    }
    
    drawText(text, x, y, color = '#FFFFFF', size = 16) {
        this.ctx.font = `${size}px "Courier New", monospace`;
        this.ctx.fillStyle = color;
        this.ctx.fillText(text, x, y);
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
        if (this.usernameInput === 'root' && this.passwordInput === 'superuser') {
            this.loginState = 'loggedin';
            this.loginActive = false;
            this.showLoggedInScreen();
        } else {
            this.usernameInput = '';
            this.passwordInput = '';
            this.loginState = 'username';
            this.redrawLogin();
        }
    }
    
	redrawCurrentScreen() {
		if (!this.isPoweredOn) {
			return;
		}
		if (this.loginActive && this.loginState !== 'loggedin') {
			this.redrawLogin();
			return;
		}
		if (this.programManager && this.programManager.isMenuActive()) {
			this.showLoggedInScreen();
		}
	}
    
    showLoggedInScreen() {
    if (this.programManager) {
        this.programManager.showMenu();
    } else {
        this.clearScreen();
    }
}
}
// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    const simulator = new ICONSimulator();
    window.iconSimulator = simulator;
    simulator.programManager = new ProgramManager(simulator);
    window.programManager = simulator.programManager;
    console.log('Simulator ready! Try:');
    console.log('  • Press keys (watch lock indicators)');
    console.log('  • Click Action keys (top corners)');
    console.log('  • Drag the BLACK trackball');
    console.log('  • Toggle Caps/Scroll/Num Lock');
    console.log('');
    console.log('Access: window.iconSimulator');
    console.log('Programs: window.programManager');
    console.log('Next Phase: Boot sequence and QNX shell');
});
document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.trackball-ball') || e.target.closest('.key')) { e.preventDefault(); }
});
document.addEventListener('selectstart', (e) => {
    if (e.target.closest('.keyboard-housing') || e.target.closest('.trackball-housing-semicircle')) { e.preventDefault(); }
});