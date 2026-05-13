/* ================================================================
   SCREW & SORT MASTER — Game Engine v4.0  (Vision 2030 Edition)
   Three.js r134 · Cannon.js 0.6.2 · UnrealBloom
   NEW v4: Game Modes · Macro City Build · Ambient Audio ·
           Dynamic Brightness · Gyroscope · Liquid UI
   ================================================================ */

'use strict';

/* ----------------------------------------------------------------
   1. BASE CONFIGURATION
---------------------------------------------------------------- */
const CFG = {
    API_BASE:          'http://localhost:8000/api',
    GAME_DURATION:     60,
    MAX_ENERGY:        10,
    INIT_GRAVITY:      -9,
    INIT_ROT_SPEED:    0.003,
    INIT_SPAWN_MS:     2400,
    NEAR_MISS_CHANCE:  0.18,
    SCORE_PER_SORT:    10,
    PLATE_RADIUS:      3.2,

    COLORS: {
        red:    { hex: 0xff0044, css: '#ff0044', label: '🔴 RED' },
        blue:   { hex: 0x00aaff, css: '#00aaff', label: '🔵 BLUE' },
        green:  { hex: 0x00ff88, css: '#00ff88', label: '🟢 GREEN' },
        yellow: { hex: 0xffdd00, css: '#ffdd00', label: '🟡 YELLOW' },
    },
};

const COLOR_KEYS = Object.keys(CFG.COLORS);

/* ----------------------------------------------------------------
   1b. GAME MODES  (Vision 2030 — Zen / Normal / Adrénaline)
---------------------------------------------------------------- */
const MODES = {
    zen: {
        key:             'zen',
        gravity:         -4.5,
        rotSpeed:        0.0014,
        spawnMs:         3600,
        bloomStrength:   0.85,
        nearMissChance:  0.05,
        bgColor:         0x020812,
        fogDensity:      0.028,
        toneMappingExp:  1.05,
        ambientFreq:     [174, 285, 396],    // Solfeggio calming tones
        label:           '🌿 ZEN',
    },
    normal: {
        key:             'normal',
        gravity:         -9,
        rotSpeed:        0.003,
        spawnMs:         2400,
        bloomStrength:   1.65,
        nearMissChance:  0.18,
        bgColor:         0x050510,
        fogDensity:      0.042,
        toneMappingExp:  1.40,
        ambientFreq:     [220, 440, 660],
        label:           '⚡ NORMAL',
    },
    adrenaline: {
        key:             'adrenaline',
        gravity:         -14,
        rotSpeed:        0.0072,
        spawnMs:         1150,
        bloomStrength:   2.30,
        nearMissChance:  0.36,
        bgColor:         0x0a0010,
        fogDensity:      0.055,
        toneMappingExp:  1.70,
        ambientFreq:     [120, 240, 480],    // Aggressive low-register
        label:           '🔥 ADRÉNALINE',
    },
};

let currentMode = 'normal';

/** Called from HTML — highlights selected button and stores mode */
function selectMode(mode) {
    currentMode = mode;
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });
}

/* ----------------------------------------------------------------
   2. MUTABLE GAME STATE
---------------------------------------------------------------- */
function freshState() {
    return {
        score:       0,
        combo:       1,
        bestCombo:   1,
        level:       1,
        energy:      CFG.MAX_ENERGY,
        timeLeft:    CFG.GAME_DURATION,
        isPlaying:   false,
        totalSorted: 0,
        totalMissed: 0,
        nearMisses:  0,
        rotSpeed:    MODES[currentMode].rotSpeed,
        spawnMs:     MODES[currentMode].spawnMs,
        gravMul:     1.0,
        lastAITime:  0,
    };
}
let GS = freshState();

/* ----------------------------------------------------------------
   3. THREE.JS RENDERER & SCENE
---------------------------------------------------------------- */
const canvas3d = document.getElementById('game-canvas');

const renderer = new THREE.WebGLRenderer({
    canvas: canvas3d,
    antialias: true,
    powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled     = true;
renderer.shadowMap.type        = THREE.PCFSoftShadowMap;
renderer.toneMapping           = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure   = 1.4;
renderer.outputEncoding        = THREE.sRGBEncoding;

const scene  = new THREE.Scene();
scene.background = new THREE.Color(0x050510);
scene.fog        = new THREE.FogExp2(0x050510, 0.042);

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 800);
camera.position.set(0, 9, 13);
camera.lookAt(0, 0, 0);

/* ----------------------------------------------------------------
   3b. BLOOM POST-PROCESSING
---------------------------------------------------------------- */
const composer = new THREE.EffectComposer(renderer);
composer.addPass(new THREE.RenderPass(scene, camera));

const bloomPass = new THREE.UnrealBloomPass(
    new THREE.Vector2(innerWidth, innerHeight),
    1.65, 0.5, 0.06
);
composer.addPass(bloomPass);

/* ----------------------------------------------------------------
   4. LIGHTING
---------------------------------------------------------------- */
scene.add(new THREE.AmbientLight(0x111133, 0.85));

const sunLight = new THREE.DirectionalLight(0xffffff, 0.9);
sunLight.position.set(6, 16, 8);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
scene.add(sunLight);

const nLights = [
    new THREE.PointLight(0xff0088, 3.5, 14),
    new THREE.PointLight(0x00ffff, 3.5, 14),
    new THREE.PointLight(0x00ff44, 2.5, 10),
];
nLights[0].position.set(-5,  3, -1);
nLights[1].position.set( 5,  3, -1);
nLights[2].position.set( 0,  7, -4);
nLights.forEach(l => scene.add(l));

const underLight = new THREE.PointLight(0x00ffff, 5.0, 8);
underLight.position.set(CFG.PLATE_RADIUS, -0.4, 0);
scene.add(underLight);

/* ----------------------------------------------------------------
   5. CANNON.JS PHYSICS WORLD
---------------------------------------------------------------- */
const world = new CANNON.World();
world.gravity.set(0, CFG.INIT_GRAVITY, 0);
world.broadphase        = new CANNON.NaiveBroadphase();
world.solver.iterations = 16;

const MAT_SCREW = new CANNON.Material('screw');
const MAT_PLATE = new CANNON.Material('plate');

world.addContactMaterial(new CANNON.ContactMaterial(MAT_SCREW, MAT_PLATE, {
    friction: 0.22, restitution: 0.80,
}));
world.addContactMaterial(new CANNON.ContactMaterial(MAT_SCREW, MAT_SCREW, {
    friction: 0.10, restitution: 0.68,
}));

/* ----------------------------------------------------------------
   6. ROTATING NEON PLATE
---------------------------------------------------------------- */
const plateGeo  = new THREE.CylinderGeometry(CFG.PLATE_RADIUS, CFG.PLATE_RADIUS * 1.02, 0.34, 64);
const plateMesh = new THREE.Mesh(plateGeo, new THREE.MeshPhongMaterial({
    color: 0x060622, emissive: 0x020212, shininess: 200, specular: 0x5566ff,
}));
plateMesh.receiveShadow = true;
scene.add(plateMesh);

const innerDiscMesh = new THREE.Mesh(
    new THREE.CircleGeometry(CFG.PLATE_RADIUS * 0.90, 64),
    new THREE.MeshBasicMaterial({ color: 0x0022ff, transparent: true, opacity: 0.20 })
);
innerDiscMesh.rotation.x = -Math.PI / 2;
innerDiscMesh.position.y = 0.175;
scene.add(innerDiscMesh);

const centerGem = new THREE.Mesh(
    new THREE.SphereGeometry(0.30, 32, 32),
    new THREE.MeshPhongMaterial({
        color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 2.0,
        shininess: 400, specular: 0xffffff,
    })
);
centerGem.position.y = 0.34;
scene.add(centerGem);

const centerGlow = new THREE.PointLight(0x00ffff, 3.5, 6);
centerGlow.position.set(0, 0.55, 0);
scene.add(centerGlow);

const RING_CFGS = [
    { r: CFG.PLATE_RADIUS,        tube: 0.08,  color: 0x00ffff, emissive: 0x008888, rotMul:  1.0  },
    { r: CFG.PLATE_RADIUS * 0.60, tube: 0.055, color: 0xff00ff, emissive: 0x880055, rotMul: -1.7  },
    { r: CFG.PLATE_RADIUS * 0.27, tube: 0.042, color: 0xffdd00, emissive: 0x886600, rotMul:  2.6  },
];

const ringGroups = RING_CFGS.map(cfg => {
    const mat  = new THREE.MeshPhongMaterial({
        color: cfg.color, emissive: cfg.emissive, emissiveIntensity: 1.4, shininess: 220,
    });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, cfg.tube, 20, 100), mat);
    mesh.rotation.x = Math.PI / 2;
    const group = new THREE.Group();
    group.add(mesh);
    group.position.y = 0.18;
    scene.add(group);
    return { group, mat, rotMul: cfg.rotMul };
});

