// Same motion as the original canvas, scaled to the size set by CSS.
const orbit = document.querySelector('[data-orbit]');
const still = matchMedia('(prefers-reduced-motion: reduce)');

if (orbit && !still.matches) {
  const canvas = orbit.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const trail = document.createElement('canvas');
  const trailCtx = trail.getContext('2d');
  const style = getComputedStyle(orbit);
  const blue = style.getPropertyValue('--color-orbit').trim();
  const white = style.getPropertyValue('--color-on-orbit').trim();
  let size = 0;
  let visible = true;
  let frame = 0;

  const resize = () => {
    size = orbit.clientWidth;
    const buffer = Math.round(size * devicePixelRatio);
    canvas.width = canvas.height = trail.width = trail.height = buffer;
  };

  const draw = () => {
    frame = requestAnimationFrame(draw);
    const scale = (size / 200) * devicePixelRatio;
    const now = new Date();
    const seconds = now.getSeconds() + now.getMilliseconds() / 1000;
    const base = (seconds / 60) * 2 * Math.PI;
    const phase = Math.sin((seconds * 2 * Math.PI) / 30) * 4;
    const point = (angle, shift = angle) => [Math.cos(angle) * 50 + 100, Math.sin(shift + phase) * 50 + 100];

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    trailCtx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, 200, 200);
    trailCtx.clearRect(0, 0, 200, 200);
    ctx.fillStyle = blue;
    ctx.beginPath();
    ctx.arc(100, 100, 100, 0, Math.PI * 2);
    ctx.fill();

    trailCtx.lineCap = 'round';
    for (let m = 1; m <= 7; m++) {
      let previous = point(base * m);
      for (let t = 1; t < 42; t++) {
        const fade = 1 - t / 42;
        const next = point(base * m - t * 0.006 * 2 * Math.PI);
        trailCtx.beginPath();
        trailCtx.moveTo(...previous);
        trailCtx.lineTo(...next);
        trailCtx.lineWidth = 2.5 * fade;
        trailCtx.strokeStyle = `rgba(255, 255, 255, ${fade * 0.8})`;
        trailCtx.stroke();
        previous = next;
      }
    }
    ctx.save();
    ctx.filter = 'blur(4px)';
    ctx.drawImage(trail, 0, 0, 200, 200);
    ctx.restore();

    ctx.fillStyle = white;
    for (let m = 1; m <= 7; m++) {
      ctx.beginPath();
      ctx.arc(...point(base * m), 6, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const sync = () => {
    cancelAnimationFrame(frame);
    if (visible && !document.hidden && !still.matches) draw();
  };

  new ResizeObserver(resize).observe(orbit);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(orbit);
  document.addEventListener('visibilitychange', sync);
  still.addEventListener('change', sync);
  resize();
  orbit.toggleAttribute('data-live', true);
}
