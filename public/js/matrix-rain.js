const LOGO_URL = new URL('../img/kali-dragon.png', import.meta.url).href;
const FRAME_MS = 1000 / 30;
const COLORS = ['#00ff88', '#00e5ff', '#d8fff4']; // green, cyan, head

function init() {
  if (document.querySelector('.cyber-bg')) return; // never add twice

  const root = document.createElement('div');
  root.className = 'cyber-bg';
  root.setAttribute('aria-hidden', 'true');

  const logo = new Image();
  logo.className = 'cyber-bg__logo';
  logo.alt = '';
  logo.onerror = () => {
    console.warn('Kali logo not found:', LOGO_URL);
    logo.remove();
  };
  logo.src = LOGO_URL;

  const canvas = document.createElement('canvas');
  canvas.className = 'cyber-bg__rain';
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  root.append(logo, canvas); // logo first, so rain is drawn above it
  document.body.prepend(root);
  document.documentElement.classList.add('has-cyber-bg');

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0, height = 0, dpr = 1, cell = 18;
  let drops = [], sprites = [];
  let raf = 0, last = 0;

  const rand = (min, max) => min + Math.random() * (max - min);
  const bit = () => (Math.random() < 0.5 ? 0 : 1);

  // Glow is expensive, so draw each glyph once and reuse it.
  function makeSprite(char, color) {
    const s = document.createElement('canvas');
    const size = cell * 2;
    s.width = s.height = Math.ceil(size * dpr);
    const c = s.getContext('2d');
    c.scale(dpr, dpr);
    c.font = `${cell - 3}px ui-monospace, Consolas, monospace`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.shadowColor = color;
    c.shadowBlur = 6 * dpr;
    c.fillText(char, size / 2, size / 2);
    return s;
  }

  function makeDrop(x, initial) {
    const length = Math.floor(rand(14, 36));
    return {
      x,
      y: initial ? rand(-height, height) : rand(-height * 0.6, 0),
      speed: rand(45, 170), // pixels per second
      color: Math.random() < 0.75 ? 0 : 1,
      alpha: rand(0.35, 1),
      bits: Array.from({ length }, bit),
      shade: Array.from({ length }, () => rand(0.5, 1)),
    };
  }

  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    if (!w || !h || (w === width && h === height && ratio === dpr)) return;
    width = w;
    height = h;
    dpr = ratio;
    cell = w < 700 ? 16 : 14; // smaller = denser

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    sprites = COLORS.map((color) => [makeSprite('0', color), makeSprite('1', color)]);
    // Two streams per column so almost the whole screen is covered
    drops = Array.from({ length: Math.ceil(w / cell) * 2 },
      (_, i) => makeDrop(Math.floor(i / 2) * cell + cell / 2, true));
    draw(0);
  }

  function draw(dt) {
    ctx.clearRect(0, 0, width, height); // stays transparent over the logo
    for (let i = 0; i < drops.length; i++) {
      let d = drops[i];
      d.y += d.speed * dt;
      if (d.y - d.bits.length * cell > height) d = drops[i] = makeDrop(d.x, false);

      for (let j = 0; j < d.bits.length; j++) {
        const y = d.y - j * cell;
        if (y < -cell || y > height + cell) continue;
        // About 2 flips per digit per second: 0 -> 1 or 1 -> 0
        if (Math.random() < dt * 2) d.bits[j] ^= 1;
        ctx.globalAlpha = d.alpha * d.shade[j] * (1 - j / d.bits.length);
        ctx.drawImage(sprites[j === 0 ? 2 : d.color][d.bits[j]],
          d.x - cell / 2, y - cell, cell * 2, cell * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const elapsed = now - last;
    if (elapsed < FRAME_MS - 1) return;
    last = now;
    draw(Math.min(elapsed, 100) / 1000);
  }

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  function sync() {
    stop();
    if (document.hidden || reduced.matches) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  new ResizeObserver(resize).observe(root);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);

  resize();
  sync();
}

init();