const plateBody = new CANNON.Body({ mass: 0, material: MAT_PLATE });
plateBody.addShape(new CANNON.Cylinder(CFG.PLATE_RADIUS, CFG.PLATE_RADIUS, 0.34, 24));
world.addBody(plateBody);

const grid = new THREE.GridHelper(40, 40, 0x001144, 0x001144);
grid.position.y = -4;
scene.add(grid);

/* ----------------------------------------------------------------
   6b. MAGNETIC GRABBER  (3-D electromagnet cursor)
---------------------------------------------------------------- */
const mBodyMat = new THREE.MeshStandardMaterial({
    color:             0x1a2a3a,
    metalness:         0.88,
    roughness:         0.22,
    emissive:          new THREE.Color(0x001833),
    emissiveIntensity: 0.45,
});
const mBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.20, 0.15, 0.68, 14),
    mBodyMat
);

const coilMat = new THREE.MeshStandardMaterial({
    color: 0xdd7700, metalness: 0.92, roughness: 0.12,
});
const coilGeo = new THREE.TorusGeometry(0.215, 0.044, 7, 14);

const mPoleMat = new THREE.MeshStandardMaterial({
    color:             0x8899aa,
    metalness:         1.0,
    roughness:         0.07,
    emissive:          new THREE.Color(0x0033aa),
    emissiveIntensity: 0.9,
});

const mGlowMat = new THREE.MeshBasicMaterial({
    color: 0x22ccff, transparent: true, opacity: 0.0,
});

const magnetGroup = new THREE.Group();
magnetGroup.add(mBody);

for (let i = 0; i < 7; i++) {
    const ring = new THREE.Mesh(coilGeo, coilMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.25 + i * 0.09;
    magnetGroup.add(ring);
}

const poleGeo  = new THREE.CylinderGeometry(0.07, 0.09, 0.40, 8);
const mPole1   = new THREE.Mesh(poleGeo, mPoleMat);
const mPole2   = new THREE.Mesh(poleGeo, mPoleMat);
mPole1.position.set(-0.13, -0.54, 0);
mPole2.position.set( 0.13, -0.54, 0);
magnetGroup.add(mPole1, mPole2);

const mArcMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.13, 0.055, 8, 18, Math.PI),
    mPoleMat
);
mArcMesh.position.set(0, -0.72, 0);
mArcMesh.rotation.z = Math.PI;
magnetGroup.add(mArcMesh);

const mGlowSphere = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 12), mGlowMat);
mGlowSphere.position.y = -0.82;
magnetGroup.add(mGlowSphere);

const mLight = new THREE.PointLight(0x22ccff, 0.0, 4.0);
mLight.position.y = -0.82;
magnetGroup.add(mLight);

magnetGroup.visible = false;
magnetGroup.position.set(0, 30, 0);
scene.add(magnetGroup);

const magnetWorldPos   = new THREE.Vector3();
let   _magnetHoverActive = false;

/* ----------------------------------------------------------------
   6c. BACKGROUND CITY  (Macro-Build — Vision 2030 "infinite loop")
       16 buildings placed in an arc behind the plate.
       Every CITY_MILESTONE correct sorts activates the next one.
---------------------------------------------------------------- */
const CITY_BUILDING_COUNT = 16;
const CITY_MILESTONE      = 4;    // sorts per building activation

const cityGroup  = new THREE.Group();
const cityData   = [];            // { mat, glowMat, light, lit }

for (let i = 0; i < CITY_BUILDING_COUNT; i++) {
    /* Spread buildings in a 180° arc at the back of the scene */
    const angle  = (i / CITY_BUILDING_COUNT) * Math.PI + Math.PI * 0.05;
    const radius = 9 + (i % 3) * 2.5;
    const height = 2.0 + (i % 5) * 1.6;
    const width  = 0.65 + (i % 3) * 0.35;
    const depth  = width * 0.75;

    const bMat = new THREE.MeshStandardMaterial({
        color:             0x080818,
        emissive:          new THREE.Color(0x000020),
        emissiveIntensity: 0.15,
        metalness:         0.75,
        roughness:         0.45,
        transparent:       true,
        opacity:           0.88,
    });
    const bMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        bMat
    );
    const bx = Math.cos(angle) * radius;
    const bz = Math.sin(angle) * radius - 6;
    bMesh.position.set(bx, height / 2 - 4.5, bz);

    /* Window glow plane on the "inward" face */
    const glowMat = new THREE.MeshBasicMaterial({
        color: 0x0000ff, transparent: true, opacity: 0.0,
    });
    const wMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width * 0.72, height * 0.65),
        glowMat
    );
    wMesh.position.set(bx * 0.90, height / 2 - 4.5, bz * 0.90);
    wMesh.lookAt(0, height / 2 - 4.5, 0);

    /* Per-building point light (off until activated) */
    const bLight = new THREE.PointLight(0x4466ff, 0.0, 5.0);
    bLight.position.set(bx, height - 3.5, bz);

    cityGroup.add(bMesh, wMesh);
    scene.add(bLight);

    cityData.push({ mat: bMat, glowMat, light: bLight, lit: false });
}

scene.add(cityGroup);
let cityLit = 0;   // how many buildings are currently lit

/* Activate the next unlit building with the color of the last sorted screw */
function lightNextBuilding(cssColor) {
    if (cityLit >= CITY_BUILDING_COUNT) return;
    const d = cityData[cityLit];
    if (d.lit) { cityLit++; return; }
    d.lit = true;

    /* Convert CSS color to THREE.Color */
    const c = new THREE.Color(cssColor);
    d.mat.emissive.copy(c).multiplyScalar(0.5);
    d.mat.emissiveIntensity = 1.0;
    d.glowMat.color.copy(c);
    d.glowMat.opacity = 0.25;
    d.light.color.copy(c);
    d.light.intensity = 1.8;

    cityLit++;
}

