const Windows = {
  windows: [],
  activeId: null,
  _nextId: 1,
  _closed: [],
  consolePopoutId: null,
  consolePopout: false,

  open(serverIndex) {
    const server = Servers.list[serverIndex];
    if (!server) return;
    if (server.type !== 'Pterodactyl' && server.type !== 'Calagopus' && server.type !== 'PufferPanel' && server.type !== 'Pterodactyl Admin' && server.type !== 'VPS/VDS' && server.type !== 'Link') return;

    const existing = this.windows.find(w => w.serverIndex === serverIndex);
    if (existing) {
      if (existing.minimized) this.restore(existing.id);
      this.focus(existing.id);
      return;
    }

    const id = this._nextId++;
    this.windows.push({ id, serverIndex, title: server.name, minimized: false });
    this.activeId = id;
    this.rendertaskbar();
    this._applywindow();
  },

  focus(id) {
    if (this.activeId === id) return;
    this.activeId = id;
    const win = this.windows.find(w => w.id === id);
    if (win && !win.minimized) {
      this._applywindow();
    }
    this.rendertaskbar();
  },

  minimize(id) {
    const win = this.windows.find(w => w.id === id);
    if (!win) return;
    win.minimized = true;
    if (this.activeId === id) {
      this.activeId = null;
      const next = this.windows.find(w => !w.minimized && w.id !== id);
      if (next) this.focus(next.id);
      else this._hidewindow();
    }
    this.rendertaskbar();
  },

  restore(id) {
    const win = this.windows.find(w => w.id === id);
    if (!win) return;
    win.minimized = false;
    this.focus(id);
  },

  close(id) {
    const win = this.windows.find(w => w.id === id);
    if (!win) return;
    this._closed.push({ serverIndex: win.serverIndex, title: win.title });
    if (this._closed.length > 20) this._closed.shift();
    const server = Servers.list[win.serverIndex];
    this.windows = this.windows.filter(w => w.id !== id);
    if (server) {
      if (server.type === 'PufferPanel' && typeof pufferpanel !== 'undefined') pufferpanel.stop_live();
      if (server.type !== 'VPS/VDS') {
        delete ServerConsole._cache[server.uuid];
        if (ServerConsole.server && ServerConsole.server.uuid === server.uuid) ServerConsole.destroy();
      } else {
        delete VPSConsole._cache[VPSConsole._cachekey(server)];
        if (VPSConsole.server && VPSConsole._cachekey(VPSConsole.server) === VPSConsole._cachekey(server)) VPSConsole.destroy();
      }
    }
    if (this.activeId === id) {
      this.activeId = null;
      const next = this.windows.find(w => !w.minimized);
      if (next) this.focus(next.id);
      else App.showserverlist();
    }
    this.rendertaskbar();
  },

  toggle(id) {
    const win = this.windows.find(w => w.id === id);
    if (!win) return;
    if (win.minimized) this.restore(id);
    else if (this.activeId === id) this.minimize(id);
    else this.focus(id);
  },

  minimizeactive() {
    if (this.activeId) this.minimize(this.activeId);
  },

  showdashboard() {
    const active = this.windows.find(w => w.id === this.activeId);
    if (active) active.minimized = true;
    this.activeId = null;
    this.rendertaskbar();
    App.showserverlist();
  },

  closeactive() {
    if (this.activeId) this.close(this.activeId);
  },

  _hidewindow() {
    if (typeof LinkBrowser !== 'undefined') LinkBrowser.hide();
    if (typeof pufferpanel !== 'undefined') pufferpanel.stop_live();
    if (App.currentServer) {
      if (App.currentServer.type === 'VPS/VDS') VPSConsole.detach();
      else if (App.currentServer.type === 'Pterodactyl' || App.currentServer.type === 'Calagopus') ServerConsole.detach();
    }
    calagopusactivity.start(null);
    App.currentServer = null;
    Servers._didrag = false;
    const detail = Utils.el('serverDetail');
    detail.style.display = 'none';
    detail.classList.remove('windowed');
    detail.style.left = '';
    detail.style.top = '';
    detail.style.width = '';
    detail.style.height = '';
    detail.style.right = '';
    detail.style.bottom = '';
    detail.dataset.max = '0';
    Utils.el('mainNav').style.display = '';
    Utils.el('serverNav').style.display = 'none';
    Utils.el('sidebarFooter').style.display = '';
    Utils.el('sidebarWorkspaces').style.display = '';
    Utils.el('workspacesSeparator').style.display = '';
    const topbar_resources = Utils.el('topbarResources');
    if (topbar_resources) topbar_resources.style.display = 'none';
    Utils.el('emptyState').style.display = Servers.list.length === 0 ? 'flex' : 'none';
    Servers.applylistdisplay(true);
    Utils.el('pinnedServers').style.display = 'none';
    Utils.el('dashboardKeychain').style.display = 'none';
    Utils.el('topbarActions').style.display = '';
    const topbar_server_actions = Utils.el('topbarServerActions');
    if (topbar_server_actions) topbar_server_actions.style.display = 'none';
    Utils.el('pageTitle').textContent = t('page.dashboard');
    Utils.el('pageTitle').style.display = '';
    Utils.el('vpsInfoCard').style.display = 'none';
    Utils.el('content').classList.remove('server-view');
    Utils.el('tabCloud').style.display = 'none';
    Utils.el('tabSftp').style.display = 'none';
    Utils.el('tabMinecraft').style.display = 'none';
    Utils.el('tabSelfHost').style.display = 'none';
    Utils.el('tabMultiTerm').style.display = 'none';
    Utils.el('tabappsettings').style.display = 'none';
    if (Utils.el('tabAcceptServers')) Utils.el('tabAcceptServers').style.display = 'none';
    Utils.el('dashboardFilterBar').style.display = Servers.list.length > 0 ? '' : 'none';
    if (Utils.el('dashboardFilterBar').style.display !== 'none') Servers.renderfilterbar();
  },

  reopen() {
    const last = this._closed.pop();
    if (!last) return;
    if (last.serverIndex >= 0 && last.serverIndex < Servers.list.length) {
      this.open(last.serverIndex);
    }
  },

  _applywindow() {
    const win = this.windows.find(w => w.id === this.activeId);
    const detail = Utils.el('serverDetail');
    if (!win) {
      detail.classList.remove('windowed');
      App.showserverlist();
      return;
    }

    const server = Servers.list[win.serverIndex];
    detail.classList.add('windowed');

    const iconEl = Utils.el('windowTitleIcon');
    const textEl = Utils.el('windowTitleText');
    if (iconEl) iconEl.innerHTML = Servers.geticon(server);
    if (textEl) textEl.textContent = server.name;

    App._showservercontent(server);
  },

  rendertaskbar() {
    const container = Utils.el('taskbarItems');
    if (!container) return;
    container.innerHTML = this.windows.map(win => {
      const server = Servers.list[win.serverIndex];
      const icon = server ? Servers.geticon(server) : '';
      const fullTitle = String(win.title || server?.name || '');
      const titleChars = Array.from(fullTitle);
      const shortTitle = titleChars.length > 12 ? titleChars.slice(0, 12).join('') + '…' : fullTitle;
      const isActive = this.activeId === win.id && !win.minimized;
      return '<button class="taskbar-item' + (isActive ? ' active' : '') + '" data-wid="' + win.id + '" title="' + Utils.escape(fullTitle) + '">' +
        '<span class="taskbar-item-icon">' + icon + '</span>' +
        '<span>' + Utils.escape(shortTitle) + '</span>' +
        '<span class="taskbar-item-close" data-action="close" data-wid="' + win.id + '">' +
          '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
        '</span>' +
      '</button>';
    }).join('');

    container.querySelectorAll('.taskbar-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('.taskbar-item-close')) return;
        Windows.toggle(parseInt(item.dataset.wid));
      });
    });
    container.querySelectorAll('.taskbar-item-close').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        Windows.close(parseInt(btn.dataset.wid));
      });
    });
    App.updateopenservercount();
  }
};

