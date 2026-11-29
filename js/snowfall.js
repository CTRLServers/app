const Snowfall = {
  canvas: null,
  context: null,
  particles: [],
  width: 0,
  height: 0,
  scale: 1,
  frameId: 0,
  lastFrame: 0,
  resizeTimer: 0,
  colorObserver: null,
  motionPreference: null,
  reducedMotion: false,
  enabled: true,
  lowEndDevice: false,
  maxFrameInterval: 1000 / 30,
  tickBound: null,
  color: 'rgba(218, 235, 255, 0.72)',

  init() {
    if (this.canvas) return;
    this.canvas = document.getElementById('snowfallCanvas');
    if (!this.canvas) return;
    this.context = this.canvas.getContext('2d', { alpha: true, desynchronized: true });
    if (!this.context) return;

    this.motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionPreference.matches;
    this.enabled = AppSettings.get('snowfall') !== false;
    this.lowEndDevice = (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4)
      || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4);
    this.tickBound = (time) => this._tick(time);
    this._updatecolor();
    this._resize();

    this.motionPreference.addEventListener?.('change', (event) => {
      this.reducedMotion = event.matches;
      this._updatevisibility();
    });
    if (!this.motionPreference.addEventListener) {
      this.motionPreference.addListener((event) => {
        this.reducedMotion = event.matches;
        this._updatevisibility();
      });
    }

    document.addEventListener('visibilitychange', () => this._updatevisibility());
    window.addEventListener('focus', () => this._updatevisibility());
    window.addEventListener('blur', () => this._pause());
    window.addEventListener('resize', () => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => this._resize(), 120);
    }, { passive: true });

    this.colorObserver = new MutationObserver(() => this._updatecolor());
    this.colorObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    this._updatevisibility();
  },

  _updatecolor() {
    const theme = document.documentElement.dataset.theme;
    this.color = theme === 'dark' || theme === 'oled'
      ? 'rgba(224, 239, 255, 0.72)'
      : 'rgba(86, 119, 163, 0.55)';
  },

  _resize() {
    if (!this.canvas || !this.context) return;
    const oldWidth = this.width;
    const oldHeight = this.height;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const deviceScale = Math.min(window.devicePixelRatio || 1, 1.25);
    const pixelBudgetScale = Math.sqrt(2_000_000 / (width * height));

    this.width = width;
    this.height = height;
    this.scale = Math.min(deviceScale, pixelBudgetScale);
    this.canvas.width = Math.max(1, Math.round(width * this.scale));
    this.canvas.height = Math.max(1, Math.round(height * this.scale));
    this.context.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    if (oldWidth > 0 && oldHeight > 0) {
      for (const particle of this.particles) {
        particle.x = (particle.x / oldWidth) * width;
        particle.y = (particle.y / oldHeight) * height;
      }
    }

    const maxParticles = this.lowEndDevice ? 34 : 68;
    const density = this.lowEndDevice ? 36000 : 24000;
    const count = Math.max(18, Math.min(maxParticles, Math.round(width * height / density)));
    if (this.particles.length > count) this.particles.length = count;
    while (this.particles.length < count) this.particles.push(this._createparticle(width, height));
  },

  _createparticle(width, height) {
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 0.8 + Math.random() * 1.25,
      speed: 22 + Math.random() * 42,
      drift: -5 + Math.random() * 10,
      sway: 3 + Math.random() * 9,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.24 + Math.random() * 0.34,
    };
  },

  _updatevisibility() {
    if (!this.enabled || this.reducedMotion) {
      if (this.canvas) this.canvas.hidden = true;
      this._pause();
      return;
    }
    if (this.canvas) this.canvas.hidden = false;
    if (document.visibilityState === 'visible' && document.hasFocus()) this._resume();
    else this._pause();
  },

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this._updatevisibility();
  },

  _resume() {
    if (this.frameId || this.reducedMotion) return;
    this.lastFrame = 0;
    this.frameId = requestAnimationFrame(this.tickBound);
  },

  _pause() {
    if (this.frameId) cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.lastFrame = 0;
  },

  _tick(time) {
    this.frameId = requestAnimationFrame(this.tickBound);
    if (time - this.lastFrame < this.maxFrameInterval) return;

    const elapsed = this.lastFrame ? Math.min((time - this.lastFrame) / 1000, 0.08) : 1 / 30;
    this.lastFrame = time;
    const context = this.context;
    context.clearRect(0, 0, this.width, this.height);
    context.fillStyle = this.color;

    for (const particle of this.particles) {
      particle.y += particle.speed * elapsed;
      particle.x += (particle.drift + Math.sin(time * 0.00045 + particle.phase) * particle.sway) * elapsed;

      if (particle.y - particle.radius > this.height) {
        particle.x = Math.random() * this.width;
        particle.y = -particle.radius;
      }
      if (particle.x < -3) particle.x = this.width + 2;
      else if (particle.x > this.width + 3) particle.x = -2;

      context.globalAlpha = particle.opacity;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  },
};
