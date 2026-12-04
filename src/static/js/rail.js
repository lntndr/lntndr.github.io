// The rail condenses as the page scrolls, on wide screens; without this script it simply stays as it is.
// The movement follows the scroll position, so nothing jumps:
// 1. The menu and the footer (the block) rise with the page and cover the name from below.
// 2. Then the block pushes the circle, which shrinks and moves left while the initials fade in beside it.
// 3. Once the circle is small, the block stops just below the pair and fades out where it is.
// From then on the menu never moves: it fades back in, in the same place, when the reader scrolls up a little,
// points at the rail or tabs into it, and fades out again when they scroll on.
// 4. Once the block has stopped, the rail's cream turns into the page ground over the next stretch of scroll;
//    while the menu is shown, the cream comes back.
// When the full rail does not fit the window (a short window, large text), the rail scrolls with the page instead.
// With reduced motion there is no gradual movement: the rail is either full or condensed, the menu shown or not.
const page = document.querySelector('.with-rail');
const rail = document.querySelector('[data-rail]');
const head = rail?.querySelector('.rail__head');
const orbit = rail?.querySelector('.orbit');
const name = rail?.querySelector('.rail__spine');
const initials = rail?.querySelector('.rail__initials');
const nav = rail?.querySelector('.rail__nav');
const footer = document.querySelector('.colophon');
const wide = matchMedia('(width > 40rem)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const SMALL = 3; // rem: the circle once condensed
const PAIR_GAP = 0.75; // rem: between the small circle and the initials
const GAP = 1; // rem: between the block and whatever is above it
const FADE = 15; // rem of scroll over which the condensed rail takes the page ground
const TURN = 1; // rem of scroll in one direction that shows or hides the menu

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const VARS = ['--block-lift', '--name-cut', '--orbit-shift', '--orbit-scale', '--initials-opacity', '--band-fade',
  '--initials-top', '--initials-left'];

if (page && head && orbit && name && initials && nav && footer) {
  let m = null; // measurements of the full rail, in viewport pixels
  let lastY = scrollY;
  let travel = 0; // scroll in the current direction, negative upwards
  let called = false; // the reader scrolled up to call the menu back
  let pointing = false;
  let focused = false;
  let easing = 0;
  let frame = 0;

  const set = (values) => { for (const [key, value] of Object.entries(values)) page.style.setProperty(key, value); };
  const clear = () => {
    for (const key of VARS) page.style.removeProperty(key);
    page.removeAttribute('data-rail-tall');
    page.removeAttribute('data-rail-hidden');
  };

  const measure = () => {
    clear();
    m = null;
    if (!wide.matches) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const gap = GAP * rem;
    const navBox = nav.getBoundingClientRect();
    const footerBox = footer.getBoundingClientRect();
    // The full rail must fit the window, with the menu clear of the footer laid over it; otherwise it scrolls.
    if (rail.scrollHeight > rail.clientHeight || navBox.bottom + gap > footerBox.top) {
      page.setAttribute('data-rail-tall', '');
      return;
    }
    const railBox = rail.getBoundingClientRect();
    const headBox = head.getBoundingClientRect();
    const orbitBox = orbit.getBoundingClientRect();
    const nameBox = name.getBoundingClientRect();
    const initialsBox = initials.getBoundingClientRect();
    const small = SMALL * rem;
    const pairWidth = small + PAIR_GAP * rem + initialsBox.width;
    const pairLeft = railBox.left + (railBox.width - pairWidth) / 2;
    const nameShown = nameBox.height > 0 && getComputedStyle(name).display !== 'none';

    m = {
      rem,
      gap,
      orbitTop: orbitBox.top,
      big: orbitBox.width,
      small,
      shift: pairLeft - orbitBox.left,
      nameTop: nameShown ? nameBox.top : orbitBox.bottom,
      nameBottom: nameShown ? nameBox.bottom : orbitBox.bottom,
      navTop: navBox.top,
    };
    // Where the block stops: one gap below the small circle; and the scroll at which it gets there.
    m.stop = Math.min(m.navTop, orbitBox.top + small + gap);
    m.end = m.navTop - m.stop;
    // Scroll at which the block reaches the name.
    m.touch = Math.min(m.end, Math.max(0, m.navTop - m.nameBottom - gap));
    m.fade = FADE * rem;
    // Progress at which the shrinking circle's right edge clears the initials: they fade in from there.
    // The edge is at left + shift * p + big - (big - small) * p.
    const initialsLeft = pairLeft + small + PAIR_GAP * rem;
    const edge = (p) => orbitBox.left + m.shift * p + m.big - (m.big - small) * p;
    m.clear = clamp((edge(0) - initialsLeft) / (edge(0) - edge(1)), 0, 0.95);

    set({
      '--initials-left': `${initialsLeft - headBox.left}px`,
      '--initials-top': `${orbitBox.top + small / 2 - initialsBox.height / 2 - headBox.top}px`,
    });
    update();
  };

  // The rail's cream comes and goes with the menu over a short transition, not at once.
  const ease = () => {
    if (reduced.matches) return;
    page.setAttribute('data-easing', '');
    clearTimeout(easing);
    easing = setTimeout(() => page.removeAttribute('data-easing'), 250);
  };

  const update = () => {
    frame = 0;
    if (!m) return;
    const y = Math.max(0, scrollY);
    const dy = y - lastY;
    lastY = y;

    // How far the block has risen; with reduced motion, either not at all or all the way.
    const rise = reduced.matches ? (y > m.touch ? m.end : 0) : Math.min(y, m.end);
    const blockTop = m.navTop - rise;
    const stopped = rise >= m.end;

    // Scrolling up by TURN calls the menu back; scrolling down by TURN sends it away.
    travel = dy < 0 ? Math.min(0, travel) + dy : dy > 0 ? Math.max(0, travel) + dy : travel;
    if (travel <= -TURN * m.rem) called = true;
    if (travel >= TURN * m.rem || !stopped) called = false;
    const shown = !stopped || called || pointing || focused;
    if (shown !== !page.hasAttribute('data-rail-hidden')) {
      page.toggleAttribute('data-rail-hidden', !shown);
      if (stopped) ease();
    }

    // The name: covered up to the gap above the block.
    const nameCut = clamp(m.nameBottom - (blockTop - m.gap), 0, m.nameBottom - m.nameTop);
    // The circle: its bottom edge stays one gap above the block, between its full and its small size.
    const bottom = clamp(blockTop - m.gap, m.orbitTop + m.small, m.orbitTop + m.big);
    const size = bottom - m.orbitTop;
    const progress = (m.big - size) / (m.big - m.small);

    set({
      '--block-lift': `${rise}px`,
      '--name-cut': `${nameCut}px`,
      '--orbit-shift': `${m.shift * progress}px`,
      '--orbit-scale': `${size / m.big}`,
      '--initials-opacity': `${clamp((progress - m.clear) / (1 - m.clear), 0, 1)}`,
      '--band-fade': `${shown ? 0 : 100 * clamp((y - m.end) / m.fade, 0, 1)}%`,
    });
  };

  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };

  // Pointing at the rail or the footer laid over it shows the menu; leaving both hides it.
  const point = (event) => {
    if (event.pointerType !== 'mouse') return;
    requestAnimationFrame(() => {
      pointing = rail.matches(':hover') || footer.matches(':hover');
      update();
    });
  };
  for (const part of [rail, footer]) {
    part.addEventListener('pointerenter', point);
    part.addEventListener('pointerleave', point);
  }

  // Focus anywhere in the menu or the footer shows the menu at once, so a focused link is never hidden.
  for (const part of [nav, footer]) {
    part.addEventListener('focusin', () => { focused = true; update(); });
    part.addEventListener('focusout', (event) => {
      if (nav.contains(event.relatedTarget) || footer.contains(event.relatedTarget)) return;
      focused = false;
      update();
    });
  }

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', measure);
  wide.addEventListener('change', measure);
  reduced.addEventListener('change', measure);
  document.fonts.ready.then(measure);
  measure();
}
