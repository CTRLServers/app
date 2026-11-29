(() => {
  'use strict';

  const splash = document.getElementById('introSplash');
  if (!splash) return;
  if (new URLSearchParams(window.location.search).has('consoleServer')) {
    splash.remove();
    return;
  }

  const brandInner = document.getElementById('introBrandInner');
  const logoWrap = document.getElementById('introLogoWrap');
  const title = document.getElementById('introTitle');
  const typedEl = document.getElementById('introTyped');

  const targetLogo = document.querySelector('.sidebar .logo img');
  const targetText = document.querySelector('.sidebar .logo-text');

  const TEXT = 'CTRLServers';
  const DARK_TIME = 2000;
  const LOGO_REVEAL = 620;
  const TITLE_REVEAL = 180;
  const TYPE_TIME = 2000;
  const HOLD_TIME = 380;
  const FLY_TIME = 900;
  const OUT_TIME = 320;

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const timers = [];
  let finished = false;

  const wait = (ms) => new Promise((resolve) => {
    timers.push(window.setTimeout(resolve, ms));
  });

  const clearTimers = () => {
    while (timers.length) window.clearTimeout(timers.pop());
  };

  function finish(instant = false) {
    if (finished) return;
    finished = true;
    clearTimers();

    document.body.classList.remove('intro-active');
    splash.classList.add('intro-leaving');
    splash.style.pointerEvents = 'none';

    window.removeEventListener('keydown', onKeyDown, true);
    splash.removeEventListener('click', onSkip);

    window.setTimeout(() => splash.remove(), instant ? 0 : OUT_TIME);
  }

  function skip() {
    if (finished) return;
    finish(false);
  }

  function onSkip(e) {
    e.preventDefault();
    skip();
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      skip();
    }
  }

  function applyTypingShiftStart() {
    if (!brandInner || !logoWrap) return;
    const shift = Math.max(0, (brandInner.offsetWidth - logoWrap.offsetWidth) / 2);
    brandInner.style.transition = 'none';
    brandInner.style.transform = `translate3d(${shift}px, 0, 0)`;
    brandInner.getBoundingClientRect();
  }

  function animateShiftToEnd() {
    if (!brandInner) return;
    brandInner.style.transition = `transform ${TYPE_TIME}ms cubic-bezier(0.33, 0, 0.25, 1)`;
    brandInner.style.transform = 'translate3d(0, 0, 0)';
  }

  async function typeTitle() {
    const step = TYPE_TIME / TEXT.length;
    const started = performance.now();

    for (let i = 1; i <= TEXT.length; i++) {
      if (finished) return;
      typedEl.textContent = TEXT.slice(0, i);
      const delay = started + step * i - performance.now();
      if (delay > 0) await wait(delay);
    }
  }

  function morphPlan(el, from, to) {
    if (!el || from.width < 2 || to.width < 2) return null;
    const scale = to.width / from.width;
    const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
    const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
    return { el, transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})` };
  }

  function flyToSidebar() {
    return new Promise((resolve) => {
      const plans = [];
      if (logoWrap && targetLogo) {
        const plan = morphPlan(logoWrap, logoWrap.getBoundingClientRect(), targetLogo.getBoundingClientRect());
        if (plan) plans.push(plan);
      }
      if (title && targetText) {
        const plan = morphPlan(title, title.getBoundingClientRect(), targetText.getBoundingClientRect());
        if (plan) plans.push(plan);
      }

      if (!plans.length) {
        splash.classList.add('intro-flying');
        wait(FLY_TIME).then(resolve);
        return;
      }

      plans.forEach(({ el }) => {
        el.style.transformOrigin = 'center center';
        el.style.transition = `transform ${FLY_TIME}ms cubic-bezier(0.72, 0, 0.18, 1)`;
      });
      void splash.offsetWidth;

      splash.classList.add('intro-flying');
      window.requestAnimationFrame(() => {
        plans.forEach(({ el, transform }) => {
          el.style.transform = transform;
        });
      });

      wait(FLY_TIME + 30).then(resolve);
    });
  }

  async function run() {
    if (reduceMotion) {
      finish(true);
      return;
    }

    document.body.classList.add('intro-active');
    splash.addEventListener('click', onSkip);
    window.addEventListener('keydown', onKeyDown, true);

    timers.push(window.setTimeout(() => finish(false), 9000));

    await wait(DARK_TIME);
    if (finished) return;

    applyTypingShiftStart();
    splash.classList.add('intro-logo-in');

    await wait(LOGO_REVEAL);
    if (finished) return;

    splash.classList.add('intro-title-in');

    await wait(TITLE_REVEAL);
    if (finished) return;

    animateShiftToEnd();
    await typeTitle();
    if (finished) return;

    splash.classList.add('intro-typed-done');

    await wait(HOLD_TIME);
    if (finished) return;

    await flyToSidebar();
    if (finished) return;

    finish();
  }

  run().catch(() => finish(false));
})();