function resetCity() {
    cityLit = 0;
    cityData.forEach(d => {
        d.lit = false;
        d.mat.emissive.set(0x000020);
        d.mat.emissiveIntensity = 0.15;
        d.glowMat.opacity = 0.0;
        d.light.intensity = 0.0;
    });
}

/* ----------------------------------------------------------------
   7. PARTICLE SYSTEM  (2-D canvas overlay)
---------------------------------------------------------------- */
const pCanvas = document.getElementById('particle-canvas');
const pCtx    = pCanvas.getContext('2d');
pCanvas.width  = innerWidth;
pCanvas.height = innerHeight;

class Particle {
    constructor(x, y, color) {
        this.x = x; this.y = y;
        this.vx = (Math.random() - 0.5) * 12;
        this.vy = (Math.random() - 0.5) * 12 - 5;
        this.color = color;
        this.r     = Math.random() * 6 + 2;
        this.alpha = 1;
        this.decay = Math.random() * 0.025 + 0.016;
    }
    tick() {
        this.x    += this.vx;
        this.y    += this.vy;
        this.vy   += 0.22;
        this.vx   *= 0.97;
        this.alpha -= this.decay;
        this.r    *= 0.975;
    }
    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, this.alpha);
        ctx.shadowBlur  = 20;
        ctx.shadowColor = this.color;
        ctx.fillStyle   = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

let particles = [];
function spawnParticles(sx, sy, color, n = 40) {
    for (let i = 0; i < n; i++) particles.push(new Particle(sx, sy, color));
}
function tickParticles() {
    pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
    particles = particles.filter(p => p.alpha > 0.02);
    particles.forEach(p => { p.tick(); p.draw(pCtx); });
}

/* ----------------------------------------------------------------
   7b. AUDIO ENGINE
       • All sounds are synthetic (Web Audio oscillators).
       • AudioContext is first created inside startGame() — a direct
         user-gesture — satisfying the browser autoplay policy.
       • Ambient background drone adjusts in pitch/volume with combo
         (Vision 2030: "score manifests as music richness").
---------------------------------------------------------------- */
let _audioCtx = null;

function getAudioCtx() {
    if (!_audioCtx) {
        _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (_audioCtx.state === 'suspended') _audioCtx.resume();
    return _audioCtx;
}

/* ── Clink sound (also triggers box flash) ── */
function playClinkSound(colorKey) {
    try {
        const ctx  = getAudioCtx();
        const now  = ctx.currentTime;
        const pitches = { red: 1174, blue: 988, green: 1318, yellow: 880 };
        const freq    = pitches[colorKey] || 1047;

        const osc = ctx.createOscillator();
        osc.type  = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.52, now + 0.18);

        const osc2 = ctx.createOscillator();
        osc2.type  = 'triangle';
        osc2.frequency.setValueAtTime(freq * 2.76, now);
        osc2.frequency.exponentialRampToValueAtTime(freq * 1.2,  now + 0.12);

        const gainMain = ctx.createGain();
        gainMain.gain.setValueAtTime(0.0, now);
        gainMain.gain.linearRampToValueAtTime(0.50, now + 0.006);
        gainMain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

        const gainHarm = ctx.createGain();
        gainHarm.gain.setValueAtTime(0.0, now);
        gainHarm.gain.linearRampToValueAtTime(0.18, now + 0.004);
        gainHarm.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

        const hpf = ctx.createBiquadFilter();
        hpf.type  = 'highpass';
        hpf.frequency.value = 600;

        osc.connect(hpf); osc2.connect(hpf);
        hpf.connect(gainMain);
        gainHarm.connect(ctx.destination);
        gainMain.connect(ctx.destination);

        osc.start(now);  osc.stop(now + 0.32);
        osc2.start(now); osc2.stop(now + 0.16);

        flashSortBox(colorKey);   // visual flash coupled to clink
    } catch (_) {}
}

/* ── Error thud ── */
function playErrorSound() {
    try {
        const ctx = getAudioCtx();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type  = 'sawtooth';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(60, now + 0.18);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.28, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.22);
    } catch (_) {}
}

/* ── Level-up chime ── */
function playLevelUpSound() {
    try {
        const ctx  = getAudioCtx();
        const now  = ctx.currentTime;
        [0, 0.12, 0.24].forEach((delay, i) => {
            const osc  = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type   = 'sine';
            osc.frequency.value = [523, 659, 784][i];
            gain.gain.setValueAtTime(0, now + delay);
            gain.gain.linearRampToValueAtTime(0.3, now + delay + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.35);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(now + delay); osc.stop(now + delay + 0.38);
        });
    } catch (_) {}
}

/* ── Magnetic hover buzz ── */
let _lastHoverSnd = 0;
function playMagnetHoverSound() {
    const now = Date.now();
    if (now - _lastHoverSnd < 190) return;
    _lastHoverSnd = now;
    try {
        const ctx = getAudioCtx();
        const t   = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type  = 'sawtooth';
        osc.frequency.setValueAtTime(55 + Math.random() * 28, t);
        osc.frequency.linearRampToValueAtTime(115, t + 0.09);
        const osc2 = ctx.createOscillator();
        osc2.type  = 'square';
        osc2.frequency.setValueAtTime(220 + Math.random() * 40, t);
        osc2.frequency.linearRampToValueAtTime(170, t + 0.08);
        const g1 = ctx.createGain();
        g1.gain.setValueAtTime(0.07, t);
        g1.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.035, t);
        g2.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(g1);  g1.connect(ctx.destination);
        osc2.connect(g2); g2.connect(ctx.destination);
        osc.start(t);  osc.stop(t + 0.18);
        osc2.start(t); osc2.stop(t + 0.14);
    } catch (_) {}
}

/* ── Ambient background drone (Vision 2030 § 3.3)
       Score / combo manifests as increasing musical complexity.
       Three oscillator layers; pitch & volume rise with combo.    ── */
let _ambOscs    = [];
let _ambGains   = [];
let _ambMaster  = null;

function startAmbientAudio() {
    stopAmbientAudio();
    try {
        const ctx   = getAudioCtx();
        const freqs = MODES[currentMode].ambientFreq;

        _ambMaster = ctx.createGain();
        _ambMaster.gain.setValueAtTime(0.0, ctx.currentTime);
        _ambMaster.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 2.2);
        _ambMaster.connect(ctx.destination);

        // Layer 0 — root sine (loudest)
        // Layer 1 — fifth triangle (mid)
        // Layer 2 — octave sine (soft shimmer)
        ['sine', 'triangle', 'sine'].forEach((type, i) => {
            const osc  = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type   = type;
            osc.frequency.value = freqs[i];
            gain.gain.value     = [1.0, 0.45, 0.22][i];
            osc.connect(gain);
            gain.connect(_ambMaster);
            osc.start();
            _ambOscs.push(osc);
            _ambGains.push(gain);
        });
    } catch (_) {}
}

