// Three.js scene: particles, camera flight and adaptive quality.
/* ---------- Swap these ---------- */
const CONFIG = {
  logoText: 'Z',
  colors: { green: '#00ff9c', neon: '#39ff14', cyan: '#00e5ff', bg: '#03060a', fog: '#06303a' },
  tiers: {
    high:   { count: 80000, ratio: 1.5,   bloom: 0.65, alpha: 0.46, size: 1.9 },
    medium: { count: 30000, ratio: 1.5, bloom: 0.5,  alpha: 0.95, size: 3.1 },
    low:    { count: 12000, ratio: 1,   bloom: 0,    alpha: 1,    size: 4 },
  },
};

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const canvas = document.getElementById('scene');

function detectTier() {
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory; // not available in Safari or Firefox
  const shortSide = Math.min(screen.width, screen.height);
  if (cores < 4 || (memory && memory < 4)) return 'low';
  if (!touch) return shortSide >= 700 ? 'high' : 'medium';
  return cores >= 6 || shortSide >= 700 || !memory ? 'medium' : 'low';
}

const SCENE_VERSION = 'scene-v6-pixel-check';
console.info(SCENE_VERSION);

// What a manual refresh does, done automatically: reload once or twice if the scene dies.
// The reason is kept so it can be printed after the reload.
function recover(reason) {
  try {
    const tries = Number(sessionStorage.getItem('zeltRecover') || 0);
    if (tries >= 2) return false;
    sessionStorage.setItem('zeltRecover', tries + 1);
    sessionStorage.setItem('zeltReason', reason);
    location.reload();
    return true;
  } catch { return false; }
}
try {
  const reason = sessionStorage.getItem('zeltReason');
  if (reason) { console.warn('Scene was restarted automatically. Reason:', reason); sessionStorage.removeItem('zeltReason'); }
} catch { /* storage unavailable */ }

function fail(error) {
  console.warn('3D scene unavailable, showing static backdrop.', error);
  root.classList.add('no-webgl');
  window.setProgress(100);
}