const App = {
  currentPage: 'dashboard',
  currentServer: null,
  currentServerPage: 'console',
  _pollInterval: null,
  _dragging: false,
  _openServerCountTimer: null,
  _detachedConsoleServerIds: [],

  async init() {
    this.consolePopoutId = new URLSearchParams(window.location.search).get('consoleServer');
    await SecretStorage.init();
    await AppSettings.syncpasscodestate();
    Theme.init();
    Modal.init();
    AppSettings.load();

    const passcodeOk = await AppSettings.checkonstartup();
    if (!passcodeOk) return;

    this.consolePopout = Boolean(this.consolePopoutId);
    if (this.consolePopout) document.body.classList.add('console-popout-mode');
    if (!this.consolePopout) Snowfall.init();
    Servers.init();
    if (this.consolePopoutId) {
      this.bindevents();
      this.bindwindowcontrols();
      this.wirevpsexecutors();
      ServerFiles.init();
      Servers.render();
      const serverIndex = Servers.list.findIndex(server =>
        [server.secretId, server.uuid, server.id].some(value => String(value || '') === this.consolePopoutId)
      );
      const server = Servers.list[serverIndex];
      if (!server || !['Pterodactyl', 'Calagopus', 'PufferPanel', 'VPS/VDS'].includes(server.type)) {
        Modal.alert(t('console.popout'), t('console.popout.missing'));
        return;
      }
      window.addEventListener('beforeunload', () => {
        ServerConsole.destroy();
        VPSConsole.destroy();
        pufferpanel.stop_live();
      }, { once: true });
      if (server.locked) {
        Servers.unlockserver(serverIndex);
        return;
      }
      const icon = Utils.el('windowTitleIcon');
      const title = Utils.el('windowTitleText');
      if (icon) icon.innerHTML = Servers.geticon(server);
      if (title) title.textContent = server.name;
      this._showservercontent(server);
      return;
    }
    this.initservershelf();
    if (typeof AcceptServers !== 'undefined') AcceptServers.init();
    ServerFiles.init();
    ServerKeychain.load();
    Plugins.init();
    PluginLoader.init();
    CLI.init();
    CheatSheet.init();
    CTRLCloud.init();
    MCPlugin.init();
    SelfHost.init();
    MCP.init();
    this.bindevents();
    this.bindwindowcontrols();
    this.wirevpsexecutors();
    Servers.render();
    this.checkforupdate();
    DiscordRPC.init();

    Utils.el('taskbarStart').addEventListener('click', () => {
      const dashboard_active = this.currentPage === 'dashboard' && !this.currentServer;
      if (Windows.windows.length > 0) {
        Windows.windows.forEach(w => {
          if (!w.minimized) Windows.minimize(w.id);
        });
      }
      if (!dashboard_active) this.showserverlist();
    });

    Utils.el('appSettingsBtn').addEventListener('click', () => {
      this.navigateto('appsettings');
    });

    if (Servers.list.length > 0) {
      Servers.fetchallfromapi().then(() => Servers.pollresources());
    }

    this.startpolling();
    this.startopenservercount();
    CTRLCloud.autosynconlaunch();
  },

  startopenservercount() {
    if (this._openServerCountTimer) clearInterval(this._openServerCountTimer);
    const update = async () => {
      try {
        const ids = await window.electronAPI.getopenconsoleserverids();
        this._detachedConsoleServerIds = Array.isArray(ids) ? ids.map(String) : [];
        this.updateopenservercount();
      } catch (error) {}
    };
    update();
    this._openServerCountTimer = setInterval(update, 2000);
  },

  updateopenservercount() {
    const count = Utils.el('openServerCount');
    if (!count) return;
    const ids = new Set();
    Windows.windows.forEach(win => {
      const server = Servers.list[win.serverIndex];
      ids.add(String(server?.secretId || server?.uuid || server?.id || `window-${win.id}`));
    });
    this._detachedConsoleServerIds.forEach(id => ids.add(String(id)));
    count.textContent = String(ids.size);
  },

  initservershelf() {
    const shelf = Utils.el('serversShelf');
    if (!shelf) return;
    const visible = (id) => {
      const el = Utils.el(id);
      return Boolean(el) && el.style.display !== 'none';
    };
    const sync = () => {
      const next = (visible('serversGrid') || visible('pinnedServers') || visible('serversTable')) ? '' : 'none';
      if (shelf.style.display !== next) shelf.style.display = next;
    };
    new MutationObserver(sync).observe(shelf, {
      subtree: true,
      attributes: true,
      attributeFilter: ['style']
    });
    sync();
  },

  wirevpsexecutors() {
    [VPSDisk, VPSNet, VPSSSL, VPSProcesses, VPSLogs, Packages, VPSInfo, Firewall,
      VPSUsers, Cron, Services, Autostart, Security, Docker, WebServer].forEach(module => {
      if (!module) return;
      module.exec = (command, options = {}) => Servers.execvps(module.server, command, {
        ...options,
        page: App.currentServerPage
      });
    });
    window.addEventListener('vps-command-result', (event) => this.handlevpscommandresult(event.detail));
  },

  handlevpscommandresult(detail) {
    const { server, result, page } = detail || {};
    if (!result?.error || server !== this.currentServer || page !== this.currentServerPage) return;
    const tabId = { vpsNet: 'tabVpsNet', vpsConsole: 'tabVPSConsole', ssl: 'tabSSL' }[page]
      || ('tab' + page.charAt(0).toUpperCase() + page.slice(1));
    const tab = Utils.el(tabId);
    if (!tab) return;
    const message = result.error.type === 'root'
      ? 'Oops... You must have Root permissions for this Tab.'
      : result.error.type === 'timeout'
        ? "We tried hard, but unfortunately, we didn't get a response from the VPS/VDS server within 60 seconds."
        : 'Unable to connect to the VPS/VDS server. Check the connection and try again.';
    setTimeout(() => {
      if (server !== this.currentServer || page !== this.currentServerPage) return;
      tab.innerHTML = `<div class="vps-tab-error">${Utils.escape(message)}</div>`;
    }, 0);
  },

  startpolling() {
    if (this._pollInterval) clearInterval(this._pollInterval);
    const interval = AppSettings.get('pollInterval') || 10;
    this._pollInterval = setInterval(() => Servers.pollresources(), interval * 1000);
  },

  bindwindowcontrols() {
    const titlebar = Utils.el('windowTitlebar');
    const detail = Utils.el('serverDetail');
    if (!titlebar || !detail) return;

    let startX, startY, startL, startT, startW, startH;

    titlebar.addEventListener('mousedown', (e) => {
      if (e.target.closest('.window-controls')) return;
      if (detail.dataset.max === '1') return;
      e.preventDefault();
      this._dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      startL = detail.offsetLeft;
      startT = detail.offsetTop;
      startW = detail.offsetWidth;
      startH = detail.offsetHeight;
      document.body.style.cursor = 'move';

      const onmove = (ev) => {
        if (!this._dragging) return;
        detail.style.left = (startL + ev.clientX - startX) + 'px';
        detail.style.top = (startT + ev.clientY - startY) + 'px';
        detail.style.width = startW + 'px';
        detail.style.height = startH + 'px';
      };
      const onup = () => {
        this._dragging = false;
        document.removeEventListener('mousemove', onmove);
        document.removeEventListener('mouseup', onup);
        document.body.style.cursor = '';
      };
      document.addEventListener('mousemove', onmove);
      document.addEventListener('mouseup', onup);
    });

    titlebar.addEventListener('dblclick', (e) => {
      if (e.target.closest('.window-controls')) return;
      if (detail.dataset.max === '1') {
        detail.style.left = detail.dataset.pLeft || '';
        detail.style.top = detail.dataset.pTop || '';
        detail.style.width = detail.dataset.pW || '';
        detail.style.height = detail.dataset.pH || '';
        detail.dataset.max = '0';
      } else {
        detail.dataset.pLeft = detail.style.left || '';
        detail.dataset.pTop = detail.style.top || '';
        detail.dataset.pW = detail.style.width || '';
        detail.dataset.pH = detail.style.height || '';
        detail.style.left = '0';
        detail.style.top = '0';
        detail.style.width = '100%';
        detail.style.height = '100%';
        detail.dataset.max = '1';
      }
    });

    Utils.el('windowMinimizeBtn').addEventListener('click', () => Windows.minimizeactive());
    Utils.el('windowCloseBtn').addEventListener('click', () => Windows.closeactive());
  },

  bindevents() {
    Utils.el('sidebarToggle').addEventListener('click', () => {
      Utils.el('sidebar').classList.toggle('open');
    });

    Utils.el('sidebarCollapseBtn').addEventListener('click', () => {
      Utils.el('sidebar').classList.toggle('collapsed');
    });

    Utils.el('dashboardLogo').addEventListener('click', (e) => {
      e.preventDefault();
      Windows.showdashboard();
    });

    document.querySelectorAll('#mainNav .nav-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.navigateto(item.dataset.page);
      });
    });

    document.querySelectorAll('#serverNav .nav-item[data-server-page]').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.switchserverpage(item.dataset.serverPage);
      });
    });

    Utils.el('consoleInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        ServerConsole.send();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (ServerConsole._history.length === 0) return;
        if (ServerConsole._historyidx === -1) {
          ServerConsole._historyidx = ServerConsole._history.length - 1;
        } else if (ServerConsole._historyidx > 0) {
          ServerConsole._historyidx--;
        }
        e.target.value = ServerConsole._history[ServerConsole._historyidx] || '';
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (ServerConsole._historyidx === -1) return;
        if (ServerConsole._historyidx < ServerConsole._history.length - 1) {
          ServerConsole._historyidx++;
          e.target.value = ServerConsole._history[ServerConsole._historyidx] || '';
        } else {
          ServerConsole._historyidx = -1;
          e.target.value = '';
        }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && ServerFiles.editor) {
        ServerFiles.closeeditor();
      }
      if (e.ctrlKey && e.key === 'n') {
        e.preventDefault();
        Servers.openaddmodal();
      }
      if (e.ctrlKey && e.key === 'w') {
        e.preventDefault();
        Windows.closeactive();
      }
      if (e.ctrlKey && e.shiftKey && (e.key === 'T' || e.key === 't')) {
        e.preventDefault();
        Windows.reopen();
      }
      if (e.ctrlKey && e.key === '`') {
        e.preventDefault();
        CLI.toggle();
      }
      if (this.currentPage === 'dashboard' && !this.currentServer) {
        if (e.ctrlKey && e.key >= '1' && e.key <= '9') {
          e.preventDefault();
          const filtered = Servers._filterlist();
          const idx = parseInt(e.key, 10) - 1;
          if (idx < filtered.length) {
            const server = filtered[idx];
            const real = Servers.list.indexOf(server);
            if (real >= 0) this.openserver(real);
          }
        }
        if (e.ctrlKey && (e.key === 'r' || e.key === 'R')) {
          e.preventDefault();
          Servers.fetchallfromapi();
        }
      }
    });

    document.addEventListener('click', () => {
      document.querySelectorAll('.context-menu.active').forEach(m => m.classList.remove('active'));
    });
  },

  navigateto(page) {
    this.currentPage = page;
    const showdashboard = page === 'dashboard' && !this.currentServer;
    if (typeof CTRLPlugin !== 'undefined') {
      CTRLPlugin.emit('page:navigate', { page });
    }
    document.querySelectorAll('#mainNav .nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.page === page);
    });
    Utils.el('pageTitle').textContent = this.getpagetitle(page);
    Utils.el('sidebar').classList.remove('open');
    Utils.el('topbarResources').style.display = 'none';
    Servers.applylistdisplay(showdashboard);
    Utils.el('dashboardFilterBar').style.display = showdashboard ? '' : 'none';
    Utils.el('emptyState').style.display = showdashboard && Servers.list.length === 0 ? 'flex' : 'none';
    Utils.el('pinnedServers').style.display = 'none';
    Utils.el('dashboardKeychain').style.display = page === 'keychain' ? 'flex' : 'none';
    Utils.el('tabCloud').style.display = page === 'cloud' ? '' : 'none';
    Utils.el('tabSftp').style.display = page === 'sftp' ? '' : 'none';
    Utils.el('tabMinecraft').style.display = page === 'minecraft' ? '' : 'none';
    Utils.el('tabSelfHost').style.display = page === 'selfhost' ? '' : 'none';
    Utils.el('tabMultiTerm').style.display = page === 'multiterm' ? '' : 'none';
    Utils.el('tabPluginsGlobal').style.display = page === 'plugins' ? '' : 'none';
    Utils.el('tabappsettings').style.display = page === 'appsettings' ? '' : 'none';
    const acceptTab = Utils.el('tabAcceptServers');
    if (acceptTab) acceptTab.style.display = page === 'accept-servers' ? '' : 'none';
    const dashboardEls = ['serversGrid', 'serversTable', 'emptyState', 'pinnedServers', 'dashboardFilterBar'];
    const onAccept = page === 'accept-servers';
    if (onAccept) {
      Utils.el('serversGrid').style.display = 'none';
      const srvTable = Utils.el('serversTable'); if (srvTable) srvTable.style.display = 'none';
      Utils.el('emptyState').style.display = 'none';
      const pinned = Utils.el('pinnedServers'); if (pinned) pinned.style.display = 'none';
      Utils.el('dashboardFilterBar').style.display = 'none';
      Utils.el('dashboardKeychain').style.display = 'none';
      if (typeof AcceptServers !== 'undefined') AcceptServers.render();
    }

    document.querySelectorAll('[id^="tabPluginPage-"]').forEach(el => el.style.display = 'none');
    if (page && page.startsWith('plugin-')) {
      const pageId = page.slice(7);
      const pageConfig = CTRLPlugin._pages.find(p => p.id === pageId);
      if (pageConfig) {
        let container = Utils.el('tabPluginPage-' + pageId);
        if (!container) {
          container = document.createElement('div');
          container.id = 'tabPluginPage-' + pageId;
          container.style.padding = '20px';
          Utils.el('content').insertBefore(container, Utils.el('serverDetail'));
        }
        container.style.display = '';
        if (typeof pageConfig.render === 'function') {
          container.innerHTML = pageConfig.render();
        }
      }
    }

    if (page === 'plugins') PluginLoader.render();
    if (showdashboard && Servers.list.length > 0) Servers.rendercards();
    if (page === 'appsettings') AppSettings.render();
    if (page === 'keychain') ServerKeychain.renderdashboard();
    if (page === 'cloud') CTRLCloud.render();
    if (page === 'sftp') SFTP.load();
    if (page === 'multiterm') MultiTerm.load();
    if (page === 'minecraft') MCPlugin.render();
    if (page === 'selfhost') SelfHost.render();
  },

  getpagetitle(page) {
    if (page && page.startsWith('plugin-')) {
      const pageId = page.slice(7);
      const pageConfig = CTRLPlugin._pages.find(p => p.id === pageId);
      return pageConfig ? pageConfig.label || pageId : 'Plugin';
    }
    return { dashboard: t('page.dashboard'), keychain: t('page.keychain'), cloud: t('page.cloud'), minecraft: t('nav.ctrlmanage'), selfhost: t('page.selfhost'), sftp: t('page.sftp'), multiterm: t('page.multiterm'), plugins: t('page.plugins'), appsettings: t('page.appsettings'), 'accept-servers': t('page.accept-servers') }[page] || t('page.plugin');
  },

  showserverlist() {
    if (typeof LinkBrowser !== 'undefined') LinkBrowser.hide();
    if (typeof pufferpanel !== 'undefined') pufferpanel.stop_live();
    if (ServerFiles.editor) ServerFiles.closeeditor();
    if (this.currentServer) {
      if (this.currentServer.type === 'VPS/VDS') VPSConsole.detach();
      else if (this.currentServer.type === 'Pterodactyl' || this.currentServer.type === 'Calagopus') ServerConsole.detach();
    }
    const shTab = Utils.el('tabSelfHost');
    if (shTab && shTab._inServerPage && shTab._parentBeforeMove) {
      shTab.style.display = 'none';
      if (shTab._nextSibling && shTab._nextSibling.parentNode === shTab._parentBeforeMove) {
        shTab._parentBeforeMove.insertBefore(shTab, shTab._nextSibling);
      } else {
        shTab._parentBeforeMove.appendChild(shTab);
      }
      shTab._inServerPage = false;
      shTab._parentBeforeMove = null;
      shTab._nextSibling = null;
    }
    calagopusactivity.start(null);
    this.currentServer = null;
    Servers._didrag = false;
    if (Windows.windows.length === 0) {
      ServerConsole.destroy();
      VPSConsole.destroy();
    }
    const detail = Utils.el('serverDetail');
    detail.style.display = 'none';
    detail.classList.remove('windowed');
    detail.style.left = '';
    detail.style.top = '';
    detail.style.width = '';
    detail.style.height = '';
    detail.style.right = '';
    detail.style.bottom = '';
    detail.dataset.max = '0';
    Utils.el('mainNav').style.display = '';
    Utils.el('serverNav').style.display = 'none';
    Utils.el('sidebarFooter').style.display = '';
    Utils.el('sidebarWorkspaces').style.display = '';
    Utils.el('workspacesSeparator').style.display = '';
    const dashboard_resources = Utils.el('topbarResources');
    if (dashboard_resources) dashboard_resources.style.display = 'none';
    Utils.el('emptyState').style.display = Servers.list.length === 0 ? 'flex' : 'none';
    Servers.applylistdisplay(true);
    Utils.el('pinnedServers').style.display = 'none';
    Utils.el('dashboardKeychain').style.display = 'none';
    Utils.el('topbarActions').style.display = '';
    const dashboard_server_actions = Utils.el('topbarServerActions');
    if (dashboard_server_actions) dashboard_server_actions.style.display = 'none';
    Utils.el('pageTitle').textContent = t('page.dashboard');
    Utils.el('pageTitle').style.display = '';
    Utils.el('vpsInfoCard').style.display = 'none';
    Utils.el('content').classList.remove('server-view');
    Utils.el('tabCloud').style.display = 'none';
    Utils.el('tabSftp').style.display = 'none';
    Utils.el('tabMinecraft').style.display = 'none';
    Utils.el('tabSelfHost').style.display = 'none';
    Utils.el('tabMultiTerm').style.display = 'none';
    Utils.el('tabappsettings').style.display = 'none';
    if (Utils.el('tabAcceptServers')) Utils.el('tabAcceptServers').style.display = 'none';
    const searchInput = Utils.el('dashboardSearchInput');
    if (searchInput) { searchInput.value = ''; Servers._search = ''; Servers._filtertag = ''; Servers._filterfolder = ''; }
    Servers.renderfilterbar();
    DiscordRPC.clearservers();
    this.currentPage = 'dashboard';
    if (Servers.list.length > 0) {
      Servers.rendercards();
      Servers.fetchallfromapi().then(() => Servers.pollresources());
    }
  },

  openserver(index) {
    if (Servers._didrag) { Servers._didrag = false; return; }
    const server = Servers.list[index];
    if (!server) return;
    if (server.locked) return Servers.unlockserver(index);
    if (server.type !== 'Pterodactyl' && server.type !== 'Calagopus' && server.type !== 'PufferPanel' && server.type !== 'Pterodactyl Admin' && server.type !== 'VPS/VDS' && server.type !== 'Link') return;

    const existing = Windows.windows.find(w => w.serverIndex === index);
    if (existing) {
      if (existing.minimized) Windows.restore(existing.id);
      Windows.focus(existing.id);
      return;
    }

    const id = Windows._nextId++;
    Windows.windows.push({ id, serverIndex: index, title: server.name, minimized: false });
    Windows.activeId = id;
    Windows.rendertaskbar();

    const detail = Utils.el('serverDetail');
    detail.classList.add('windowed');
    const iconEl = Utils.el('windowTitleIcon');
    const textEl = Utils.el('windowTitleText');
    if (iconEl) iconEl.innerHTML = Servers.geticon(server);
    if (textEl) textEl.textContent = server.name;

    this._showservercontent(server);
  },

  _showservercontent(server) {
    if (typeof LinkBrowser !== 'undefined' && this.currentServer?.type === 'Link' && this.currentServer !== server) LinkBrowser.hide();
    if (this.currentServer && this.currentServer !== server) {
      if (typeof pufferpanel !== 'undefined') pufferpanel.stop_live();
      if (this.currentServer.type === 'VPS/VDS') VPSConsole.detach();
      else if (this.currentServer.type === 'Pterodactyl' || this.currentServer.type === 'Calagopus') ServerConsole.detach();
    }
    this.currentServer = server;
    const popoutButton = Utils.el('windowConsolePopout');
    if (popoutButton) {
      const supportsConsole = ['Pterodactyl', 'Calagopus', 'PufferPanel', 'VPS/VDS'].includes(server.type);
      popoutButton.style.display = supportsConsole && !this.consolePopout ? '' : 'none';
    }
    calagopussettings.start(server);
    if (!this.consolePopout) calagopusactivity.start(server);
    if (typeof CTRLPlugin !== 'undefined') {
      CTRLPlugin.emit('server:select', { server });
    }
    Utils.el('mainNav').style.display = 'none';
    Utils.el('serverNav').style.display = '';
    Utils.el('sidebarFooter').style.display = 'none';
    Utils.el('sidebarWorkspaces').style.display = 'none';
    Utils.el('workspacesSeparator').style.display = 'none';
    Utils.el('emptyState').style.display = 'none';
    Servers.applylistdisplay(false);
    Utils.el('pinnedServers').style.display = 'none';
    Utils.el('dashboardFilterBar').style.display = 'none';
    Utils.el('serverDetail').style.display = '';
    Utils.el('pageTitle').textContent = server.name;
    Utils.el('pageTitle').style.display = '';
    Utils.el('vpsInfoCard').style.display = 'none';
    Utils.el('sidebar').classList.remove('open');
    Utils.el('content').classList.add('server-view');
    Utils.el('dashboardKeychain').style.display = 'none';
    Utils.el('tabCloud').style.display = 'none';
    Utils.el('tabSftp').style.display = 'none';
    Utils.el('tabMinecraft').style.display = 'none';
    Utils.el('tabSelfHost').style.display = 'none';
    Utils.el('tabMultiTerm').style.display = 'none';
    Utils.el('tabappsettings').style.display = 'none';
    if (Utils.el('tabAcceptServers')) Utils.el('tabAcceptServers').style.display = 'none';
    if (!this.consolePopout) DiscordRPC.updateserver(server.name);

    document.querySelectorAll('#serverNav .nav-item').forEach(item => {
      item.classList.add('hidden');
    });

    const navPlugins = Utils.el('navplugins');
    const navMods = Utils.el('navmods');

    if (server.type === 'Link') {
      Utils.el('topbarActions').style.display = 'none';
      Utils.el('topbarServerActions').style.display = 'none';
      Utils.el('topbarResources').style.display = 'none';
      Utils.el('backToServers').classList.remove('hidden');
      document.querySelectorAll('.server-page-tab').forEach(tab => tab.style.display = 'none');
      Utils.el('linkBrowserPage').style.display = 'flex';
      this.currentServerPage = 'linkBrowser';
      if (navPlugins) navPlugins.style.display = 'none';
      if (navMods) navMods.style.display = 'none';
      LinkBrowser.show(server);
      return;
    }

    if (server.type === 'Pterodactyl Admin') {
      document.querySelectorAll('#serverNav .nav-item[data-paneladmin]').forEach(item => {
        item.classList.remove('hidden');
      });
      Utils.el('topbarActions').style.display = 'none';
      Utils.el('topbarServerActions').style.display = 'none';
      Utils.el('topbarResources').style.display = 'none';
      document.querySelectorAll('#serverNav .nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.serverPage === 'paneloverview');
      });
      this.switchserverpage('paneloverview');
      if (navPlugins) navPlugins.style.display = 'none';
      if (navMods) navMods.style.display = 'none';
    } else if (server.type === 'VPS/VDS') {
      document.querySelectorAll('#serverNav .nav-item[data-vps]').forEach(item => {
        item.classList.remove('hidden');
      });
      Utils.el('topbarActions').style.display = 'none';
      Utils.el('topbarServerActions').style.display = 'none';
      Utils.el('topbarResources').style.display = 'none';
      Utils.el('pageTitle').style.display = 'none';
      Utils.el('vpsInfoCard').style.display = '';
      Servers.detectos(server);
      document.querySelectorAll('#serverNav .nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.serverPage === 'vpsConsole');
      });
      this.switchserverpage('vpsConsole');
      VPSConsole.init(server);
      if (navPlugins) navPlugins.style.display = 'none';
      if (navMods) navMods.style.display = 'none';
    } else if (server.type === 'PufferPanel') {
      document.querySelectorAll('#serverNav .nav-item[data-pufferpanel], #serverNav .nav-item#backToServers').forEach(item => item.classList.remove('hidden'));
      Utils.el('topbarActions').style.display = 'none';
      Utils.el('topbarServerActions').style.display = 'none';
      Utils.el('topbarResources').style.display = 'none';
      document.querySelectorAll('#serverNav .nav-item').forEach(item => item.classList.toggle('active', item.dataset.serverPage === 'console'));
      this.switchserverpage('console');
    } else {
      const selector = server.type === 'Calagopus'
        ? '#serverNav .nav-item[data-server-page="console"], #serverNav .nav-item[data-server-page="files"], #serverNav .nav-item[data-server-page="databases"], #serverNav .nav-item[data-server-page="schedules"], #serverNav .nav-item[data-server-page="users"], #serverNav .nav-item[data-server-page="backups"], #serverNav .nav-item[data-server-page="network"], #serverNav .nav-item[data-server-page="startup"], #serverNav .nav-item[data-server-page="mounts"], #serverNav .nav-item[data-server-page="settings"], #serverNav .nav-item[data-server-page="activity"], #serverNav .nav-item#backToServers'
        : '#serverNav .nav-item[data-pterodactyl]';
      document.querySelectorAll(selector).forEach(item => {
        item.classList.remove('hidden');
      });
      if (server.type === 'Calagopus') calagopusmounts.syncnav(server);
      if (server.type === 'Calagopus') calagopusactivity.permissionpromise = calagopusactivity.syncnav(server);
      const userslabel = Utils.el('server-users-label');
      if (userslabel) userslabel.textContent = server.type === 'Calagopus' ? 'Subusers' : 'Users';
      Utils.el('topbarActions').style.display = 'none';
      Utils.el('topbarServerActions').style.display = '';
      Utils.el('topbarResources').style.display = '';
      document.querySelectorAll('#serverNav .nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.serverPage === 'console');
      });
      const isNewPtero = !ServerConsole.server || ServerConsole.server.uuid !== server.uuid || ServerConsole.wsId === null;
      if (isNewPtero) Utils.el('consoleOutput').innerHTML = '';
      this.switchserverpage('console');
      ServerConsole.init(server);

      if (!this.consolePopout && server.type === 'Pterodactyl') Plugins.detect(server).then(() => {
        if (navPlugins) navPlugins.style.display = Plugins.hasplugins ? '' : 'none';
      });
      if (!this.consolePopout && server.type === 'Pterodactyl') Mods.detect(server).then(() => {
        if (navMods) navMods.style.display = Mods.hasmods ? '' : 'none';
      });
    }
  },

  _inwindowsmode() {
    return Windows.windows.length > 0;
  },

  async openconsoleinwindow() {
    const server = this.currentServer;
    if (!server || !['Pterodactyl', 'Calagopus', 'PufferPanel', 'VPS/VDS'].includes(server.type)) return;
    const id = server.secretId || server.uuid || server.id;
    if (!id || !window.electronAPI?.openconsolewindow) return;
    const result = await window.electronAPI.openconsolewindow(id);
    if (result?.ok) {
      if (server.type === 'VPS/VDS') VPSConsole.destroy();
      else if (server.type === 'PufferPanel') pufferpanel.stop_live();
      else ServerConsole.destroy();
      this.showserverlist();
    }
  },

  switchserverpage(page) {
    page = calagopussettings.guard(page);
    if (calagopusactivity.blocknavigation(page)) return;
    if (page !== 'files' && ServerFiles.editor) {
      ServerFiles.closeeditor();
    }
    if (page !== 'processes' && VPSProcesses.destroy) VPSProcesses.destroy();
    if (page !== 'logs' && VPSLogs.destroy) VPSLogs.destroy();
    if (page !== 'disk' && VPSDisk.destroy) VPSDisk.destroy();
    if (page !== 'vpsNet' && VPSNet.destroy) VPSNet.destroy();
    if (page !== 'ssl' && VPSSSL.destroy) VPSSSL.destroy();
    if (this.currentServer?.type === 'PufferPanel') pufferpanel.stop_live();
    this.currentServerPage = page;
    calagopusactivity.pagechanged(page);
    if (typeof CTRLPlugin !== 'undefined') {
      CTRLPlugin.emit('page:serverpage', { page, server: this.currentServer });
    }
    document.querySelectorAll('#serverNav .nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.serverPage === page);
    });
    document.querySelectorAll('.server-page-tab').forEach(tab => tab.style.display = 'none');
    document.querySelectorAll('[id^="tabServerPluginPage-"]').forEach(el => el.style.display = 'none');

    if (page && page.startsWith('panel')) {
      const paneltab = Utils.el('tab' + page);
      if (paneltab) paneltab.style.display = 'flex';
      adminpanel.load(page);
      return;
    }

    if (page && page.startsWith('plugin-')) {
      const pageId = page.slice(7);
      const pageConfig = CTRLPlugin._serverpages.find(p => p.id === pageId);
      if (pageConfig) {
        let container = Utils.el('tabServerPluginPage-' + pageId);
        if (!container) {
          container = document.createElement('div');
          container.id = 'tabServerPluginPage-' + pageId;
          container.className = 'server-page-tab plugin-page-container';
          container.style.padding = '20px';
          Utils.el('serverPage').appendChild(container);
        }
        container.className = 'server-page-tab plugin-page-container';
        container.style.padding = '20px';
        container.style.display = 'block';
        const cards = CardManager.getCards(pageId);
        if (cards.length > 0) {
          container.innerHTML = CardManager.renderPage(pageId, App.currentServer);
          CardManager.initPageEvents(pageId);
        } else if (typeof pageConfig.render === 'function') {
          container.innerHTML = pageConfig.render(App.currentServer);
          if (typeof pageConfig.onRender === 'function') {
            setTimeout(() => pageConfig.onRender(container, App.currentServer), 0);
          }
        }
      }
      return;
    }

    if (page === 'vpsConsole') {
      const tab = Utils.el('tabVPSConsole');
      if (tab) tab.style.display = 'flex';
      return;
    }

    const tab = Utils.el('tab' + page.charAt(0).toUpperCase() + page.slice(1));
    if (tab) tab.style.display = 'flex';
    if (this.currentServer?.type === 'PufferPanel') {
      if (tab) tab.style.display = 'none';
      pufferpanel.load_page(page, this.currentServer);
      return;
    }
    if (App.currentServer?.type === 'Calagopus') calagopussettings.updatebanner();

    const vpsTabMap = { vpsNet: 'tabVpsNet', ssl: 'tabSSL' };
    if (vpsTabMap[page]) {
      const vpsTab = Utils.el(vpsTabMap[page]);
      if (vpsTab) vpsTab.style.display = 'flex';
    }
    if (page === 'files' && App.currentServer) {
      if (App.currentServer.type !== 'Calagopus' || !calagopusactivity.usefileview()) ServerFiles.load(ServerFiles.currentPath || '/');
    }
    if (page === 'activity' && App.currentServer) {
      if (App.currentServer.type === 'Calagopus') calagopusactivity.load();
      else ServerActivity.load();
    }
    if (page === 'users' && App.currentServer) {
      if (App.currentServer.type === 'Calagopus') calagopussubusers.load();
      else ServerUsers.load();
    }
    if (page === 'databases' && App.currentServer) {
      if (App.currentServer.type === 'Calagopus') calagopusdatabases.load();
      else ServerDatabases.load();
    }
    if (page === 'schedules' && App.currentServer) {
      if (App.currentServer.type === 'Calagopus') calagopusschedules.load();
      else ServerSchedules.load();
    }
    if (page === 'keychain' && App.currentServer) ServerKeychain.load();
    if (page === 'startup' && App.currentServer) {
      if (App.currentServer.type === 'Calagopus') calagopusstartup.load();
      else ServerStartup.load();
    }
    if (page === 'network' && App.currentServer) {
      if (App.currentServer.type === 'Calagopus') calagopusnetwork.load();
      else ServerNetwork.load();
    }
    if (page === 'mounts' && App.currentServer?.type === 'Calagopus') calagopusmounts.load();
    if (page === 'backups' && App.currentServer) {
      if (App.currentServer.type === 'Calagopus') calagopusbackups.load();
      else ServerBackups.load();
    }
    if (page === 'settings' && App.currentServer) {
      if (App.currentServer.type === 'Calagopus') calagopussettings.load();
      else ServerSettings.load();
    }
    if (page === 'packages' && App.currentServer) Packages.load();
    if (page === 'info' && App.currentServer) VPSInfo.load();
    if (page === 'firewall' && App.currentServer) Firewall.load();
    if (page === 'vpsUsers' && App.currentServer) VPSUsers.load();
    if (page === 'cron' && App.currentServer) Cron.load();
    if (page === 'services' && App.currentServer) Services.load();
    if (page === 'autostart' && App.currentServer) Autostart.load();
    if (page === 'security' && App.currentServer) Security.load();
    if (page === 'processes' && App.currentServer) VPSProcesses.load();
    if (page === 'logs' && App.currentServer) VPSLogs.load();
    if (page === 'disk' && App.currentServer) VPSDisk.load();
    if (page === 'vpsNet' && App.currentServer) VPSNet.load();
    if (page === 'ssl' && App.currentServer) VPSSSL.load();
    if (page === 'docker' && App.currentServer) Docker.load();
    if (page === 'webServer' && App.currentServer) WebServer.load();
    if (page === 'plugins') {
      Plugins.init();
      Plugins.loadpopular();
      const input = Utils.el('pluginsearchinput');
      if (input) { input.value = ''; input.focus(); }
    }
    if (page === 'mods') {
      Mods.init();
      Mods.loadpopular();
      const input = Utils.el('modsearchinput');
      if (input) { input.value = ''; input.focus(); }
    }
  },

  async checkforupdate() {
    if (!window.electronAPI || !window.electronAPI.checkupdate) return;
    try {
      const result = await window.electronAPI.checkupdate();
      if (result && result.outdated) {
        Utils.el('updateBanner').style.display = 'flex';
      }
    } catch (e) {}
  },

  openautoupdate() {
    Modal.open(t('update.auto.title'), `
      <p style="font-size:14px;color:var(--text-secondary);margin-bottom:16px;">${t('update.auto.description')}</p>
      <button class="btn btn-secondary" id="autoUpdateDownload" style="margin-bottom:16px;">${t('update.auto.download')}</button>
      <input type="text" id="autoUpdatePath" class="form-input" placeholder="${Utils.escape(t('update.auto.placeholder'))}" style="width:100%;margin-bottom:12px;" autocomplete="off" spellcheck="false">
      <p id="autoUpdateStatus" style="font-size:13px;margin-bottom:20px;min-height:18px;"></p>
      <div class="modal-actions">
        <button class="btn btn-secondary" id="autoUpdateCancel">${t('modal.cancel')}</button>
        <button class="btn btn-secondary" id="autoUpdateCheck">${t('update.auto.check')}</button>
        <button class="btn btn-primary" id="autoUpdateDone" style="display:none;">${t('update.auto.done')}</button>
      </div>
    `);

    const input = Utils.el('autoUpdatePath');
    const status = Utils.el('autoUpdateStatus');
    const checkBtn = Utils.el('autoUpdateCheck');
    const doneBtn = Utils.el('autoUpdateDone');
    let validPath = null;

    const setStatus = (text, ok) => {
      status.textContent = text || '';
      status.style.color = ok === true ? '#22c55e' : ok === false ? '#ef4444' : 'var(--text-secondary)';
    };
    const errortext = (reason, vars) => {
      const key = {
        'empty': 'update.auto.error.empty',
        'not-found': 'update.auto.error.notfound',
        'not-file': 'update.auto.error.notfile',
        'wrong-type': 'update.auto.error.wrongtype',
        'spawn-failed': 'update.auto.error.spawnfailed'
      }[reason] || 'update.auto.error.spawnfailed';
      return t(key, vars);
    };

    Utils.el('autoUpdateDownload').addEventListener('click', () => {
      window.electronAPI.openexternal('https://github.com/CTRLServers/installer');
    });
    Utils.el('autoUpdateCancel').addEventListener('click', () => Modal.close());

    input.addEventListener('input', () => {
      validPath = null;
      doneBtn.style.display = 'none';
      checkBtn.style.display = '';
      setStatus('');
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') checkBtn.click();
    });

    checkBtn.addEventListener('click', async () => {
      const value = input.value.trim();
      validPath = null;
      doneBtn.style.display = 'none';
      if (!value) { setStatus(errortext('empty'), false); return; }
      if (!window.electronAPI || !window.electronAPI.checkinstaller) {
        setStatus(errortext('spawn-failed'), false);
        return;
      }
      checkBtn.disabled = true;
      setStatus(t('update.auto.checking'));
      try {
        const res = await window.electronAPI.checkinstaller(value);
        if (res && res.ok) {
          validPath = value;
          setStatus(t('update.auto.valid'), true);
          checkBtn.style.display = 'none';
          doneBtn.style.display = '';
        } else {
          setStatus(errortext(res && res.reason), false);
        }
      } catch (e) {
        setStatus(errortext('failed', { error: e.message }), false);
      } finally {
        checkBtn.disabled = false;
      }
    });

    doneBtn.addEventListener('click', async () => {
      if (!validPath) return;
      doneBtn.disabled = true;
      setStatus(t('update.auto.starting'));
      try {
        const res = await window.electronAPI.runinstallerupdate(validPath);
        if (res && res.ok) {
          Utils.el('updateBanner').style.display = 'none';
          let seconds = 10;
          Modal.open(t('update.auto.title'), `
            <p id="autoUpdateClosing" style="font-size:14px;color:var(--text-secondary);">${t('update.auto.closing', { seconds })}</p>
          `);
          const timer = setInterval(() => {
            seconds -= 1;
            if (seconds > 0) {
              const closing = Utils.el('autoUpdateClosing');
              if (closing) closing.textContent = t('update.auto.closing', { seconds });
            } else {
              clearInterval(timer);
              if (window.electronAPI && window.electronAPI.quitapp) window.electronAPI.quitapp();
            }
          }, 1000);
        } else {
          doneBtn.disabled = false;
          setStatus(errortext(res && res.reason), false);
        }
      } catch (e) {
        doneBtn.disabled = false;
        setStatus(errortext('failed', { error: e.message }), false);
      }
    });
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
