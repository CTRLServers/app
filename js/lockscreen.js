const LockScreen = {
  _resolve: null,
  _hideTimer: null,
  _retryTimer: null,
  _retryUntil: 0,
  _showVersion: 0,

  show(resolve) {
    const showVersion = ++this._showVersion;
    window.electronAPI?.securestorelockapp?.().catch(() => {});
    this._resolve = resolve;
    if (typeof MCP !== 'undefined') MCP.setlocked(true);
    if (typeof LinkBrowser !== 'undefined') LinkBrowser.suspend();

    const overlay = Utils.el('lockScreenOverlay');
    if (!overlay) return;

    if (this._hideTimer) {
      clearTimeout(this._hideTimer);
      this._hideTimer = null;
    }
    if (this._retryTimer) clearInterval(this._retryTimer);
    this._retryTimer = null;
    this._retryUntil = 0;
    overlay.classList.remove('is-leaving');
    overlay.style.display = 'flex';

    const input = Utils.el('lockScreenInput');
    const error = Utils.el('lockScreenError');
    const caps = Utils.el('lockScreenCaps');
    const btn = Utils.el('lockScreenBtn');
    const reveal = Utils.el('lockScreenReveal');

    if (input) {
      input.value = '';
      input.disabled = false;
      input.type = 'password';
      input.onkeydown = (e) => {
        if (e.key === 'Enter') this.submit();
        this._updatecaps(e);
      };
      input.onkeyup = (e) => this._updatecaps(e);
      input.oninput = () => {
        if (error) error.textContent = '';
      };
      input.onblur = () => {
        if (caps) caps.classList.remove('is-visible');
      };
      setTimeout(() => input.focus(), 60);
    }

    if (reveal) {
      reveal.classList.remove('is-visible');
      reveal.setAttribute('aria-pressed', 'false');
      reveal.setAttribute('title', 'Show passcode');
      reveal.setAttribute('aria-label', 'Show passcode');
      reveal.onclick = () => this._togglereveal();
    }

    if (error) error.textContent = '';
    if (caps) caps.classList.remove('is-visible');
    if (btn) btn.disabled = false;
    window.electronAPI?.securestoreapppasscodestate?.().then((state) => {
      if (this._showVersion !== showVersion || overlay.style.display === 'none') return;
      if (state?.retryAfterMs > 0) this._startretry(state.retryAfterMs);
    }).catch(() => {});

  },

  hide() {
    this._showVersion++;
    const overlay = Utils.el('lockScreenOverlay');
    if (!overlay) return;
    if (this._retryTimer) clearInterval(this._retryTimer);
    this._retryTimer = null;
    this._retryUntil = 0;

    overlay.classList.add('is-leaving');

    if (this._hideTimer) clearTimeout(this._hideTimer);
    this._hideTimer = setTimeout(() => {
      overlay.style.display = 'none';
      overlay.classList.remove('is-leaving');
      this._hideTimer = null;
      if (typeof LinkBrowser !== 'undefined') LinkBrowser.resume();
    }, 260);
  },

  async submit() {
    const input = Utils.el('lockScreenInput');
    const error = Utils.el('lockScreenError');
    const btn = Utils.el('lockScreenBtn');
    if (!input) return;
    if (this._retryUntil > Date.now()) return;

    const pass = input.value;
    if (!pass) {
      if (error) error.textContent = t('lock.empty');
      this._shake();
      return;
    }

    if (btn) btn.disabled = true;
    if (error) error.textContent = '';

    let result = { ok: false, retryAfterMs: 0 };
    try {
      result = await AppSettings.verifypasscode(pass);
    } catch (e) {
      result = { ok: false, retryAfterMs: 0 };
    }

    if (result === true || result?.ok) {
      this.hide();
      if (typeof MCP !== 'undefined') MCP.setlocked(false);
      if (this._resolve) this._resolve(true);
      this._resolve = null;
    } else {
      if (result?.retryAfterMs > 0) {
        this._startretry(result.retryAfterMs);
      } else {
        if (error) error.textContent = t('lock.incorrect');
        if (btn) btn.disabled = false;
      }
      this._shake();
      input.value = '';
      if (!result?.retryAfterMs) input.focus();
    }
  },

  _startretry(retryAfterMs) {
    this._retryUntil = Date.now() + retryAfterMs;
    const input = Utils.el('lockScreenInput');
    const error = Utils.el('lockScreenError');
    const btn = Utils.el('lockScreenBtn');
    if (input) input.disabled = true;
    if (btn) btn.disabled = true;
    if (this._retryTimer) clearInterval(this._retryTimer);
    const update = () => {
      const remaining = Math.max(0, this._retryUntil - Date.now());
      if (remaining <= 0) {
        clearInterval(this._retryTimer);
        this._retryTimer = null;
        this._retryUntil = 0;
        if (input) { input.disabled = false; input.focus(); }
        if (btn) btn.disabled = false;
        if (error) error.textContent = '';
        return;
      }
      if (error) error.textContent = t('lock.retry', { seconds: Math.ceil(remaining / 1000) });
    };
    update();
    this._retryTimer = setInterval(update, 250);
  },

  lock() {
    if (!AppSettings.ispasscodeenabled()) return;
    this.show((ok) => {});
  },

  _shake() {
    const card = Utils.el('lockScreenCard');
    if (!card || typeof card.animate !== 'function') return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    card.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-7px)' },
        { transform: 'translateX(6px)' },
        { transform: 'translateX(-4px)' },
        { transform: 'translateX(3px)' },
        { transform: 'translateX(0)' }
      ],
      { duration: 420, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' }
    );
  },

  _togglereveal() {
    const input = Utils.el('lockScreenInput');
    const reveal = Utils.el('lockScreenReveal');
    if (!input || !reveal) return;

    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    reveal.classList.toggle('is-visible', show);
    reveal.setAttribute('aria-pressed', show ? 'true' : 'false');

    const label = show ? 'Hide passcode' : 'Show passcode';
    reveal.setAttribute('title', label);
    reveal.setAttribute('aria-label', label);
    input.focus();
  },

  _updatecaps(e) {
    const caps = Utils.el('lockScreenCaps');
    if (!caps || !e || typeof e.getModifierState !== 'function') return;
    caps.classList.toggle('is-visible', e.getModifierState('CapsLock'));
  }
};