/** Combo-driven updates — raises pitch + volume as player improves */
function updateAmbientAudio(combo) {
    if (!_ambMaster || _ambOscs.length === 0) return;
    try {
        const ctx   = getAudioCtx();
        const now   = ctx.currentTime;
        const base  = MODES[currentMode].ambientFreq;
        const shift = 1 + Math.min(combo - 1, 20) * 0.016;   // max ≈ 1.32×

        _ambOscs[0].frequency.linearRampToValueAtTime(base[0] * shift, now + 0.8);
        _ambOscs[1].frequency.linearRampToValueAtTime(base[1] * shift, now + 0.8);
        _ambOscs[2].frequency.linearRampToValueAtTime(
            base[2] * shift + combo * 1.5, now + 0.8);

        const vol = 0.035 + Math.min((combo - 1) / 20, 1) * 0.10;
        _ambMaster.gain.linearRampToValueAtTime(vol, now + 1.2);
    } catch (_) {}
}

function stopAmbientAudio() {
    if (!_ambMaster) return;
    try {
        const ctx = getAudioCtx();
        const now = ctx.currentTime;
        _ambMaster.gain.linearRampToValueAtTime(0, now + 1.6);
        setTimeout(() => {
            _ambOscs.forEach(o => { try { o.stop(); } catch (_) {} });
            _ambOscs   = [];
            _ambGains  = [];
            _ambMaster = null;
        }, 1700);
    } catch (_) {}
}

/* ── Haptics ── */
function triggerVibration(pattern = [20]) {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
}

/* ----------------------------------------------------------------
   8. SCREW FACTORY  — Chrome metallic + spiral thread rings
---------------------------------------------------------------- */
let screws     = [];
let spawnTimer = null;
const prevVelY = new Map();

function spawnScrew() {
    const colorKey  = COLOR_KEYS[Math.floor(Math.random() * COLOR_KEYS.length)];
    const colorData = CFG.COLORS[colorKey];
    const group     = new THREE.Group();

    const baseColor = new THREE.Color(colorData.hex).lerp(new THREE.Color(0xddeeff), 0.38);
    const mat = new THREE.MeshStandardMaterial({
        color: baseColor, metalness: 0.93, roughness: 0.07,
        emissive:          new THREE.Color(colorData.hex).multiplyScalar(0.28),
        emissiveIntensity: 0.75,
    });

    const threadColor = new THREE.Color(colorData.hex).lerp(new THREE.Color(0xaabbcc), 0.50);
    const threadMat = new THREE.MeshStandardMaterial({
        color: threadColor, metalness: 1.0, roughness: 0.04,
        emissive: new THREE.Color(colorData.hex).multiplyScalar(0.18),
    });

    /* Hex head */
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 6), mat);
    head.position.y = 0.46; head.castShadow = true;
    group.add(head);

    /* Collar */
    group.add(Object.assign(
        new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.055, 14), threadMat),
        { position: { y: 0.35 } }
    ));

    /* Shaft */
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.58, 14), mat);
    shaft.castShadow = true;
    group.add(shaft);

    /* Thread rings */
    const threadGeo = new THREE.TorusGeometry(0.104, 0.023, 6, 11);
    for (let i = 0; i < 7; i++) {
        const ring = new THREE.Mesh(threadGeo, threadMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.23 + i * 0.088;
        group.add(ring);
    }

    /* Tip */
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.17, 8), mat);
    tip.position.y = -0.43;
    group.add(tip);

    /* Bloom halo */
    const glowMat = new THREE.MeshBasicMaterial({
        color: colorData.hex, transparent: true, opacity: 0.13,
    });
    group.add(Object.assign(
        new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 12), glowMat),
        { position: { y: 0.08 } }
    ));

    const ang = Math.random() * Math.PI * 2;
    const rad = Math.random() * 1.8;
    group.position.set(Math.cos(ang) * rad, 9 + Math.random() * 4, Math.sin(ang) * rad);
    group.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    scene.add(group);

    const body = new CANNON.Body({ mass: 1, material: MAT_SCREW });
    body.addShape(new CANNON.Cylinder(0.11, 0.08, 0.70, 8));
    body.position.copy(group.position);
    body.linearDamping  = 0.18;
    body.angularDamping = 0.20;
    world.addBody(body);

    const obj = {
        mesh: group, body, mat, glowMat, colorKey,
        colorCss: colorData.css,
        isDragging: false, isNearMiss: false, sorted: false, missed: false,
    };
    screws.push(obj);
    prevVelY.set(body, 0);

    if (Math.random() < MODES[currentMode].nearMissChance && GS.level > 1) {
        setTimeout(() => {
            if (!obj.sorted && !obj.missed && GS.isPlaying) activateNearMiss(obj);
        }, 1800 + Math.random() * 1200);
    }

    return obj;
}

/* ----------------------------------------------------------------
   9. DRAG & DROP  (magnetic-grabber edition)
---------------------------------------------------------------- */
const raycaster  = new THREE.Raycaster();
const mouseNDC   = new THREE.Vector2();
const dragPlane  = new THREE.Plane(new THREE.Vector3(0, 1, 0), -2.8);
const dragTarget = new THREE.Vector3();
let   draggedScrew = null;

let apiAvailable = true;

const sortBoxEls = document.querySelectorAll('.sort-box');

function setMouse(cx, cy) {
    mouseNDC.x =  (cx / innerWidth)  * 2 - 1;
    mouseNDC.y = -(cy / innerHeight) * 2 + 1;
}

function onPointerDown(cx, cy) {
    if (!GS.isPlaying) return;
    setMouse(cx, cy);
    raycaster.setFromCamera(mouseNDC, camera);

    for (const s of screws) {
        if (s.sorted || s.missed || s.isDragging) continue;
        const meshes = [];
        s.mesh.traverse(c => { if (c.isMesh) meshes.push(c); });
        if (raycaster.intersectObjects(meshes).length > 0) {
            draggedScrew               = s;
            s.isDragging               = true;
            s.body.type                = CANNON.Body.KINEMATIC;
            s.body.velocity.setZero();
            s.body.angularVelocity.setZero();
            s.body.collisionFilterMask = 0;
            s.mat.emissiveIntensity    = 2.2;
            s.glowMat.opacity          = 0.50;
            mGlowMat.opacity           = 0.70;
            mLight.intensity           = 3.5;
            break;
        }
    }
}

