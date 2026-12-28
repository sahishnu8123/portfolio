javascript
const LOGO_URL = new URL('../assets/images/kali-dragon.png', import.meta.url).href;

const FPS = 30;
const FRAME_MS = 1000 / FPS;
const COLORS = ['#00ff88', '#00e5ff', '#d8fff4'];

function init() {
  if (document.querySelector('.cyber-bg')) return;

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

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  root.append(logo, canvas);
  document.body.prepend(root);
  document.documentElement.classList.add('has-cyber-bg');

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let cell = 16;
  let drops = [];
  let sprites = [];
  let raf = 0;
  let last = 0;
  let resizeObserver;

  const rand = (min, max) => min + Math.random() * (max - min);
  const bit = () => Math.random() < 0.5 ? 0 : 1;

  function makeSprite(char, color) {
    const size = cell * 2;
    const sprite = document.createElement('canvas');

    sprite.width = size;
    sprite.height = size;

    const sctx = sprite.getContext('2d');
    if (!sctx) return null;

    sctx.font = `${cell - 3}px ui-monospace, Consolas, monospace`;
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillStyle = color;
    sctx.shadowColor = color;
    sctx.shadowBlur = 4;
    sctx.fillText(char, size / 2, size / 2);

    return sprite;
  }

  function makeDrop(x, initial = false) {
    const length = Math.floor(rand(14, 30));

    return {
      x,
      y: initial ? rand(-height, height) : rand(-height * 0.5, 0),
      speed: rand(45, 130),
      color: Math.random() < 0.75 ? 0 : 1,
      alpha: rand(0.35, 0.9),
      bits: Array.from({ length }, bit),
      shade: Array.from({ length }, () => rand(0.5, 1))
    };
  }

  function resize() {
    const w = root.clientWidth;
    const h = root.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.25);

    if (!w || !h) return;
    if (w === width && h === height && ratio === dpr) return;

    width = w;
    height = h;
    dpr = ratio;

    // Fewer columns on smaller screens to reduce drawing work.
    cell = w < 700 ? 19 : 17;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    sprites = COLORS.map(color => [
      makeSprite('0', color),
      makeSprite('1', color)
    ]);

    if (sprites.some(pair => pair.some(sprite => !sprite))) {
      console.error('Matrix Rain sprite creation failed.');
      sprites = [];
      stop();
      return;
    }

    // One stream per column instead of two.
    drops = Array.from(
      { length: Math.ceil(w / cell) },
      (_, i) => makeDrop(i * cell + cell / 2, true)
    );

    draw(0);
  }

  function draw(dt) {
    if (!sprites.length || !canvas.width || !canvas.height) return;

    ctx.clearRect(0, 0, width, height);

    for (const drop of drops) {
      drop.y += drop.speed * dt;

      if (drop.y - drop.bits.length * cell > height) {
        Object.assign(drop, makeDrop(drop.x));
      }

      for (let j = 0; j < drop.bits.length; j++) {
        const y = drop.y - j * cell;

        if (y < -cell || y > height + cell) continue;

        // Randomly switch binary digits.
        if (Math.random() < dt * 2) {
          drop.bits[j] ^= 1;
        }

        const set = sprites[j === 0 ? 2 : drop.color];
        const sprite = set[drop.bits[j]];

        ctx.globalAlpha =
          drop.alpha * drop.shade[j] * (1 - j / drop.bits.length);

        ctx.drawImage(
          sprite,
          drop.x - cell / 2,
          y - cell,
          cell * 2,
          cell * 2
        );
      }
    }

    ctx.globalAlpha = 1;
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);

    const elapsed = now - last;
    if (elapsed < FRAME_MS) return;

    last = now;
    draw(Math.min(elapsed, 100) / 1000);
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function sync() {
    stop();

    if (document.hidden || reduced.matches || !sprites.length) return;

    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  resizeObserver = new ResizeObserver(() => {
    resize();
    sync();
  });

  resizeObserver.observe(root);

  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);

  resize();
  sync();
}

init();