async function start() {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2'))) throw new Error('WebGL 2 not supported');

  const THREE = await import('three');
  window.setProgress(45);
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { ShaderPass }] = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/ShaderPass.js'),
  ]);
  window.setProgress(70);

  THREE.ColorManagement.enabled = false;
  // add ?tier=high|medium|low to the URL to lock a tier while testing
  const forced = new URLSearchParams(location.search).get('tier');
  const locked = Object.hasOwn(CONFIG.tiers, forced);
  let tierName = locked ? forced : detectTier();
  let tier = CONFIG.tiers[tierName];

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(CONFIG.colors.bg);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 120);

  /* ----- Particle shapes ----- */
  const COUNT = tier.count;
  const rand = (a = 1, b = 0) => b + Math.random() * (a - b);
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

  function forest(a, i) {
    const pick = Math.random();
    if (pick < 0.62) {                       // swirling columns
      const col = Math.floor(rand(11));
      const base = col / 11 * Math.PI * 2 + 0.25;
      const radius = 4.3 + (col % 3) * 1.1;
      const h = Math.random();
      const swirl = h * 7 + col + rand(Math.PI * 2) * 0.12 + (i % 3) * 2.1;
      const width = 0.18 + Math.pow(h, 4) * 1.4 + Math.pow(1 - h, 6) * 0.6;
      a.set([Math.cos(base) * radius + Math.cos(swirl) * width + gauss() * 0.12, -3 + h * (6 + col % 4),
             Math.sin(base) * radius + Math.sin(swirl) * width + gauss() * 0.12], i * 3);
    } else if (pick < 0.84) {                // ground ring
      const t = rand(Math.PI * 2);
      const r = (Math.random() < 0.6 ? 3 : 6.4) + gauss() * 0.45;
      a.set([Math.cos(t) * r, -3 + gauss() * 0.12, Math.sin(t) * r], i * 3);
    } else {                                 // nebula dust
      a.set([gauss() * 14, gauss() * 7 + 0.5, gauss() * 14], i * 3);
    }
  }
  function sphere(a, i) {
    const y = rand(1, -1), t = rand(Math.PI * 2), s = Math.sqrt(1 - y * y);
    const r = Math.random() < 0.85 ? 3.4 + gauss() * 0.12 : 3.4 + rand(2.2);
    a.set([Math.cos(t) * s * r, y * r, Math.sin(t) * s * r], i * 3);
  }
  function tunnel(a, i) {
    const z = rand(12, -30), t = rand(Math.PI * 2);
    const r = 3.6 + Math.sin(z * 0.9) * 0.55 + Math.sin(t * 5 + z * 0.4) * 0.3 + gauss() * 0.12;
    a.set([Math.cos(t) * r, Math.sin(t) * r, z], i * 3);
  }
  function logoPoints(label) {
    const size = 200, c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${Math.min(170, 260 / label.length)}px system-ui, Arial, sans-serif`;
    g.fillText(label, size / 2, size / 2);
    const data = g.getImageData(0, 0, size, size).data, points = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[(y * size + x) * 4 + 3] > 128) points.push([x, y]);
    return points;
  }

  const forestA = new Float32Array(COUNT * 3), sphereA = new Float32Array(COUNT * 3);
  const tunnelA = new Float32Array(COUNT * 3), logoA = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);
  const logo = logoPoints(CONFIG.logoText);
  for (let i = 0; i < COUNT; i++) {
    forest(forestA, i); sphere(sphereA, i); tunnel(tunnelA, i);
    if (logo.length && Math.random() < 0.88) {
      const [x, y] = logo[Math.floor(rand(logo.length))];
      logoA.set([(x - 100 + Math.random()) * 0.05, (100 - y + Math.random()) * 0.05, gauss() * 0.35], i * 3);
    } else {
      logoA.set([gauss() * 16, gauss() * 10, gauss() * 8 - 4], i * 3);
    }
    seeds[i] = Math.random();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(forestA, 3));
  geometry.setAttribute('aSphere', new THREE.BufferAttribute(sphereA, 3));
  geometry.setAttribute('aTunnel', new THREE.BufferAttribute(tunnelA, 3));
  geometry.setAttribute('aLogo', new THREE.BufferAttribute(logoA, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const color = (hex) => new THREE.Color(hex);
  const uniforms = {
    uFlow: { value: touch ? 1.6 : 1 }, uTime: { value: 0 }, uMorph: { value: 0 }, uSize: { value: 1 }, uGlow: { value: 1 },
    uPointer: { value: new THREE.Vector2(9, 9) }, uForce: { value: 0 }, uAspect: { value: 1 },
    uGreen: { value: color(CONFIG.colors.green) }, uNeon: { value: color(CONFIG.colors.neon) },
    uCyan: { value: color(CONFIG.colors.cyan) }, uFog: { value: color(CONFIG.colors.fog) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 aSphere, aTunnel, aLogo;
      attribute float aSeed;
      uniform float uFlow, uTime, uMorph, uSize, uForce, uAspect, uGlow;
      uniform vec2 uPointer;
      uniform vec3 uGreen, uNeon, uCyan, uFog;
      varying vec3 vColor;
      varying float vAlpha;

      // Curl of a trigonometric vector potential: a divergence-free, fluid-like flow.
      vec3 curl(vec3 p, float t) {
        vec3 a = vec3(sin(p.z + t) + cos(p.y - t * .7), sin(p.x + t * .8) + cos(p.z + t * .5), sin(p.y - t * .6) + cos(p.x + t));
        p = p.yzx * 2.1;
        vec3 b = vec3(sin(p.z - t) + cos(p.y + t), sin(p.x + t) + cos(p.z - t), sin(p.y + t) + cos(p.x - t));
        return a + b * .35;
      }

      void main() {
        float m = clamp(uMorph, 0.0, 3.0);
        // each particle starts its journey at a slightly different moment
        float stage = min(floor(m), 2.0);
        float k = smoothstep(aSeed * .35, .65 + aSeed * .35, m - stage);
        vec3 from = stage < .5 ? position : stage < 1.5 ? aSphere : aTunnel;
        vec3 to = stage < .5 ? aSphere : stage < 1.5 ? aTunnel : aLogo;
        vec3 p = mix(from, to, k);
        float logoCalm = smoothstep(2.0, 3.0, m);
        p += curl(p * .55 + aSeed, uTime * .35 * uFlow) * mix(.16 * uFlow + sin(k * 3.14159) * .5, .06, logoCalm);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        // pointer or finger pushes particles away in screen space
        vec2 d = gl_Position.xy / gl_Position.w - uPointer;
        d.x *= uAspect;
        float push = (1.0 - smoothstep(0.0, .34, length(d))) * uForce;
        vec2 dir = normalize(d + .0001);
        dir.x /= uAspect;
        gl_Position.xy += dir * push * .16 * gl_Position.w;

        float depth = -mv.z;
        float fog = smoothstep(7.0, 34.0, depth);
        vec3 c = mix(uGreen, uNeon, step(.62, aSeed));
        c = mix(c, uCyan, step(.86, aSeed));
        vColor = mix(c, uFog, fog) + push * .5;
        vAlpha = (.5 + .5 * fract(aSeed * 17.0)) * (1.0 - fog * .55) * smoothstep(.4, 2.5, depth) * uGlow;
        gl_PointSize = min(uSize * (.6 + fract(aSeed * 7.0)) * (11.0 / max(depth, .5)), 40.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.0;
        if (d > 1.0) discard;
        gl_FragColor = vec4(vColor, pow(1.0 - d, 1.6) * vAlpha);
      }`,
  });
  const particles = new THREE.Points(geometry, material);
  particles.frustumCulled = false;
  scene.add(particles);

  /* ----- Soft sprites: core, fog and the fake bloom for the low tier ----- */
  function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, 'rgba(255,255,255,.65)');
    grad.addColorStop(0.45, 'rgba(255,255,255,.16)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  const glow = glowTexture();
  function sprite(hex, scale, opacity, x = 0, y = 0, z = 0) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: hex, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(scale);
    s.position.set(x, y, z);
    scene.add(s);
    return s;
  }
  sprite(CONFIG.colors.fog, 38, 0.35, -9, -2, -12);
  sprite(CONFIG.colors.fog, 32, 0.3, 11, 3, -9);
  sprite(CONFIG.colors.fog, 30, 0.25, 2, -4, 11);
  const core = sprite('#d9ffe9', 2.2, 1);
  const halo = sprite(CONFIG.colors.green, 6, 0.4);

  /* ----- Floating jellyfish ----- */
  const jelly = new THREE.Group();
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color(CONFIG.colors.cyan) } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 n; varying vec3 v; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); n = normalMatrix * normal; v = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uColor; varying vec3 n; varying vec3 v; void main(){ float rim = 1. - abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(uColor, .12 + pow(rim, 2.) * .85); }',
    }),
  );
  jelly.add(bell);
  const tentacleMaterial = new THREE.LineBasicMaterial({ color: CONFIG.colors.green, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const tentacles = Array.from({ length: 7 }, (_, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 3), 3));
    const line = new THREE.Line(g, tentacleMaterial);
    line.userData.angle = i / 7 * Math.PI * 2;
    line.frustumCulled = false;
    jelly.add(line);
    return line;
  });
  scene.add(jelly);
  function animateJelly(t) {
    jelly.position.set(1.65 + Math.sin(t * 0.4) * 0.25, 0.9 + Math.sin(t * 0.9) * 0.3, 1.2);
    bell.scale.set(1 + Math.sin(t * 2) * 0.07, 1 - Math.sin(t * 2) * 0.1, 1 + Math.sin(t * 2) * 0.07);
    for (const line of tentacles) {
      const p = line.geometry.attributes.position, a = line.userData.angle;
      for (let j = 0; j < 18; j++) {
        const k = j / 17, wave = Math.sin(t * 2.4 - k * 6 + a) * 0.12 * k;
        p.setXYZ(j, Math.cos(a) * (0.26 - k * 0.1) + wave, -0.05 - k * 0.95, Math.sin(a) * (0.26 - k * 0.1) + wave);
      }
      p.needsUpdate = true;
    }
  }

  /* ----- Post processing ----- */
  let composer = null, bloom = null, aberration = null;
  function buildComposer() {
    if (composer) { composer.passes.forEach((p) => p.dispose?.()); composer.dispose(); }
    composer = bloom = aberration = null;
    if (!tier.bloom) return;
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), tier.bloom, 0.5, 0.25);
    composer.addPass(bloom);
    if (fine && !reduced) {
      aberration = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, uAmount: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: 'uniform sampler2D tDiffuse; uniform float uAmount; varying vec2 vUv; void main(){ vec2 o = (vUv - .5) * uAmount; gl_FragColor = vec4(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b, 1.); }',
      });
      composer.addPass(aberration);
    }
  }

  /* ----- Sizing: camera pulls back on narrow screens so the scene fits ----- */
  let width = 0, height = 0, distanceScale = 1;
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    // a new tab can run this while the window has no size yet: wait, the loop retries
    if (!w || !h) return;
    width = w;
    height = h;
    // phones: fewer pixels to shade keeps the frame rate up
    const ratio = Math.min(devicePixelRatio || 1, tier.ratio, touch ? 1.25 : tier.ratio);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    distanceScale = Math.max(1, Math.pow(1.1 / camera.aspect, 0.75));
    uniforms.uAspect.value = camera.aspect;
    uniforms.uSize.value = ratio * Math.max(0.7, Math.min(height / 850, 1.5)) * tier.size;
    if (composer) {
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
    }
    camera.updateProjectionMatrix();
    if (reduced) draw(0);
  }
  function applyTier(name) {
    tierName = name;
    tier = CONFIG.tiers[name];
    geometry.setDrawRange(0, Math.min(COUNT, tier.count));
    root.dataset.tier = name;
    buildComposer();
    resize();
  }

  /* ----- Input ----- */
  const pointer = { x: 0, y: 0, force: 0, active: false };
  const tilt = { x: 0, y: 0 };
  function point(x, y) {
    pointer.x = x / width * 2 - 1;
    pointer.y = 1 - y / height * 2;
    pointer.active = true;
  }
  if (!reduced) {
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') point(e.clientX, e.clientY); });
    document.documentElement.addEventListener('mouseleave', () => { pointer.active = false; });
    // touch events keep firing while the page scrolls, pointer events do not
    const onTouch = (e) => point(e.touches[0].clientX, e.touches[0].clientY);
    addEventListener('touchstart', onTouch, { passive: true });
    addEventListener('touchmove', onTouch, { passive: true });
    addEventListener('touchend', () => { pointer.active = false; }, { passive: true });
    addEventListener('touchcancel', () => { pointer.active = false; }, { passive: true });
  }

  /* Gyroscope parallax. iOS needs a permission prompt from a tap. */
  const motionBtn = document.getElementById('motion');
  if (touch && !reduced && 'DeviceOrientationEvent' in window && isSecureContext) {
    motionBtn.hidden = false;
    let base = null;
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    const onTilt = (e) => {
      if (e.beta === null || e.gamma === null) return;
      base ??= { beta: e.beta, gamma: e.gamma };
      const angle = screen.orientation?.angle ?? window.orientation ?? 0;
      let x = (e.gamma - base.gamma) / 18, y = (e.beta - base.beta) / 18;
      if (angle === 90) [x, y] = [y, -x];
      else if (angle === 270 || angle === -90) [x, y] = [-y, x];
      tilt.x = clamp(x);
      tilt.y = clamp(y);
    };
    addEventListener('orientationchange', () => { base = null; });
    motionBtn.addEventListener('click', async () => {
      try {
        if (typeof DeviceOrientationEvent.requestPermission === 'function' &&
            await DeviceOrientationEvent.requestPermission() !== 'granted') {
          motionBtn.textContent = 'Motion blocked';
          return;
        }
        addEventListener('deviceorientation', onTilt);
        motionBtn.hidden = true;
      } catch {
        motionBtn.textContent = 'Motion unavailable';
      }
    });
  }

  /* ----- Scroll: morph value 0..3, one step per section ----- */
  const steps = [0, 0, 0];
  let morphTarget = 0, lenis = null;
  try {
    const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
    gsap.registerPlugin(ScrollTrigger);
    ['services', 'work', 'contact'].forEach((id, i) => {
      ScrollTrigger.create({
        trigger: '#' + id, start: 'top bottom', end: 'top top',
        onUpdate: (self) => { steps[i] = self.progress; morphTarget = steps[0] + steps[1] + steps[2]; },
        onRefresh: (self) => { steps[i] = self.progress; morphTarget = steps[0] + steps[1] + steps[2]; },
      });
    });
    if (fine && !reduced) {
      try {
        const { default: Lenis } = await import('lenis');
        lenis = window.lenis = new Lenis({ lerp: 0.1 });
        lenis.on('scroll', ScrollTrigger.update);
        const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf); };
        requestAnimationFrame(raf);
      } catch (error) { console.warn('Smooth scroll unavailable.', error); }
    }
    ScrollTrigger.refresh();
    // opening project details changes page height
    document.addEventListener('toggle', () => ScrollTrigger.refresh(), true);
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
  } catch (error) {
    console.warn('ScrollTrigger unavailable, using plain scroll position.', error);
    addEventListener('scroll', () => { morphTarget = Math.min(3, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight) * 3); }, { passive: true });
  }
  window.setProgress(90);

  /* ----- Camera flight: one key per section ----- */
  const keys = [
    { angle: 0,    lift: 0.5, radius: 12.5, glow: 1 },
    { angle: 0.9,  lift: 2.2, radius: 11,   glow: 0.8 },
    { angle: 0,    lift: 0,   radius: 8,    glow: 0.5 },
    { angle: 0,    lift: 0,   radius: 14,   glow: 1 },
  ];
  let morph = 0, camX = 0, camY = 0, previousMorph = 0, shift = 0;
  const mix = (a, b, t) => a + (b - a) * t;

  function draw(dt) {
    const time = uniforms.uTime.value;
    const ease = (speed) => dt ? 1 - Math.exp(-dt * speed) : 1;
    morph = reduced ? 0 : mix(morph, morphTarget, ease(touch ? 10 : 5));
    uniforms.uMorph.value = morph;

    const i = Math.min(2, Math.floor(morph)), t = THREE.MathUtils.smoothstep(morph - i, 0, 1);
    const a = keys[i], b = keys[i + 1];
    const angle = mix(a.angle, b.angle, t) + Math.sin(time * (touch ? 0.25 : 0.1)) * (touch ? 0.14 : 0.06);
    const radius = mix(a.radius, b.radius, t) * distanceScale;
    const power = mix(a.glow, b.glow, t);

    camX = mix(camX, touch ? tilt.x * 1.6 : pointer.active ? pointer.x : 0, ease(touch ? 8 : 3));
    camY = mix(camY, touch ? -tilt.y * 1.6 : pointer.active ? pointer.y : 0, ease(touch ? 8 : 3));
    camera.position.set(Math.sin(angle) * radius + camX * 1.1, mix(a.lift, b.lift, t) + camY * 0.7, Math.cos(angle) * radius);
    // aim below the core in the hero, so it sits above the headline
    const heroAim = -2 * (1 - THREE.MathUtils.smoothstep(morph, 0, 1));
    const logoAim = width < 1024 ? -3.4 * THREE.MathUtils.smoothstep(morph, 2, 3) : 0;
    camera.lookAt(0, (heroAim + logoAim) * distanceScale, 0);

    // on wide screens, slide the final logo left so it sits beside the contact card
    shift = width >= 1024 ? THREE.MathUtils.smoothstep(morph, 2, 3) * 0.21 : 0;
    if (shift) camera.setViewOffset(width, height, width * shift, 0, width, height);
    else camera.clearViewOffset();

    const pulse = 1 + Math.sin(time * 1.6) * 0.1;
    // the core dims where it would sit behind text
    const dim = 1 - THREE.MathUtils.smoothstep(morph, 0.2, 3) * 0.8;
    core.scale.setScalar(2.2 * pulse * (0.4 + dim * 0.6));
    core.material.opacity = dim;
    halo.scale.setScalar((tier.bloom ? 6 : 9) * pulse);
    halo.material.opacity = (tier.bloom ? 0.35 : 0.55) * dim;
    uniforms.uGlow.value = (0.45 + power * 0.55) * tier.alpha;
    if (bloom) bloom.strength = tier.bloom * power * (0.95 + Math.sin(time * 1.6) * 0.05);
    animateJelly(time);
    jelly.visible = morph < 2.6;

    pointer.force = mix(pointer.force, pointer.active ? 1 : 0, ease(touch ? 12 : 6));
    uniforms.uForce.value = pointer.force;
    uniforms.uPointer.value.set(pointer.x, pointer.y);

    if (aberration) {
      const speed = Math.abs(morphTarget - morph) + Math.abs(morph - previousMorph) * 8;
      aberration.uniforms.uAmount.value = mix(aberration.uniforms.uAmount.value, Math.min(speed * 0.012, 0.014), ease(8));
    }
    previousMorph = morph;
    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  /* ----- Blank-canvas check: read real pixels, whatever the cause ----- */
  let nextCheck = 0, blankChecks = 0, checksDone = 0, pixels = null;
  function checkCanvas(now) {
    if (!nextCheck) nextCheck = now + 800; // let the first frames settle
    if (now < nextCheck) return;
    // check every second at start, when failures happen, then every 3 s
    nextCheck = now + (checksDone++ < 8 ? 1000 : 3000);
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (!w || !h) return;
    if (!pixels || pixels.length !== w * h * 4) pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels); // valid right after a render
    let lit = 0;
    for (let i = 0; i < pixels.length; i += 32) if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 90) lit++;
    blankChecks = lit < 15 ? blankChecks + 1 : 0;
    if (blankChecks < 2) return;
    console.warn('Blank canvas detected', { version: SCENE_VERSION, tier: tierName, lit, w, h, morph, morphTarget, aspect: camera.aspect, camera: camera.position.toArray(), lost: gl.isContextLost() });
    if (!recover('blank canvas')) root.classList.add('no-webgl');
    blankChecks = 0;
  }

  /* ----- Loop with pause and FPS-based step down ----- */
  let frame = 0, last = 0, onScreen = true, sample = null, framesDrawn = 0;
  function loop(now) {
    frame = requestAnimationFrame(loop);
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize(); // also catches missed resize events
    if (!width || !height) return;
    const dt = Math.min((now - last) / 1000 || 0.016, 0.1);
    last = now;
    uniforms.uTime.value += dt;
    try {
      draw(dt);
      framesDrawn++;
      checkCanvas(now);
    } catch (error) {
      console.warn('Render failed, showing static backdrop.', error);
      cancelAnimationFrame(frame);
      frame = 0;
      root.classList.add('no-webgl');
      recover('render error: ' + error.message);
      return;
    }
    if (sample) {
      sample.start ??= now;
      sample.frames++;
      const elapsed = now - sample.start;
      if (elapsed >= 3000) {
        const fps = (sample.frames - 1) / elapsed * 1000;
        sample = null;
        if (fps < 45 && tierName !== 'low') {
          applyTier(tierName === 'high' ? 'medium' : 'low');
          sample = { frames: 0 }; // check the lighter tier too
        }
      }
    }
  }
  function sync() {
    const run = !reduced && onScreen && !document.hidden;
    if (run && !frame) {
      last = performance.now();
      if (sample) sample = { frames: 0 };
      frame = requestAnimationFrame(loop);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  applyTier(tierName);
  new ResizeObserver(() => { if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize(); }).observe(canvas);
  addEventListener('orientationchange', () => setTimeout(resize, 250));
  addEventListener('resize', resize);
  addEventListener('pageshow', resize);
  document.addEventListener('visibilitychange', sync);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // allows the browser to restore the context
    onScreen = false;
    sync();
    root.classList.add('no-webgl');
    // the browser did not give the GPU context back in time: reload, like a manual refresh
    setTimeout(() => { if (root.classList.contains('no-webgl') && !document.hidden) recover('webgl context lost'); }, 2500);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    onScreen = true;
    root.classList.remove('no-webgl');
    sync();
  });

  uniforms.uTime.value = 4;
  draw(0);
  root.classList.remove('no-webgl');
  const beginSampling = () => { if (!reduced && !locked) sample = { frames: 0 }; };
  if (document.getElementById('loader').classList.contains('done')) beginSampling();
  else addEventListener('loaded', beginSampling, { once: true });
  sync();
  // Watchdog: if the page is visible but no frame was drawn since the last check,
  // restart the loop. After several failed restarts, show the static backdrop.
  let lastCount = -1, stalls = 0;
  setInterval(() => {
    if (reduced || document.hidden || !width || !height) return; // nothing to draw yet
    if (framesDrawn !== lastCount) { lastCount = framesDrawn; stalls = 0; return; }
    stalls++;
    console.warn(`Scene stalled (${stalls}), restarting.`);
    cancelAnimationFrame(frame);
    frame = 0;
    onScreen = true;
    sync();
    if (stalls >= 4) {
      root.classList.add('no-webgl');
      recover('render loop stalled');
    }
  }, 1500);
  window.setProgress(100);
}

start().catch(fail);