function onPointerMove(cx, cy) {
    if (!GS.isPlaying) return;
    setMouse(cx, cy);
    raycaster.setFromCamera(mouseNDC, camera);

    const hit = raycaster.ray.intersectPlane(dragPlane, dragTarget);
    if (hit) {
        dragTarget.y = 2.8;
        magnetGroup.visible = true;
        magnetGroup.position.set(dragTarget.x, 3.25, dragTarget.z);
        magnetWorldPos.copy(magnetGroup.position);
        magnetWorldPos.y = 1.5;
    }

    if (draggedScrew) {
        if (hit) {
            draggedScrew.mesh.position.set(dragTarget.x, dragTarget.y, dragTarget.z);
            draggedScrew.body.position.set(dragTarget.x, dragTarget.y, dragTarget.z);
            draggedScrew.body.velocity.setZero();
            draggedScrew.body.angularVelocity.setZero();
        }
    } else {
        let nearbyCount = 0;
        screws.forEach(s => {
            if (s.sorted || s.missed || s.isDragging) return;
            const dx   = s.mesh.position.x - magnetWorldPos.x;
            const dz   = s.mesh.position.z - magnetWorldPos.z;
            const dist = Math.sqrt(dx * dx + dz * dz);
            if (dist < 2.4) {
                nearbyCount++;
                const strength = (2.4 - dist) / 2.4;
                s.body.applyForce(
                    new CANNON.Vec3(-dx * strength * 2.8, 0.4 * strength, -dz * strength * 2.8),
                    s.body.position
                );
                s.mat.emissiveIntensity = 0.75 + strength * 1.6;
                s.glowMat.opacity       = 0.13 + strength * 0.38;
            } else {
                s.mat.emissiveIntensity = 0.75;
                s.glowMat.opacity       = 0.13;
            }
        });
        const active = nearbyCount > 0;
        if (active) {
            mGlowMat.opacity = 0.40 + Math.sin(Date.now() * 0.012) * 0.14;
            mLight.intensity = 2.0 + Math.sin(Date.now() * 0.015) * 0.6;
            playMagnetHoverSound();
        } else {
            mGlowMat.opacity = Math.max(0, mGlowMat.opacity - 0.06);
            mLight.intensity = Math.max(0, mLight.intensity  - 0.15);
        }
        _magnetHoverActive = active;
    }

    sortBoxEls.forEach(el => {
        const r = el.getBoundingClientRect();
        el.classList.toggle('hover',
            cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom);
    });
}

function onPointerUp(cx, cy) {
    if (!draggedScrew) return;
    let dropped = false;
    sortBoxEls.forEach(el => {
        el.classList.remove('hover');
        const r = el.getBoundingClientRect();
        if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
            handleSort(draggedScrew, el.dataset.color, cx, cy);
            dropped = true;
        }
    });
    if (!dropped) releaseToPhysics(draggedScrew);
    draggedScrew     = null;
    mGlowMat.opacity = 0.0;
    mLight.intensity = 0.0;
}

function releaseToPhysics(s) {
    s.isDragging             = false;
    s.body.type              = CANNON.Body.DYNAMIC;
    s.body.collisionFilterMask = -1;
    s.mat.emissiveIntensity  = 0.75;
    s.glowMat.opacity        = 0.13;
}

/* Pointer events */
canvas3d.addEventListener('mousedown', e => onPointerDown(e.clientX, e.clientY));
canvas3d.addEventListener('mousemove', e => onPointerMove(e.clientX, e.clientY));
canvas3d.addEventListener('mouseup',   e => onPointerUp(e.clientX, e.clientY));

