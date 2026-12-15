// leaves.js — #26POV. Procedural jungle foliage, after the open call poster:
// dense glossy leaves at the edges, a dark clearing in the middle. Green behind
// the hero; in the glitch colours, faded, behind the text and apply sections.
// Drawn once, as pixel art: rendered at 1/PIXEL size, snapped to the theme's
// palette with ordered dithering, then scaled up without smoothing.

(() => {
  // New layout every page load; fixed for the life of the page so resizes keep it.
  const SEED = (Math.random() * 2 ** 32) >>> 0;
  const SHAPES = 4;
  const PIXEL = 5;
  const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  // The poster's glitch colours, faded so the text on top stays readable. One
  // hue per section (see GLITCH_RAMPS), as a dark-to-light ramp like the
  // greens, so the dither still shows each leaf's shading and veins.
  const glitchTheme = ([c0, c1, c2, c3, c4]) => ({
    count: 280,
    opacity: 0.3,
    dither: 18,
    tones: [
      { dark: c0, base: c1, light: c2, vein: c4, veinWidth: 1 },
      { dark: c0, base: c2, light: c3, vein: c4, veinWidth: 1 },
      { dark: c1, base: c2, light: c3, vein: c4, veinWidth: 1 },
    ],
    palette: ['#050806', c0, c1, c2, c3, c4].map(hexRgb),
  });
  const THEMES = {
    jungle: {
      count: 630,
      opacity: 1,
      dither: 18,
      tones: [
        { dark: '#070d08', base: '#0f1a12', light: '#1f3324', vein: 'rgba(90,130,90,0.25)' },
        { dark: '#0c160e', base: '#1f3a22', light: '#2f5530', vein: 'rgba(130,180,120,0.3)' },
        { dark: '#122214', base: '#2a4d2c', light: '#3d6b3a', vein: 'rgba(170,215,150,0.35)' },
      ],
      palette: [
        '#050806', '#070d08', '#0f1a12', '#1f3324', '#1f3a22',
        '#2a4d2c', '#2f5530', '#3d6b3a', '#5a8a50', '#8fbf78',
      ].map(hexRgb),
    },
  };
  // Glitch hue ramps; each page load gives the sections a different pair.
  const GLITCH_RAMPS = [
    ['#0a1233', '#1a2d80', '#3b5bff', '#2de2e6', '#b8f6f7'], // blue
    ['#2a0620', '#7a1260', '#ff2bd6', '#ff8fb0', '#ffd1e0'], // pink
    ['#160a33', '#4a2a99', '#8a5cff', '#c9b3ff', '#ece3ff'], // violet
    ['#2a0608', '#7a1420', '#ff3b5c', '#ff8a7a', '#ffd6cc'], // red
    ['#0f1a05', '#3d5c0f', '#8fcc1f', '#c8ff3d', '#efffc2'], // lime
    ['#04201f', '#0c5c58', '#17b3a8', '#2de2e6', '#c2fbf6'], // teal
  ];

  // 4x4 Bayer matrix, centred on 0.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);

  const style = document.createElement('style');
  style.textContent = `
    .has-leaves { overflow: hidden; position: relative; }
    .has-leaves > :not(canvas) { position: relative; }
    .has-leaves > canvas.leaves {
      height: 100%;
      image-rendering: pixelated;
      inset: 0;
      pointer-events: none;
      position: absolute;
      width: 100%;
    }
  `;
  document.head.appendChild(style);

  // Deterministic PRNG (mulberry32) so the layout never jumps on resize.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function smoothstep(a, b, x) {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  // Shape params per sprite variant: width ratio, tip sharpness, serration.
  const shapeRand = rng(SEED * 7);
  const shapes = Array.from({ length: SHAPES }, (_, i) => ({
    width: 0.28 + shapeRand() * 0.16,
    taper: 0.7 + shapeRand() * 0.8,
    teeth: i % 2 ? 0 : 14 + Math.floor(shapeRand() * 10),
    veins: 5 + Math.floor(shapeRand() * 4),
    bend: (shapeRand() - 0.5) * 0.12,
  }));

  // Leaf outline along the x-axis, base at 0, tip at len.
  function leafPath(c, len, s) {
    const steps = 48;
    const half = len * s.width * 0.5;
    const edge = (u) => {
      const body = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), s.taper) * (1 - 0.25 * u);
      const tooth = s.teeth ? 1 - 0.08 * ((u * s.teeth) % 1) : 1;
      return half * body * tooth;
    };
    const midY = (u) => Math.sin(Math.PI * u) * s.bend * len;
    c.beginPath();
    c.moveTo(0, 0);
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      c.lineTo(u * len, midY(u) - edge(u));
    }
    for (let i = steps - 1; i >= 0; i--) {
      const u = i / steps;
      c.lineTo(u * len, midY(u) + edge(u));
    }
    c.closePath();
    return midY;
  }

  // Pre-render each shape x tone to an offscreen canvas, sized for the current scale.
  function makeSprite(len, s, tone) {
    const w = Math.ceil(len);
    const h = Math.ceil(len * (s.width + Math.abs(s.bend) * 2) + 4);
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const c = off.getContext('2d');
    c.translate(0, h / 2);
    const midY = leafPath(c, len, s);
    const fill = c.createLinearGradient(0, -h / 2, 0, h / 2);
    fill.addColorStop(0, tone.light);
    fill.addColorStop(0.45, tone.base);
    fill.addColorStop(1, tone.dark);
    c.fillStyle = fill;
    c.fill();
    c.save();
    c.clip();
    // Glossy highlight.
    const gloss = c.createRadialGradient(len * 0.4, -h * 0.15, 0, len * 0.4, -h * 0.15, len * 0.35);
    gloss.addColorStop(0, 'rgba(200,240,190,0.18)');
    gloss.addColorStop(1, 'rgba(200,240,190,0)');
    c.fillStyle = gloss;
    c.fillRect(0, -h / 2, w, h);
    // Midrib and side veins.
    c.strokeStyle = tone.vein;
    c.lineCap = 'round';
    c.lineWidth = Math.max(1, len * 0.012);
    c.beginPath();
    c.moveTo(0, 0);
    for (let i = 1; i <= 20; i++) c.lineTo((i / 20) * len * 0.97, midY(i / 20));
    c.stroke();
    c.lineWidth = Math.max(tone.veinWidth || 0.5, len * 0.006);
    for (let i = 1; i <= s.veins; i++) {
      const u = i / (s.veins + 1);
      const x = u * len * 0.9;
      const y = midY(u);
      const reach = len * s.width * 0.5 * (1 - u * 0.5);
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + reach * 0.4, y - reach * 0.5, x + reach * 0.8, y - reach);
      c.moveTo(x, y);
      c.quadraticCurveTo(x + reach * 0.4, y + reach * 0.5, x + reach * 0.8, y + reach);
      c.stroke();
    }
    c.restore();
    return off;
  }

  // sizeEl sets the leaf size, so short sections can match the hero's leaves.
  function foliage(el, { count, opacity, dither, tones, palette, pixel = PIXEL }, seed, sizeEl = el) {
    el.classList.add('has-leaves');
    const canvas = document.createElement('canvas');
    canvas.className = 'leaves';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.opacity = opacity;
    el.insertBefore(canvas, el.firstChild);
    const ctx = canvas.getContext('2d');

    // Layout in normalised coords: rejection-sample so density rises toward the edges.
    const layoutRand = rng(seed);
    const leaves = [];
    while (leaves.length < count) {
      const x = -0.08 + layoutRand() * 1.16;
      const y = -0.1 + layoutRand() * 1.2;
      const d = Math.hypot((x - 0.5) / 0.5, (y - 0.5) / 0.5);
      const edge = smoothstep(0.45, 1.05, d);
      if (layoutRand() > 0.04 + edge) continue;
      const depth = layoutRand();
      leaves.push({
        x,
        y,
        depth,
        tone: Math.min(tones.length - 1, Math.floor((depth * 2.2 + edge * 0.8) / 3 * tones.length)),
        shape: Math.floor(layoutRand() * SHAPES),
        size: 0.6 + layoutRand() * 0.7 + depth * 0.3,
        // Point roughly toward the clearing, like foliage parted around the eyes.
        angle: Math.atan2(0.5 - y, 0.5 - x) + (layoutRand() - 0.5) * 2,
        flip: layoutRand() < 0.5 ? -1 : 1,
        alpha: 0.35 + 0.65 * edge,
      });
    }
    leaves.sort((a, b) => a.depth - b.depth);

    let sprites = [];
    let width = 0;
    let height = 0;
    let baseLen = 0;
    let spriteScale = 0;

    // Snap every pixel to the nearest palette colour, nudged by the Bayer
    // matrix so gradients become dither patterns instead of bands.
    function quantize() {
      const image = ctx.getImageData(0, 0, width, height);
      const px = image.data;
      for (let i = 0; i < px.length; i += 4) {
        const p = i / 4;
        const n = BAYER[((p / width) % 4 | 0) * 4 + (p % width) % 4] * dither;
        let best = palette[0];
        let bestDist = Infinity;
        for (const c of palette) {
          const d = (px[i] + n - c[0]) ** 2 + (px[i + 1] + n - c[1]) ** 2 + (px[i + 2] + n - c[2]) ** 2;
          if (d < bestDist) { bestDist = d; best = c; }
        }
        px[i] = best[0];
        px[i + 1] = best[1];
        px[i + 2] = best[2];
        px[i + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
    }

    // All sizes below are in art pixels (1 art pixel = pixel screen pixels).
    function draw() {
      width = Math.max(1, Math.ceil(el.clientWidth / pixel));
      height = Math.max(1, Math.ceil(el.clientHeight / pixel));
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingEnabled = false;
      baseLen = Math.min(170, Math.max(70, Math.min(sizeEl.clientWidth, sizeEl.clientHeight * 1.4) * 0.13)) / pixel;
      // Sprites drawn at the largest on-screen size; only rebuild when the scale changes.
      const scale = Math.ceil(baseLen * 1.6 / 4) * 4;
      if (scale !== spriteScale) {
        spriteScale = scale;
        sprites = shapes.map((s) => tones.map((tone) => makeSprite(scale, s, tone)));
      }

      ctx.fillStyle = '#050806';
      ctx.fillRect(0, 0, width, height);
      for (const leaf of leaves) {
        const img = sprites[leaf.shape][leaf.tone];
        const k = (baseLen * leaf.size) / spriteScale;
        ctx.save();
        ctx.globalAlpha = leaf.alpha;
        ctx.translate(leaf.x * width, leaf.y * height);
        ctx.rotate(leaf.angle);
        ctx.scale(k, k * leaf.flip);
        ctx.drawImage(img, 0, -img.height / 2);
        ctx.restore();
      }
      // Darken the clearing behind the centred text.
      const r = Math.max(width, height) * 0.5;
      const shade = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, r);
      shade.addColorStop(0, 'rgba(5,8,6,0.7)');
      shade.addColorStop(0.55, 'rgba(5,8,6,0.35)');
      shade.addColorStop(1, 'rgba(5,8,6,0)');
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(1, height / Math.max(width, height) * 1.2);
      ctx.translate(-width / 2, -height / 2);
      ctx.fillStyle = shade;
      ctx.fillRect(-width, -height, width * 3, height * 3);
      ctx.restore();
      quantize();
    }

    new ResizeObserver(draw).observe(el);
  }

  const hero = document.querySelector('.hero');
  if (hero) foliage(hero, THEMES.jungle, SEED);
  // Finer leaves in the small host frame, picking up the portrait's teal rim.
  const host = document.querySelector('.host-card');
  if (host) {
    const mint = { dark: '#08362a', base: '#136447', light: '#2b9667', vein: '#65cc99' };
    foliage(host, {
      ...THEMES.jungle,
      count: 192,
      pixel: 3,
      tones: [...THEMES.jungle.tones, mint],
      palette: [...THEMES.jungle.palette, ...Object.values(mint).map(hexRgb)],
    }, SEED + 101);
  }
  // Shuffle the ramps so neighbouring sections never share a hue.
  const rampRand = rng(SEED * 13);
  const ramps = GLITCH_RAMPS
    .map((ramp) => [rampRand(), ramp])
    .sort((a, b) => a[0] - b[0])
    .map(([, ramp]) => ramp);
  // data-leaf-density on a section multiplies its leaf count (tall sections
  // need more to look as full as the short ones).
  document.querySelectorAll('.section, .apply').forEach((el, i) => {
    const theme = glitchTheme(ramps[i % ramps.length]);
    theme.count = Math.round(theme.count * (Number(el.dataset.leafDensity) || 1));
    foliage(el, theme, SEED + i + 1, hero || el);
  });

  // The eyes, redrawn on a finer pixel grid than the leaves with a light
  // ordered dither: enough levels per channel that skin tones survive.
  const EYE_PIXEL = 3;
  const EYE_LEVELS = 10;
  function pixelate(img) {
    const canvas = document.createElement('canvas');
    canvas.className = img.className;
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let drawnWidth = 0;
    function draw() {
      const w = Math.max(1, Math.round(canvas.clientWidth / EYE_PIXEL));
      const h = Math.max(1, Math.round(w * img.naturalHeight / img.naturalWidth));
      if (w === drawnWidth) return;
      drawnWidth = w;
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(img, 0, 0, w, h);
      const image = ctx.getImageData(0, 0, w, h);
      const px = image.data;
      const step = 255 / (EYE_LEVELS - 1);
      for (let i = 0; i < px.length; i += 4) {
        const p = i / 4;
        const n = BAYER[(Math.floor(p / w) % 4) * 4 + (p % w) % 4] * step;
        for (let k = 0; k < 3; k += 1) {
          px[i + k] = Math.round((px[i + k] + n) / step) * step;
        }
      }
      ctx.putImageData(image, 0, 0);
    }
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    img.replaceWith(canvas);
    new ResizeObserver(draw).observe(canvas);
  }
  const eyes = document.querySelector('img.hero-eyes');
  if (eyes) {
    if (eyes.complete && eyes.naturalWidth) pixelate(eyes);
    else eyes.addEventListener('load', () => pixelate(eyes), { once: true });
  }
})();
