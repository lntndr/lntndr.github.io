// The rail condenses as the page scrolls, on wide screens; without this script it simply stays as it is.
// Every movement follows the scroll position, so nothing jumps:
// 1. The menu and the footer (the block) rise with the page and cover the name from below.
// 2. Then the block pushes the circle, which shrinks and moves left while the initials fade in beside it.
// 3. Then the block slips under the pair and is cut along a line just below it.
// Scrolling back up draws the menu, not the footer, out from under the pair, pixel for pixel; scrolling down puts it back.
// Focus on a hidden link brings it back with a short slide, for keyboard users.
// 4. Once the block has gone, the rail's cream turns into the page ground over the next stretch of scroll;
//    as the menu is drawn back out, the cream comes back with it.
// With reduced motion there is no gradual movement: the rail is either full or condensed.
const page = document.querySelector('.with-rail');
const rail = document.querySelector('[data-rail]');
const head = rail?.querySelector('.rail__head');
const orbit = rail?.querySelector('.orbit');
const name = rail?.querySelector('.rail__spine');
const initials = rail?.querySelector('.rail__initials');
const nav = rail?.querySelector('.rail__nav');
const footer = document.querySelector('.colophon');
const wide = matchMedia('(min-width: 40.0625rem)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const SMALL = 3; // rem: the circle once condensed
const PAIR_GAP = 0.75; // rem: between the small circle and the initials
const GAP = 1; // rem: between the block and whatever is above it
const FADE = 15; // rem of scroll over which the condensed rail takes the page ground

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const VARS = ['--nav-lift', '--nav-cut', '--colophon-lift', '--colophon-cut', '--name-cut',
  '--orbit-shift', '--orbit-scale', '--initials-opacity', '--band-fade', '--initials-top', '--initials-left'];

if (page && head && orbit && name && initials && nav && footer) {
  let m = null; // measurements of the full rail, in viewport pixels
  let lastY = scrollY;
  let shown = 0; // how much of the menu has been drawn back out from under the pair
  let focused = null;
  let easing = 0;
  let frame = 0;

  const set = (values) => { for (const [key, value] of Object.entries(values)) page.style.setProperty(key, value); };
  const clear = () => { for (const key of VARS) page.style.removeProperty(key); };

  const measure = () => {
    clear();
    m = null;
    if (!wide.matches) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const railBox = rail.getBoundingClientRect();
    const headBox = head.getBoundingClientRect();
    const orbitBox = orbit.getBoundingClientRect();
    const nameBox = name.getBoundingClientRect();
    const initialsBox = initials.getBoundingClientRect();
    const navBox = nav.getBoundingClientRect();
    const footerBox = footer.getBoundingClientRect();
    const small = SMALL * rem;
    const gap = GAP * rem;
    const pairWidth = small + PAIR_GAP * rem + initialsBox.width;
    const pairLeft = railBox.left + (railBox.width - pairWidth) / 2;
    const nameShown = nameBox.height > 0 && getComputedStyle(name).display !== 'none';

    m = {
      gap,
      orbitTop: orbitBox.top,
      big: orbitBox.width,
      small,
      shift: pairLeft - orbitBox.left,
      nameTop: nameShown ? nameBox.top : orbitBox.bottom,
      nameBottom: nameShown ? nameBox.bottom : orbitBox.bottom,
      line: orbitBox.top + small + gap, // where the block is cut once the rail is condensed
      navTop: navBox.top,
      navHeight: navBox.height,
      footerTop: footerBox.top,
      footerOffset: footerBox.top - navBox.top,
    };
    // The block stops rising once the footer has passed the cut line.
    m.end = m.navTop - m.line + (footerBox.bottom - navBox.top);
    // Scroll at which the block reaches the name.
    m.touch = Math.max(0, m.navTop - m.nameBottom - gap);
    // The colour fade: how long it lasts; it starts at m.end, once the block has gone under the pair.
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
    const hidden = m.navHeight + m.gap; // the menu's height and the gap above it

    // How far the block has risen; with reduced motion, either not at all or all the way.
    const rise = reduced.matches ? (y > m.touch ? m.end : 0) : Math.min(y, m.end);
    const blockTop = m.navTop - rise;

    // The name: covered up to the gap above the block.
    const nameCut = clamp(m.nameBottom - (blockTop - m.gap), 0, m.nameBottom - m.nameTop);
    // The circle: its bottom edge stays one gap above the block, between its full and its small size.
    const bottom = clamp(blockTop - m.gap, m.orbitTop + m.small, m.orbitTop + m.big);
    const size = bottom - m.orbitTop;
    const progress = (m.big - size) / (m.big - m.small);

    // The menu: drawn back out by scrolling up, put away by scrolling down; at once with reduced motion.
    if (reduced.matches) shown = dy < 0 ? hidden : dy > 0 ? 0 : shown;
    else shown = clamp(shown - dy, 0, hidden);
    if (y < m.touch) shown = 0;
    const out = focused ? hidden : shown;
    const navTop = Math.max(blockTop, m.line - hidden + out);
    let footerTop = m.footerTop - rise;
    if (focused === footer) footerTop = Math.max(footerTop, navTop + m.footerOffset);

    set({
      '--nav-lift': `${m.navTop - navTop}px`,
      '--nav-cut': `${clamp(m.line - navTop, 0, m.navHeight)}px`,
      '--colophon-lift': `${m.footerTop - footerTop}px`,
      // The footer is cut along the pair's line, and while the menu is drawn out, along its own place under the menu:
      // coming back, it rises out from under the menu instead of running over it.
      '--colophon-cut': `${Math.max(0, Math.max(m.line, navTop + m.footerOffset) - footerTop)}px`,
      '--name-cut': `${nameCut}px`,
      '--orbit-shift': `${m.shift * progress}px`,
      '--orbit-scale': `${size / m.big}`,
      '--initials-opacity': `${clamp((progress - m.clear) / (1 - m.clear), 0, 1)}`,
      '--band-fade': `${100 * clamp((y - (reduced.matches ? m.touch : m.end)) / m.fade, 0, 1) * (1 - out / hidden)}%`,
    });
  };

  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };

  for (const part of [nav, footer]) {
    part.addEventListener('focusin', () => { focused = part; ease(); update(); });
    part.addEventListener('focusout', (event) => {
      if (part.contains(event.relatedTarget)) return;
      focused = null;
      shown = 0;
      ease();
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
