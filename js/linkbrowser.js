const LinkBrowser = {
  _serverKey: null,
  _shown: false,
  _resizeObserver: null,
  _stateUnsubscribe: null,
  _consentUnsubscribe: null,
  _consentCancelUnsubscribe: null,
  _activeConsentId: null,

  init() {
    if (this._ready) return;
    this._ready = true;

    const back = Utils.el('linkBrowserBack');
    const forward = Utils.el('linkBrowserForward');
    const reload = Utils.el('linkBrowserReload');
    const form = Utils.el('linkBrowserAddressForm');
    if (back) back.addEventListener('click', () => this.navigate('back'));
    if (forward) forward.addEventListener('click', () => this.navigate('forward'));
    if (reload) reload.addEventListener('click', () => this.navigate('reload'));
    if (form) form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.navigate('url', Utils.el('linkBrowserAddress')?.value);
    });

    const viewport = Utils.el('linkBrowserViewport');
    if (viewport && typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this.syncbounds());
      this._resizeObserver.observe(viewport);
    }
    const detail = Utils.el('serverDetail');
    if (detail && typeof MutationObserver !== 'undefined') {
      new MutationObserver(() => this.syncbounds()).observe(detail, {
        attributes: true,
        attributeFilter: ['class', 'style']
      });
    }
    window.addEventListener('resize', () => this.syncbounds());
    this._stateUnsubscribe = window.electronAPI?.onlinkbrowserstate?.((state) => this.updatestate(state));
    this._consentUnsubscribe = window.electronAPI?.onlinkbrowserconsent?.((request) => this.askconsent(request));
    this._consentCancelUnsubscribe = window.electronAPI?.onlinkbrowserconsentcancel?.((requestId) => {
      if (this._activeConsentId === requestId && this._consentFinish) this._consentFinish(false, false);
    });
  },

  async askconsent(request) {
    if (!request?.id || !['save', 'fill'].includes(request.kind)) return;
    await this.suspend();
    const saving = request.kind === 'save';
    const host = Utils.escape(request.host || 'этого сайта');
    const title = saving ? t('linkbrowser.consent.save.title') : t('linkbrowser.consent.fill.title');
    const action = saving ? t('linkbrowser.consent.save.action') : t('linkbrowser.consent.fill.action');
    let settled = false;
    this._activeConsentId = request.id;
    const finish = (accepted, resume = true) => {
      if (settled) return;
      settled = true;
      this._activeConsentId = null;
      this._consentFinish = null;
      Modal.closeguard = null;
      Modal.close();
      window.electronAPI?.linkbrowserconsentresponse?.({ id: request.id, accepted });
      if (resume) this.resume();
    };
    this._consentFinish = finish;
    Modal.open(title, `
      <div class="link-browser-consent">
        <span class="link-browser-consent-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"></rect><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"></path></svg></span>
        <p>${saving ? t('linkbrowser.consent.save.body', { host }) : t('linkbrowser.consent.fill.body', { host })}</p>
      </div>
      <div class="modal-actions">
        <button class="btn btn-secondary" id="linkBrowserConsentCancel">${saving ? t('linkbrowser.consent.save.cancel') : t('modal.cancel')}</button>
        <button class="btn btn-primary" id="linkBrowserConsentAccept">${action}</button>
      </div>
    `, 'link-browser-consent-modal');
    Modal.closeguard = () => { finish(false); return false; };
    Utils.el('linkBrowserConsentCancel').addEventListener('click', () => finish(false));
    Utils.el('linkBrowserConsentAccept').addEventListener('click', () => finish(true));
  },

  show(server) {
    this.init();
    const page = Utils.el('linkBrowserPage');
    if (!page || !window.electronAPI?.linkbrowseropen) return;

    const serverKey = String(server.secretId || server.id);
    const shouldLoad = this._serverKey !== serverKey;
    this._serverKey = serverKey;
    this._shown = true;
    page.style.display = 'flex';
    Utils.el('linkBrowserFallback').style.display = '';
    Utils.el('linkBrowserAddress').value = server.host || '';
    this.syncbounds();

    if (shouldLoad) {
      window.electronAPI.linkbrowseropen({ serverKey, url: server.host || '' })
        .catch((error) => this.showerror(error));
    } else {
      window.electronAPI.linkbrowsershow?.();
    }
  },

  hide() {
    this._shown = false;
    this._serverKey = null;
    const page = Utils.el('linkBrowserPage');
    if (page) page.style.display = 'none';
    window.electronAPI?.linkbrowserhide?.();
  },

  suspend() {
    if (this._shown) return window.electronAPI?.linkbrowsersuspend?.();
    return Promise.resolve();
  },

  resume() {
    if (!this._shown) return;
    this.syncbounds();
    window.electronAPI?.linkbrowsershow?.();
  },

  navigate(action, url) {
    if (!this._shown || !window.electronAPI?.linkbrowsernavigate) return;
    const payload = { action };
    if (action === 'url') payload.url = String(url || '').trim();
    window.electronAPI.linkbrowsernavigate(payload).catch((error) => this.showerror(error));
  },

  syncbounds() {
    if (!this._shown || !window.electronAPI?.linkbrowserbounds) return;
    const viewport = Utils.el('linkBrowserViewport');
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    window.electronAPI.linkbrowserbounds({
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    });
  },

  updatestate(state) {
    if (!this._shown || state?.serverKey !== this._serverKey) return;
    const address = Utils.el('linkBrowserAddress');
    const toolbar = document.querySelector('.link-browser-toolbar');
    const fallback = Utils.el('linkBrowserFallback');
    if (state.error) return this.showerror(state.error);
    if (address && document.activeElement !== address && state.url) address.value = state.url;
    if (Utils.el('linkBrowserBack')) Utils.el('linkBrowserBack').disabled = !state.canGoBack;
    if (Utils.el('linkBrowserForward')) Utils.el('linkBrowserForward').disabled = !state.canGoForward;
    if (toolbar) toolbar.classList.toggle('is-loading', Boolean(state.loading));
    if (fallback) fallback.style.display = state.loading ? '' : 'none';
  },

  showerror(error) {
    window.electronAPI?.linkbrowsersuspend?.();
    const fallback = Utils.el('linkBrowserFallback');
    if (fallback) {
      fallback.textContent = `Could not open this website: ${error?.message || error}`;
      fallback.style.display = '';
    }
  }
};