canvas3d.addEventListener('touchstart', e => { e.preventDefault(); onPointerDown(e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
canvas3d.addEventListener('touchmove',  e => { e.preventDefault(); onPointerMove(e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
canvas3d.addEventListener('touchend',   e => { e.preventDefault(); onPointerUp(e.changedTouches[0].clientX, e.changedTouches[0].clientY); }, { passive: false });

/* ----------------------------------------------------------------
   9b. GYROSCOPE CAMERA TILT  (Vision 2030 § 1.2 — Glassmorphism)
       Subtle camera drift based on device orientation.
       Gracefully does nothing on desktop.
---------------------------------------------------------------- */
window.addEventListener('deviceorientation', e => {
    if (!GS.isPlaying) return;
    /* gamma = left/right tilt, beta = forward/back */
    const tiltX = Math.max(-1, Math.min(1, (e.gamma || 0) / 40));
    const tiltZ = Math.max(-1, Math.min(1, (e.beta  || 0) / 80)) * 0.5;
    camera.position.set(tiltX * 1.8, 9, 13 + tiltZ);
    camera.lookAt(0, 0, 0);
}, { passive: true });

/* ----------------------------------------------------------------
   10. SORTING LOGIC
---------------------------------------------------------------- */
const sortCounts = { red: 0, blue: 0, green: 0, yellow: 0 };

function handleSort(s, targetColor, sx, sy) {
    if (s.colorKey === targetColor) {
        /* ---- CORRECT ---- */
        GS.score     += CFG.SCORE_PER_SORT * GS.combo;
        GS.combo     += 1;
        GS.bestCombo  = Math.max(GS.bestCombo, GS.combo);
        GS.totalSorted++;
        sortCounts[targetColor]++;

        playClinkSound(targetColor);
        triggerVibration([22]);
        spawnParticles(sx, sy, s.colorCss, 65);
        screenFlash(s.colorCss, 0.45);

        document.getElementById(`count-${targetColor}`).textContent = sortCounts[targetColor];
        showFloat(`+${CFG.SCORE_PER_SORT * (GS.combo - 1)} 🔥 COMBO ×${GS.combo - 1}!`, s.colorCss);

        s.mat.emissiveIntensity = 4.0;
        setTimeout(() => destroyScrew(s), 280);

        /* ── Vision 2030: city grows, ambient audio enriches ── */
        if (GS.totalSorted % CITY_MILESTONE === 0) lightNextBuilding(s.colorCss);
        updateAmbientAudio(GS.combo);

        if (GS.totalSorted % 10 === 0) levelUp();

        checkComboMilestone(GS.combo);
        updateScoreUI();
        maybeAIComment();

    } else {
        /* ---- WRONG BOX ---- */
        GS.combo = 1;
        GS.totalMissed++;
        playErrorSound();
        triggerVibration([60]);
        screenFlash('#ff0000', 0.3);
        showFloat('❌ WRONG! Combo reset', '#ff4466');
        updateScoreUI();
        updateAmbientAudio(1);   // reset ambient intensity
        releaseToPhysics(s);
        s.body.velocity.set(
            (Math.random() - 0.5) * 12, 6, (Math.random() - 0.5) * 12,
        );
    }
}

/* ----------------------------------------------------------------
   10b. COMBO MILESTONES
---------------------------------------------------------------- */
const COMBO_MILESTONES = {
    3:  { msg: '🔥 Pas mal… peux-tu faire mieux ?',       vib: [15, 10, 20] },
    5:  { msg: '⚡ ×5 COMBO — Tu commences à chauffer !', vib: [20, 10, 30] },
    8:  { msg: '💥 ×8 — IMPRESSIONNANT! Continue !',      vib: [25, 10, 40] },
    10: { msg: '👑 ×10 COMBO — LÉGENDAIRE !',             vib: [30, 15, 50, 15, 60] },
    15: { msg: '🌪️ ×15 INARRÊTABLE! CHAOS MAÎTRISÉ !',   vib: [40, 20, 60, 20, 80] },
    20: { msg: '🚀 ×20 — TU ES UN DIEU DU TRI !',         vib: [50, 20, 80, 20, 100] },
};

function checkComboMilestone(combo) {
    const m = COMBO_MILESTONES[combo];
    if (!m) return;
    document.getElementById('ai-text').textContent = `🤖 ${m.msg}`;
    const panel = document.getElementById('ai-comment');
    panel.classList.remove('panel-pulse');
    void panel.offsetWidth;
    panel.classList.add('panel-pulse');
    setTimeout(() => panel.classList.remove('panel-pulse'), 700);
    triggerVibration(m.vib);
    if (combo >= 10) playLevelUpSound();
    GS.lastAITime = Date.now() + 3000;
}

/* ----------------------------------------------------------------
   11. NEAR-MISS DRAMA
---------------------------------------------------------------- */
function activateNearMiss(s) {
    if (s.isNearMiss || s.sorted || s.missed) return;
    s.isNearMiss = true;
    GS.nearMisses++;
    s.body.velocity.scale(0.08, s.body.velocity);
    s.body.angularVelocity.set(0, 4, 0);
    showFloat('😱 NEAR MISS!', '#ffaa00');
    let ticks = 0;
    const wobble = () => {
        if (s.sorted || s.missed || ticks > 9) {
            s.isNearMiss = false;
            if (!s.sorted && !s.missed) {
                s.body.type = CANNON.Body.DYNAMIC;
                s.body.applyForce(
                    new CANNON.Vec3((Math.random()>.5?6:-6), 1, (Math.random()>.5?6:-6)),
                    s.body.position
                );
            }
            return;
        }
        s.body.velocity.set(ticks % 2 === 0 ? 2.5 : -2.5, 0.4, 0);
        ticks++;
        setTimeout(wobble, 180);
    };
    setTimeout(wobble, 120);
}

/* ----------------------------------------------------------------
   12. LEVEL SYSTEM & DYNAMIC DIFFICULTY
---------------------------------------------------------------- */
function levelUp() {
    GS.level++;
    GS.rotSpeed = MODES[currentMode].rotSpeed + GS.level * 0.0015;
    GS.spawnMs  = Math.max(480, MODES[currentMode].spawnMs - GS.level * 90);

    document.getElementById('level').textContent = GS.level;
    showFloat(`⬆ LEVEL ${GS.level}  SPEED UP!`, '#ffdd00');
    playLevelUpSound();
    triggerVibration([30, 20, 50]);
    clearInterval(spawnTimer);
    spawnTimer = setInterval(spawnScrew, GS.spawnMs);
    fetchDifficultyAdjustment();
}

async function fetchDifficultyAdjustment() {
    try {
        const res = await fetch(`${CFG.API_BASE}/adjust-difficulty`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify(buildStatePayload()),
        });
        if (!res.ok) return;
        const d = await res.json();
        GS.gravMul  = d.gravity_multiplier;
        GS.rotSpeed = d.rotation_speed;
        GS.spawnMs  = d.spawn_interval_ms;
        world.gravity.set(0, MODES[currentMode].gravity * GS.gravMul, 0);
        showFloat(d.comment, '#00ffff');
    } catch (_) {}
}

/* ----------------------------------------------------------------
   13. AI GAME MASTER COMMENTS
---------------------------------------------------------------- */
async function maybeAIComment() {
    const now      = Date.now();
    const cooldown = GS.combo >= 10 ? 3000 : GS.combo >= 5 ? 4500 : 6000;
    if (now - GS.lastAITime < cooldown) return;
    GS.lastAITime = now;

    const tier = GS.combo >= 8 ? 'great' : GS.combo >= 3 ? 'normal' : 'struggling';
    const fallbacks = {
        great:      ['🔥 Blazing precision!', '⚡ SPEED DEMON!', '💎 PERFECT sort!', '🌪️ CHAOS MASTER!'],
        normal:     ['👊 Pas mal… peux-tu faire mieux ?', '⚙️ Les vis sont nerveuses.', '🔩 Trie plus vite !'],
        struggling: ['😤 Le chaos gagne… bats-toi !', '💪 Tu peux y arriver !', '🌀 ARRÊTE-LES !'],
    };
    const pickFallback = () => fallbacks[tier][Math.floor(Math.random() * fallbacks[tier].length)];

    let comment;
    if (!apiAvailable) {
        comment = pickFallback();
    } else {
        try {
            const res = await fetch(`${CFG.API_BASE}/ai-comment`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(buildStatePayload()),
            });
            if (res.ok) {
                comment = (await res.json()).comment;
            } else {
                if ([501, 404, 0].includes(res.status)) apiAvailable = false;
                comment = pickFallback();
            }
        } catch (_) { apiAvailable = false; comment = pickFallback(); }
    }

    document.getElementById('ai-text').textContent = `🤖 ${comment}`;
    const panel = document.getElementById('ai-comment');
    panel.classList.remove('panel-pulse');
    void panel.offsetWidth;
    panel.classList.add('panel-pulse');
    setTimeout(() => panel.classList.remove('panel-pulse'), 700);
}

function buildStatePayload() {
    const total = GS.totalSorted + GS.totalMissed;
    return {
        score:       GS.score,
        level:       GS.level,
        accuracy:    total > 0 ? GS.totalSorted / total : 1,
        combo:       GS.combo,
        near_misses: GS.nearMisses,
    };
}

/* ----------------------------------------------------------------
   14. SCREEN EFFECTS
---------------------------------------------------------------- */
function screenFlash(color, opacity) {
    const div = document.createElement('div');
    div.style.cssText = `
        position:fixed;inset:0;background:${color};opacity:${opacity};
        pointer-events:none;z-index:999;transition:opacity 0.35s;
    `;
    document.body.appendChild(div);
    requestAnimationFrame(() => requestAnimationFrame(() => { div.style.opacity = '0'; }));
    setTimeout(() => div.parentNode && div.parentNode.removeChild(div), 450);
}

/** Sort-box flash — paired to every clink sound */
function flashSortBox(colorKey) {
    const box = document.getElementById(`box-${colorKey}`);
    if (!box) return;
    box.classList.remove('box-flash');
    void box.offsetWidth;
    box.classList.add('box-flash');
    setTimeout(() => box.classList.remove('box-flash'), 520);
}

function showFloat(text, color) {
    const el = document.getElementById('float-notification');
    el.textContent      = text;
    el.style.color      = color;
    el.style.textShadow = `0 0 18px ${color}, 0 0 40px ${color}`;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
}

/* ----------------------------------------------------------------
   15. HUD / UI UPDATES
---------------------------------------------------------------- */
function updateScoreUI() {
    document.getElementById('score').textContent = GS.score.toLocaleString();
    const comboEl = document.getElementById('combo');
    comboEl.textContent = `×${GS.combo}`;
    comboEl.className   = `stat-value ${
        GS.combo >= 8 ? 'neon-red' : GS.combo >= 4 ? 'neon-yellow' : 'neon-pink'
    }`;
}

function updateEnergyUI() {
    const pct  = (GS.energy / CFG.MAX_ENERGY) * 100;
    const fill = document.getElementById('energy-fill');
    fill.style.width      = `${pct}%`;
    fill.style.background = pct > 60
        ? 'linear-gradient(90deg,#00ff88,#00ffff)'
        : pct > 25
            ? 'linear-gradient(90deg,#ffdd00,#ff8800)'
            : 'linear-gradient(90deg,#ff0044,#ff4488)';
    document.getElementById('energy-count').textContent = `${GS.energy} / ${CFG.MAX_ENERGY}`;
    document.getElementById('energy-bar-container')
        .classList.toggle('energy-danger', pct <= 25);
}

/* ----------------------------------------------------------------
   16. GAME TIMER
---------------------------------------------------------------- */
let clockInterval = null;

function startClock() {
    clockInterval = setInterval(() => {
        GS.timeLeft--;
        const el = document.getElementById('timer');
        el.textContent = GS.timeLeft;
        if (GS.timeLeft <= 10) {
            el.className = 'stat-value neon-red timer-warning';
        } else if (GS.timeLeft <= 20) {
            el.className = 'stat-value neon-yellow';
        }
        if (GS.timeLeft <= 0) endGame();
    }, 1000);
}

/* ----------------------------------------------------------------
   17. SCREW CLEANUP
---------------------------------------------------------------- */
function destroyScrew(s) {
    scene.remove(s.mesh);
    world.remove(s.body);
    prevVelY.delete(s.body);
    s.sorted = true;
}

function pruneOffWorldScrews() {
    screws.forEach(s => {
        if (s.sorted || s.missed) return;
        if (s.mesh.position.y < -12) {
            s.missed = true; GS.totalMissed++; GS.combo = 1;
            updateScoreUI();
            scene.remove(s.mesh); world.remove(s.body);
            prevVelY.delete(s.body);
        }
    });
    screws = screws.filter(s => !s.sorted && !s.missed);
}

function detectBounces() {
    screws.forEach(s => {
        if (s.sorted || s.missed || s.isDragging) return;
        const curVY  = s.body.velocity.y;
        const prevVY = prevVelY.get(s.body) ?? 0;
        if (prevVY < -1.8 && curVY > 0.6) {
            const pos3 = new THREE.Vector3(
                s.body.position.x, s.body.position.y, s.body.position.z
            ).project(camera);
            spawnParticles(
                ( pos3.x * 0.5 + 0.5) * innerWidth,
                (-pos3.y * 0.5 + 0.5) * innerHeight,
                s.colorCss, 25
            );
            s.mat.emissiveIntensity = 3.2;
            setTimeout(() => { if (s.mat) s.mat.emissiveIntensity = 0.75; }, 110);
        }
        prevVelY.set(s.body, curVY);
    });
}

/* ----------------------------------------------------------------
   18. MAIN RENDER LOOP
---------------------------------------------------------------- */
let rafId    = null;
let lastMS   = 0;
let pruneAcc = 0;

function renderLoop(ts) {
    rafId  = requestAnimationFrame(renderLoop);
    const dt = Math.min((ts - lastMS) / 1000, 0.05);
    lastMS = ts;
    const t = ts * 0.001;

    /* ---- PLATE & RINGS ---- */
    plateMesh.rotation.y += GS.rotSpeed;
    plateBody.quaternion.setFromEuler(0, plateMesh.rotation.y, 0);
    ringGroups.forEach(rg => { rg.group.rotation.y += GS.rotSpeed * rg.rotMul; });

    const lightAng = t * 1.3;
    underLight.position.set(
        Math.cos(lightAng) * (CFG.PLATE_RADIUS * 1.15), -0.35,
        Math.sin(lightAng) * (CFG.PLATE_RADIUS * 1.15)
    );

    /* ---- PHYSICS + MESH SYNC ---- */
    if (GS.isPlaying) {
        world.step(1 / 60, dt, 3);
        screws.forEach(s => {
            if (s.sorted || s.missed || s.isDragging) return;
            s.mesh.position.copy(s.body.position);
            s.mesh.quaternion.copy(s.body.quaternion);
        });
        detectBounces();
        pruneAcc += dt;
        if (pruneAcc > 3) { pruneOffWorldScrews(); pruneAcc = 0; }

        /* ── Vision 2030 § 3.3: Dynamic Brightness = Energy Level ── */
        const mode      = MODES[currentMode];
        const energyPct = GS.energy / CFG.MAX_ENERGY;

        /* Exposure: full at max energy, dimmer when depleted */
        renderer.toneMappingExposure =
            mode.toneMappingExp * (0.55 + energyPct * 0.45);

        /* Fog thickens as energy drains */
        scene.fog.density = mode.fogDensity * (0.75 + (1 - energyPct) * 0.55);

        /* Ambient light intensity mimics overall energy */
        nLights[0].intensity = (3.0 + Math.sin(t * 2.1) * 0.65) * (0.4 + energyPct * 0.6);
        nLights[1].intensity = (3.0 + Math.sin(t * 2.1 + Math.PI) * 0.65) * (0.4 + energyPct * 0.6);
    }

    /* ---- AMBIENT ANIMATION ---- */
    if (!GS.isPlaying) {
        nLights[0].intensity = 3.0 + Math.sin(t * 2.1) * 0.65;
        nLights[1].intensity = 3.0 + Math.sin(t * 2.1 + Math.PI) * 0.65;
    }
    nLights[2].intensity = 2.0 + Math.sin(t * 3.3) * 0.55;

    const gemPulse = 1.5 + Math.sin(t * 3.8) * 0.85;
    centerGem.material.emissiveIntensity = gemPulse;
    centerGlow.intensity = 2.5 + Math.sin(t * 4.2) * 1.2;
    centerGem.rotation.y += 0.018;

    innerDiscMesh.material.opacity = 0.12 + Math.sin(t * 2.0) * 0.08;
    underLight.color.setHSL(((t * 0.18) % 1.0), 1.0, 0.55);
    underLight.intensity = 4.5 + Math.sin(t * 5.0) * 1.0;

    ringGroups[0].mat.emissiveIntensity = 1.2 + Math.sin(t * 2.5 + 1.0) * 0.5;
    ringGroups[1].mat.emissiveIntensity = 1.2 + Math.sin(t * 3.1)       * 0.5;
    ringGroups[2].mat.emissiveIntensity = 1.2 + Math.sin(t * 4.0 + 0.5) * 0.5;

    /* ---- MAGNETIC GRABBER ANIMATION ---- */
    if (magnetGroup.visible) {
        magnetGroup.rotation.y += 0.028;
        magnetGroup.rotation.z  = Math.sin(t * 2.2) * 0.10;
        mBodyMat.emissiveIntensity = 0.35 + Math.sin(t * 5.5) * 0.18;
        mPoleMat.emissiveIntensity = draggedScrew
            ? 1.4 + Math.sin(t * 14) * 0.5
            : 0.7 + Math.sin(t * 6)  * 0.3;
        if (mGlowMat.opacity > 0.02) {
            mGlowMat.opacity = Math.min(0.85, mGlowMat.opacity + Math.sin(t * 14) * 0.04);
            mLight.intensity = Math.max(0,    mLight.intensity  + Math.sin(t * 12) * 0.25);
        }
    }

    /* ---- CITY PULSE (lit buildings breathe with bloom) ---- */
    cityData.forEach((d, idx) => {
        if (!d.lit) return;
        /* Subtle emissive throb so city feels alive */
        d.mat.emissiveIntensity = 0.7 + Math.sin(t * 1.8 + idx * 0.4) * 0.3;
        d.glowMat.opacity       = 0.18 + Math.sin(t * 2.2 + idx * 0.6) * 0.07;
        d.light.intensity       = 1.4  + Math.sin(t * 3.0 + idx * 0.5) * 0.6;
    });

    tickParticles();
    composer.render();
}

/* ----------------------------------------------------------------
   19. GAME FLOW
---------------------------------------------------------------- */
function startGame() {
    /* ★ getAudioCtx() is called here — inside a direct user-gesture
       (PLAY button click) — to satisfy the browser AudioContext
       autoplay policy and unlock audio immediately.               */
    getAudioCtx();

    const mode = MODES[currentMode];

    /* Apply mode-specific physics + visual settings */
    world.gravity.set(0, mode.gravity, 0);
    bloomPass.strength            = mode.bloomStrength;
    scene.background              = new THREE.Color(mode.bgColor);
    scene.fog                     = new THREE.FogExp2(mode.bgColor, mode.fogDensity);
    renderer.toneMappingExposure  = mode.toneMappingExp;
    GS.rotSpeed                   = mode.rotSpeed;
    GS.spawnMs                    = mode.spawnMs;

    const so = document.getElementById('start-overlay');
    if (so) so.style.display = 'none';
    GS.isPlaying = true;

    magnetGroup.visible = true;

    if (!rafId) {
        lastMS = performance.now();
        renderLoop(lastMS);
    }

    startAmbientAudio();
    startClock();
    spawnScrew();
    spawnTimer = setInterval(spawnScrew, GS.spawnMs);
    setInterval(maybeAIComment, 9000);
    showFloat(mode.key === 'zen' ? '🌿 ZEN MODE — BREATHE & SORT' :
              mode.key === 'adrenaline' ? '🔥 ADRÉNALINE — GO GO GO!' :
              '🔩 SORT THE SCREWS!', '#00ffff');
}

function endGame() {
    GS.isPlaying = false;
    clearInterval(clockInterval);
    clearInterval(spawnTimer);
    GS.energy = Math.max(0, GS.energy - 1);
    updateEnergyUI();

    stopAmbientAudio();
    magnetGroup.visible = false;

    const total    = GS.totalSorted + GS.totalMissed;
    const accuracy = total > 0 ? Math.round(GS.totalSorted / total * 100) : 0;

    document.getElementById('final-score').textContent    = GS.score.toLocaleString();
    document.getElementById('final-combo').textContent    = `×${GS.bestCombo}`;
    document.getElementById('final-accuracy').textContent = `${accuracy} %`;

    const lvlEl    = document.getElementById('final-level');
    const sortedEl = document.getElementById('final-sorted');
    const nearEl   = document.getElementById('final-near-miss');
    if (lvlEl)    lvlEl.textContent    = GS.level;
    if (sortedEl) sortedEl.textContent = GS.totalSorted;
    if (nearEl)   nearEl.textContent   = GS.nearMisses;

    COLOR_KEYS.forEach(k => {
        const el = document.getElementById(`final-count-${k}`);
        if (el) el.textContent = sortCounts[k];
    });

    const restartBtn = document.getElementById('restart-btn');
    if (GS.energy <= 0) {
        restartBtn.disabled    = true;
        restartBtn.textContent = '⚡ No Energy — Watch Ad';
    } else {
        restartBtn.disabled    = false;
        restartBtn.textContent = '🔄  PLAY AGAIN';
    }

    document.getElementById('result-overlay').style.display = 'flex';
    fetchFinalAIComment(accuracy);
}

async function fetchFinalAIComment(accuracy) {
    const endFallbacks = {
        perfect: ['🏆 PERFORMANCE PARFAITE! Tu es un maître absolu!', '👑 LÉGENDE ABSOLUE!'],
        great:   ['🔥 Excellent run! La prochaine fois, vise encore plus haut!', '⚡ IMPRESSIONNANT!'],
        good:    ['💪 Bien joué! Tu peux encore mieux — reviens!', '🎯 Du potentiel!'],
        average: ['📈 Continue de t\'entraîner!', '🌱 Bonne tentative!'],
    };
    let tier;
    if (accuracy >= 95 && GS.bestCombo >= 10) tier = 'perfect';
    else if (accuracy >= 80 && GS.bestCombo >= 5) tier = 'great';
    else if (accuracy >= 60) tier = 'good';
    else tier = 'average';

    const fallback = endFallbacks[tier][Math.floor(Math.random() * endFallbacks[tier].length)];
    const el = document.getElementById('final-ai-comment');
    if (!el) return;
    el.textContent = '🤖 …';

    if (!apiAvailable) { el.textContent = `🤖 ${fallback}`; return; }

    try {
        const res = await fetch(`${CFG.API_BASE}/ai-comment`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                score: GS.score, level: GS.level,
                accuracy: accuracy / 100, combo: GS.bestCombo, near_misses: GS.nearMisses,
            }),
        });
        el.textContent = res.ok
            ? `🤖 ${(await res.json()).comment}`
            : `🤖 ${fallback}`;
        if (!res.ok && [501, 404].includes(res.status)) apiAvailable = false;
    } catch (_) {
        apiAvailable = false;
        el.textContent = `🤖 ${fallback}`;
    }
}

function restartGame() {
    if (GS.energy <= 0) return;
    const savedEnergy = GS.energy;

    screws.forEach(s => { scene.remove(s.mesh); world.remove(s.body); });
    screws = [];
    prevVelY.clear();
    pruneAcc = 0;

    COLOR_KEYS.forEach(k => {
        sortCounts[k] = 0;
        const el = document.getElementById(`count-${k}`);
        if (el) el.textContent = '0';
    });

    resetCity();

    const mode = MODES[currentMode];
    world.gravity.set(0, mode.gravity, 0);
    bloomPass.strength           = mode.bloomStrength;
    scene.background             = new THREE.Color(mode.bgColor);
    scene.fog                    = new THREE.FogExp2(mode.bgColor, mode.fogDensity);
    renderer.toneMappingExposure = mode.toneMappingExp;
    plateMesh.rotation.y = 0;

    GS        = freshState();
    GS.energy = savedEnergy;

    updateScoreUI();
    updateEnergyUI();
    document.getElementById('timer').textContent   = CFG.GAME_DURATION;
    document.getElementById('timer').className     = 'stat-value neon-cyan';
    document.getElementById('level').textContent   = '1';
    document.getElementById('ai-text').textContent = '🤖 Game Master is watching…';
    document.getElementById('result-overlay').style.display = 'none';

    GS.isPlaying = true;
    magnetGroup.visible = true;
    startAmbientAudio();
    startClock();
    spawnScrew();
    spawnTimer = setInterval(spawnScrew, GS.spawnMs);
    showFloat('🔥 ROUND 2 — FIGHT!', '#ff0088');
}

/* ----------------------------------------------------------------
   20. MONETISATION
---------------------------------------------------------------- */
async function watchAd() {
    try {
        const res = await fetch(`${CFG.API_BASE}/energy/watch-ad`, { method: 'POST' });
        if (res.ok) {
            const d = await res.json();
            GS.energy = Math.min(CFG.MAX_ENERGY, GS.energy + d.energy_gained);
        } else throw new Error();
    } catch (_) { GS.energy = Math.min(CFG.MAX_ENERGY, GS.energy + 5); }
    updateEnergyUI();
    showFloat('⚡ +5 Energy!  Back to battle!', '#00ff88');
    const btn = document.getElementById('restart-btn');
    btn.disabled    = false;
    btn.textContent = '🔄  PLAY AGAIN';
}

/* ----------------------------------------------------------------
   21. RESIZE
---------------------------------------------------------------- */
window.addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    bloomPass.resolution.set(innerWidth, innerHeight);
    pCanvas.width  = innerWidth;
    pCanvas.height = innerHeight;
});

/* ----------------------------------------------------------------
   22. BOOT  — render loop only; title screen stays until PLAY click.
       startGame() is triggered by the button (user gesture → Audio).
---------------------------------------------------------------- */
updateEnergyUI();
lastMS = performance.now();
renderLoop(lastMS);
