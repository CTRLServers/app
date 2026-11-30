const Servers = {
  list: [],
  folders: [],
  resources: {},
  vpsstats: {},
  _search: '',
  _filtertag: '',
  _filterfolder: '',
  _dragidx: -1,
  _didrag: false,
  _vpspollcount: 0,
  _selected: new Set(),

  init() {
    this.load();
    Utils.el('addServerBtn').addEventListener('click', () => this.openaddmodal());
    Utils.el('emptyAddBtn').addEventListener('click', () => this.openaddmodal());
    Utils.el('backToServers').addEventListener('click', (e) => {
      e.preventDefault();
      App.showserverlist();
    });
    document.addEventListener('click', (e) => this._onclick(e));
    document.addEventListener('keydown', (e) => {
      const locked = e.target.closest('.server-card-locked, .server-row-locked');
      if (locked && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        this.openserver(parseInt(locked.dataset.index, 10));
      }
    });
    document.addEventListener('contextmenu', (e) => this._oncontextmenu(e));
    const modalbody = Utils.el('modalBody');
    if (modalbody) modalbody.addEventListener('click', (e) => this._onmodalclick(e));
    const filterbar = Utils.el('dashboardFilterBar');
    if (filterbar) filterbar.addEventListener('click', (e) => this._onfilterclick(e));
    const workspaces = Utils.el('workspacesList');
    if (workspaces) workspaces.addEventListener('click', (e) => this._onworkspaceclick(e));
    const massbar = document.querySelector('.server-mass-actions');
    if (massbar) {
      massbar.addEventListener('click', (e) => this._onmassclick(e));
      massbar.addEventListener('change', (e) => {
        if (e.target.classList.contains('server-select-all')) {
          this.toggleselectall(e.target.checked);
        }
      });
    }
    document.querySelector('.workspaces-add')?.addEventListener('click', () => this.showcreatefolder());
    const searchinp = Utils.el('dashboardSearchInput');
    if (searchinp) searchinp.addEventListener('input', () => this.onsearch(searchinp.value));
    const viewtoggle = Utils.el('viewToggle');
    if (viewtoggle) {
      viewtoggle.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-view]');
        if (btn) this.setviewmode(btn.dataset.view);
      });
    }
    const tablewrap = Utils.el('serversTable');
    if (tablewrap) {
      tablewrap.addEventListener('change', (e) => {
        if (e.target.classList.contains('server-select-all')) this.toggleselectall(e.target.checked);
      });
    }
    this._viewmode = this._loadviewmode();
    this._vaultExpiryUnsubscribe = window.electronAPI?.onservervaullexpired?.((secretId) => this.handlevaultlocked(secretId));
    this._applyviewtoggle();
    document.querySelector('[data-action="export-servers"]')?.addEventListener('click', () => this.exportlist());
    document.querySelector('[data-action="import-servers"]')?.addEventListener('click', () => this.importlist());
    this._ensurectxmenu();
    this.renderworkspaces();
  },

  _serverkey(server) {
    return String(server.uuid || server.id);
  },

  _loadviewmode() {
    try {
      return localStorage.getItem('ctrlservers-viewmode') === 'table' ? 'table' : 'card';
    } catch (e) {
      return 'card';
    }
  },

  setviewmode(mode) {
    const next = mode === 'table' ? 'table' : 'card';
    if (this._viewmode === next) return;
    this._viewmode = next;
    try { localStorage.setItem('ctrlservers-viewmode', next); } catch (e) {}
    this._applyviewtoggle();
    this.rendercards();
  },

  _applyviewtoggle() {
    const wrap = Utils.el('viewToggle');
    if (!wrap) return;
    wrap.querySelectorAll('[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === this._viewmode);
    });
  },

  applylistdisplay(show) {
    const grid = Utils.el('serversGrid');
    const table = Utils.el('serversTable');
    const visible = show && this.list.length > 0;
    if (this._viewmode === 'table') {
      grid.style.display = 'none';
      if (table) table.style.display = visible ? '' : 'none';
    } else {
      grid.style.display = visible ? 'grid' : 'none';
      if (table) table.style.display = 'none';
    }
  },

  _barpct(pct) {
    return Math.min(pct, 100);
  },

  _setbarwidth(el, pct) {
    if (el) el.style.setProperty('--bar-pct', this._barpct(pct));
  },

  _onclick(e) {
    const sel = e.target.closest('.server-card-select') || e.target.closest('.server-row .file-checkbox');
    if (sel) {
      const host = sel.closest('.server-card') || sel.closest('.server-row');
      if (host) {
        e.preventDefault();
        e.stopPropagation();
        this.toggleselect(parseInt(host.dataset.index, 10));
      }
      return;
    }
    const power = e.target.closest('[data-power]');
    if (power) {
      e.stopPropagation();
      const host = power.closest('.server-card') || power.closest('.server-row');
      if (host) this.quickpower(parseInt(host.dataset.index, 10), power.dataset.power);
      return;
    }
    if (e.target.closest('.card-action-btn')) return;
    const card = e.target.closest('.server-card');
    if (card && !e.defaultPrevented) {
      this.openserver(parseInt(card.dataset.index, 10));
      return;
    }
    const row = e.target.closest('.server-row');
    if (row && !e.defaultPrevented) this.openserver(parseInt(row.dataset.index, 10));
  },

  _oncontextmenu(e) {
    const card = e.target.closest('.server-card') || e.target.closest('.server-row');
    if (!card || !card.closest('#serversGrid, #pinnedGrid, #serversTable')) return;
    e.preventDefault();
    this.opencontextmenu(e, parseInt(card.dataset.index, 10));
  },

  _onmassclick(e) {
    const btn = e.target.closest('[data-mass-action]');
    if (!btn) return;
    if (btn.dataset.massAction === 'delete') this.massdelete();
    else if (btn.dataset.massAction === 'clear') this.clearselection();
  },

  _onfilterclick(e) {
    const del = e.target.closest('.filter-pill-x');
    if (del) {
      e.stopPropagation();
      this.deletetag(decodeURIComponent(del.dataset.tag));
      return;
    }
    const pill = e.target.closest('.filter-pill[data-tag]');
    if (pill) this.setfiltertag(decodeURIComponent(pill.dataset.tag));
  },

  _onworkspaceclick(e) {
    const del = e.target.closest('.workspace-delete');
    if (del) {
      e.stopPropagation();
      this.deletefolder(decodeURIComponent(del.dataset.folder));
      return;
    }
    const item = e.target.closest('.workspace-item[data-folder]');
    if (item) this.setfilterfolder(decodeURIComponent(item.dataset.folder));
  },

  _onmodalclick(e) {
    const typeopt = e.target.closest('[data-add-type]');
    if (typeopt) {
      const t = typeopt.dataset.addType;
      if (t === 'pterodactyl') this.showpterodactylform();
      else if (t === 'calagopus') this.showcalagopusform();
      else if (t === 'pufferpanel') this.showpufferpanelform();
      else if (t === 'vps') this.showvpsform();
      else if (t === 'link') this.showlinkform();
      return;
    }
    const additem = e.target.closest('[data-add-select]');
    if (additem) {
      this.toggleaddselect(parseInt(additem.dataset.addSelect, 10));
      return;
    }
    const btn = e.target.closest('[data-modal-action]');
    if (!btn) return;
    const action = btn.dataset.modalAction;
    if (action === 'add-back' || action === 'ptero-back' || action === 'calagopus-back' || action === 'vps-back' || action === 'link-back') this.openaddmodal();
    else if (action === 'ptero-connect') this.fetchpterodactyl();
    else if (action === 'calagopus-connect') this.fetchcalagopus();
    else if (action === 'pufferpanel-connect') this.fetchpufferpanel();
    else if (action === 'open-admin-extension') window.electronAPI.openexternal('https://github.com/CTRLServers/adminextension');
    else if (action === 'ptero-select-back') this._addData?.type === 'Calagopus' ? this.showcalagopusform() : this._addData?.type === 'PufferPanel' ? this.showpufferpanelform() : this.showpterodactylform();
    else if (action === 'add-select-all') this.toggleaddall();
    else if (action === 'add-selected') this.addselected();
    else if (action === 'vps-add') this.addvps();
    else if (action === 'vps-all-keys') this.showallvpskeys();
    else if (action === 'link-add') this.addlink();
    else if (action === 'tag-cancel' || action === 'folder-cancel' || action === 'export-ok' || action === 'import-cancel') Modal.close();
    else if (action === 'tag-add') this.addtag();
    else if (action === 'folder-create') this.createfolder();
    else if (action === 'export-plain') this.downloadexport();
    else if (action === 'export-encrypted') this.showencryptedexport();
    else if (action === 'export-generate') this.generateexportpassword();
    else if (action === 'export-download') this.downloadexport(Utils.el('exportPassword')?.value);
    else if (action === 'import-decrypt') this.decryptimport();
    else if (action === 'vps-auth') this.togglevpsauth(btn.dataset.auth);
  },

  _ensurectxmenu() {
    if (this._ctxmenu) return this._ctxmenu;
    const menu = document.createElement('div');
    menu.className = 'context-menu';
    document.body.appendChild(menu);
    menu.addEventListener('click', (e) => this._onctxmenuclick(e));
    this._ctxmenu = menu;
    return menu;
  },

  _onctxmenuclick(e) {
    const btn = e.target.closest('[data-ctx]');
    if (!btn) return;
    e.stopPropagation();
    this._ctxmenu.classList.remove('active');
    const index = this._ctxindex;
    const action = btn.dataset.ctx;
    if (action === 'server-lock') this.lockserver(index);
    else if (action === 'server-relock') this.locknowserver(index);
    else if (action === 'server-remove-lock') this.removeserverlock(index);
    else if (action === 'server-unlock') this.unlockserver(index);
    else if (action === 'pin') this.togglepin(index);
    else if (action === 'tag') this.toggletag(index, this._ctxtags[parseInt(btn.dataset.tagIdx, 10)]);
    else if (action === 'newtag') this.showaddtag(index);
    else if (action === 'folder') this.movefolder(index, this._ctxfolders[parseInt(btn.dataset.folderIdx, 10)]);
    else if (action === 'folder-clear') this.movefolder(index, '');
    else if (action === 'clone') this.cloneserver(index);
    else if (action === 'delete') this.deleteserver(index);
  },

  async resolvevpsprivatekey(server) {
    return '';
  },

  _vphascredentials(server) {
    if (!server) return false;
    return Boolean(server.password || server.privateKey || server.hasPassword || server.hasPrivateKey || server.keySecretId);
  },

  _vpscommandneedsroot(command) {
    return /(^|[;&|]\s*)(apt(?:-get)?|dnf|yum|pacman|apk|emerge|systemctl|service|ufw|firewall-cmd|iptables|nft|useradd|userdel|usermod|deluser|chpasswd|kill\s+-|certbot|docker|journalctl|lastb|dmesg|find\s+\/|du\s+.*\/|tail\s+.*\/var\/log|cat\s+\/etc\/shadow)\b/.test(command);
  },

  _shellliteral(value) {
    return "'" + String(value).replace(/'/g, "'\\''") + "'";
  },

  _vpsresult(type, message) {
    return { stdout: '', stderr: message || '', exitCode: -1, error: { type, message: message || '' } };
  },

  _notifyvpscommand(server, result, page) {
    window.dispatchEvent(new CustomEvent('vps-command-result', { detail: { server, result, page } }));
    return result;
  },

  async _vpsconfig(server) {
    const cfg = { host: server.host, port: server.port || 22, username: server.username || 'root', secretId: server.secretId, keySecretId: server.keySecretId, authType: server.authType };
    return cfg;
  },

  async _execvpscommand(server, cfg, command) {
    const sessionId = typeof VPSConsole !== 'undefined' ? VPSConsole.getsessionid(server) : null;
    if (sessionId !== null && window.electronAPI.sshexecsession) {
      try {
        return await window.electronAPI.sshexecsession(sessionId, command);
      } catch (e) {
        const message = typeof e === 'string' ? e : (e?.message || String(e));
        if (!/SSH session is unavailable/i.test(message)) throw e;
      }
    }
    return await window.electronAPI.sshexec(cfg, command);
  },

  async execvps(server, command, options = {}) {
    if (!server) return this._vpsresult('connection', 'No VPS/VDS server is selected.');
    const finish = (result) => options.notify === false
      ? result
      : this._notifyvpscommand(server, result, options.page);
    let cfg;
    try {
      cfg = await this._vpsconfig(server);
    } catch (e) {
      return finish(this._vpsresult('connection', e?.message || String(e)));
    }

    const run = async (remoteCommand) => {
      try {
        return await this._execvpscommand(server, cfg, remoteCommand);
      } catch (e) {
        const message = typeof e === 'string' ? e : (e?.message || String(e));
        const type = /timed out after 60 seconds/i.test(message) ? 'timeout' : 'connection';
        return this._vpsresult(type, message);
      }
    };

    const needsRoot = options.root === true || (options.root !== false && this._vpscommandneedsroot(command));
    if (!needsRoot || (server.username || 'root') === 'root') {
      return finish(await run(command));
    }

    const password = server.password || '';
    const payload = "printf %s " + this._shellliteral(btoa(unescape(encodeURIComponent(command)))) + " | base64 -d | sh";
    const passPipe = "printf '%s\\n' " + this._shellliteral(password) + ' | ';

    const sudoresult = await run(passPipe + "sudo -S -p '' sh -c " + this._shellliteral(payload));
    if (sudoresult.error) return finish(sudoresult);
    const sudotext = ((sudoresult.stdout || '') + '\n' + (sudoresult.stderr || '')).toLowerCase();
    const sudodenied = /sudo:.*(password|sudoers|not allowed|not found|tty|authentication|conversation)|sorry, try again|may not run sudo/.test(sudotext);
    if (!sudodenied) {
      sudoresult.privilege = 'root';
      return finish(sudoresult);
    }

    const suresult = await run(passPipe + 'su - root -c ' + this._shellliteral(payload));
    if (suresult.error) return finish(suresult);
    const sutext = ((suresult.stdout || '') + '\n' + (suresult.stderr || '')).toLowerCase();
    const sudenied = /su:.*(authentication failure|permission denied|incorrect password)|authentication failure/.test(sutext);
    if (!sudenied) {
      suresult.privilege = 'root';
      return finish(suresult);
    }

    const result = await run(command);
    result.privilege = 'user';
    const combined = ((result.stdout || '') + '\n' + (result.stderr || '')).toLowerCase();
    if (result.exitCode !== 0 && /(permission denied|operation not permitted|must be root|not root|superuser)/.test(combined)) {
      result.error = { type: 'root', message: 'Oops... You must have Root permissions for this Tab.' };
    }
    return finish(result);
  },

  load() {
    const data = localStorage.getItem('ctrl_servers');
    this.list = Array.isArray(SecretStorage.loadedServers) ? SecretStorage.loadedServers : (data ? JSON.parse(data) : []);
    SecretStorage.loadedServers = null;
    const fd = localStorage.getItem('ctrl_folders');
    this.folders = fd ? JSON.parse(fd) : [];
    this._apikeycache = {};
  },

  clearapikeycache(server) {
    if (!server || !this._apikeycache) return;
    if (server.uuid) delete this._apikeycache[server.uuid];
    if (server.id) delete this._apikeycache[server.id];
    if (server.identifier) delete this._apikeycache[server.identifier];
  },

  async resolveapikey(server) {
    if (!server || !server.secretId) return '';
    return `ctrlservers-secret:${server.secretId}`;
  },

  save() {
    this.list.forEach(server => { if (!server.secretId) server.secretId = `server_${crypto.randomUUID()}`; });
    localStorage.setItem('ctrl_folders', JSON.stringify(this.folders));
    return SecretStorage.saveservers(this.list).then(publicServers => {
      this.list = publicServers;
      return publicServers;
    }).catch(error => {
      console.error('Unable to save server credentials securely:', error);
      throw error;
    });
  },

  geticon(server) {
    if (server.type === 'Pterodactyl' || server.type === 'Pterodactyl Admin') return '<img class="server-icon" src="assets/pterodactyl.png" alt="" />';
    if (server.type === 'Calagopus') return '<div class="server-icon server-icon-svg"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17V7l8-4 8 4v10l-8 4-8-4z"/><path d="M8 9l4-2 4 2v6l-4 2-4-2V9z"/><path d="M12 7v10"/></svg></div>';
    if (server.type === 'PufferPanel') return '<div class="server-icon server-icon-svg"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M7 3h7a5 5 0 0 1 0 10H9v8H7z"/><path d="M9 6h5a2 2 0 0 1 0 4H9z"/></svg></div>';
    if (server.type === 'Link') return '<div class="server-icon server-icon-svg"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></div>';
    if (server.type === 'VPS/VDS') {
      const os = (server.os || '').toLowerCase();
      const osMap = [
        ['debian', 'debian'], ['ubuntu', 'ubuntu'], ['centos', 'centos'],
        ['rocky', 'rockylinux'], ['almalinux', 'almalinux'], ['alpine', 'alpine'],
        ['arch', 'arch'], ['gentoo', 'gentoo'], ['fedora', 'fedora'],
        ['mint', 'mint'], ['rhel', 'rhel'], ['red hat', 'rhel'],
      ];
      for (const [key, file] of osMap) {
        if (os.includes(key)) return `<img class="server-icon" src="assets/${file}.png" alt="" />`;
      }
      return '<div class="server-icon server-icon-svg"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2" ry="2"/><rect x="2" y="14" width="20" height="8" rx="2" ry="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg></div>';
    }
    return '<div class="server-icon server-icon-svg"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2" ry="2"/><rect x="2" y="14" width="20" height="8" rx="2" ry="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg></div>';
  },

  async detectos(server) {
    if (server.type !== 'VPS/VDS' || server.os) return;
    if (!this._vphascredentials(server)) return;
    try {
      const cfg = await this._vpsconfig(server);
      const result = await this._execvpscommand(server, cfg, "cat /etc/os-release 2>/dev/null | grep PRETTY_NAME | cut -d= -f2 | tr -d '\"'");
      if (result && result.stdout && result.stdout.trim()) {
        server.os = result.stdout.trim();
        this.save();
      }
    } catch (e) {}
  },

  render() {
    const grid = Utils.el('serversGrid');
    const empty = Utils.el('emptyState');
    const showdashboard = typeof App === 'undefined' || (App.currentPage === 'dashboard' && !App.currentServer);
    this.renderfilterbar();
    if (this.list.length === 0) {
      empty.style.display = showdashboard ? 'flex' : 'none';
      grid.style.display = 'none';
      Utils.el('pinnedServers').style.display = 'none';
      Utils.el('serversTable').style.display = 'none';
    } else {
      empty.style.display = 'none';
      grid.style.display = showdashboard ? 'grid' : 'none';
      this.rendercards();
    }
  },

  onsearch(val) {
    this._search = (val || '').toLowerCase();
    this.rendercards();
  },

  togglepin(index) {
    const server = this.list[index];
    if (!server) return;
    server.pinned = !server.pinned;
    this.save();
    this.rendercards();
  },

  _filterlist() {
    let result = this.list;
    if (this._filterfolder) {
      result = result.filter(s => s.folder === this._filterfolder);
    }
    if (this._filtertag) {
      result = result.filter(s => (s.tags || []).includes(this._filtertag));
    }
    if (this._search) {
      const q = this._search;
      result = result.filter(s => {
        if (s.name.toLowerCase().includes(q)) return true;
        if ((s.tags || []).some(t => t.toLowerCase().includes(q))) return true;
        return false;
      });
    }
    return result;
  },

  async quickpower(index, signal) {
    const server = this.list[index];
    if (!server || !['Pterodactyl', 'Calagopus', 'PufferPanel'].includes(server.type)) return;
    if (server.type === 'PufferPanel') {
      try {
        await pufferpanel.action(server, signal);
        this.resources[server.uuid] = this.resources[server.uuid] || {};
        this.resources[server.uuid].state = signal === 'stop' ? 'stopping' : 'starting';
        this.updatecard(server.uuid);
      } catch (error) { Modal.alert('Power Error', error.message); }
      return;
    }
    if (!server.panelUrl) return;
    const apikey = await this.resolveapikey(server);
    if (!apikey) return;
    try {
      if (server.type === 'Calagopus') await Api.calagopuspower(server.panelUrl, apikey, server.uuid, signal);
      else await Api.power(server.panelUrl, apikey, server.uuid, signal);
      this.resources[server.uuid] = this.resources[server.uuid] || {};
      this.resources[server.uuid].state = signal === 'start' || signal === 'restart' ? 'starting' : 'stopping';
      this.updatecard(server.uuid);
      if (signal === 'start' || signal === 'restart') {
        this._pollafterpower(server.uuid, 0);
      }
      if (typeof CTRLPlugin !== 'undefined') {
        CTRLPlugin.emit('server:' + signal, { server, uuid: server.uuid });
      }
    } catch (e) {}
  },

  _pollafterpower(uuid, attempt) {
    if (attempt > 10) return;
    const delays = [2000, 3000, 3000, 4000, 5000, 5000, 5000, 5000, 5000, 5000];
    setTimeout(async () => {
    const server = this.list.find(s => s.uuid === uuid || String(s.id) === String(uuid));
      if (!server || !server.panelUrl) return;
      const apiKey = await this.resolveapikey(server);
      if (!apiKey) return;
      try {
        const data = server.type === 'Calagopus'
          ? await Api.fetchcalagopusresources(server.panelUrl, apiKey, uuid)
          : await Api.fetchresources(server.panelUrl, apiKey, uuid);
        const resources = server.type === 'Calagopus' ? data : data.resources;
        this.resources[uuid] = {
          state: server.type === 'Calagopus' ? resources.state : data.current_state,
          memory_bytes: resources.memory_bytes,
          memory_limit_bytes: resources.memory_limit_bytes,
          cpu: resources.cpu_absolute,
          disk_bytes: resources.disk_bytes,
          network: resources.network,
          uptime: resources.uptime
        };
        server.status = this.resources[uuid].state;
        this.save();
        this.updatecard(uuid);
        if (typeof CTRLPlugin !== 'undefined') CTRLPlugin.emit('_serverupdate', { uuid, resources: this.resources[uuid] });
        if (this.resources[uuid].state === 'running' || ['stopped', 'offline'].includes(this.resources[uuid].state)) return;
        this._pollafterpower(uuid, attempt + 1);
      } catch (e) {
        this._pollafterpower(uuid, attempt + 1);
      }
    }, delays[attempt] || 5000);
  },

  _instdrag(grid) {
    const cards = grid.querySelectorAll('.server-card');
    cards.forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        this._dragidx = parseInt(card.dataset.index, 10);
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', card.dataset.index);
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        this._dragidx = -1;
        grid.querySelectorAll('.server-card').forEach(c => c.classList.remove('drag-over'));
      });
      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const rect = card.getBoundingClientRect();
        const midX = rect.left + rect.width / 2;
        card.classList.remove('drag-over-left', 'drag-over-right');
        if (e.clientX < midX) {
          card.classList.add('drag-over-left');
        } else {
          card.classList.add('drag-over-right');
        }
      });
      card.addEventListener('dragleave', () => {
        card.classList.remove('drag-over-left', 'drag-over-right');
      });
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('drag-over-left', 'drag-over-right');
        const from = this._dragidx;
        const to = parseInt(card.dataset.index, 10);
        if (from === -1 || from === to || isNaN(to)) return;
        this._didrag = true;
        const fromSrv = this.list[from];
        const toSrv = this.list[to];
        const fromPinned = fromSrv.pinned;
        const toPinned = toSrv.pinned;
        const rect = card.getBoundingClientRect();
        const midX = rect.left + rect.width / 2;
        const insertAfter = e.clientX >= midX;
        if (fromPinned === toPinned) {
          this.list.splice(from, 1);
          let newIdx = this.list.indexOf(toSrv);
          if (insertAfter) newIdx++;
          this.list.splice(newIdx, 0, fromSrv);
        } else {
          fromSrv.pinned = toPinned;
          this.list.splice(from, 1);
          let newIdx = this.list.indexOf(toSrv);
          if (insertAfter) newIdx++;
          this.list.splice(newIdx, 0, fromSrv);
        }
        this.save();
        this.rendercards();
      });
    });
  },

  rendercards() {
    const grid = Utils.el('serversGrid');
    const pinnedSection = Utils.el('pinnedServers');
    const pinnedGrid = Utils.el('pinnedGrid');
    const tableWrap = Utils.el('serversTable');
    const showdashboard = typeof App === 'undefined' || (App.currentPage === 'dashboard' && !App.currentServer);
    const filtered = this._filterlist();

    if (this._viewmode === 'table') {
      pinnedSection.style.display = 'none';
      grid.style.display = 'none';
      if (showdashboard) {
        tableWrap.innerHTML = this._rendertable(filtered);
        tableWrap.style.display = '';
      } else {
        tableWrap.innerHTML = '';
        tableWrap.style.display = 'none';
      }
      this._syncselectall();
      this.updatemassbar();
      clearTimeout(this._vpsfetchtimer);
      this._vpsfetchtimer = setTimeout(() => this.fetchvpsstats(), 1500);
      return;
    }

    tableWrap.style.display = 'none';
    tableWrap.innerHTML = '';
    grid.style.display = showdashboard && this.list.length > 0 ? 'grid' : 'none';
    const pinned = filtered.filter(s => s.pinned);
    const unpinned = filtered.filter(s => !s.pinned);

    if (showdashboard && pinned.length > 0) {
      pinnedSection.style.display = '';
      pinnedGrid.innerHTML = pinned.map((server) => {
        const realindex = this.list.indexOf(server);
        return this._rendercard(server, realindex);
      }).join('');
      pinnedGrid.style.display = 'grid';
    } else {
      pinnedSection.style.display = 'none';
    }

    grid.innerHTML = unpinned.map((server) => {
      const realindex = this.list.indexOf(server);
      return this._rendercard(server, realindex);
    }).join('');
    this._instdrag(grid);
    if (pinned.length > 0) this._instdrag(pinnedGrid);
    this.updatemassbar();
    clearTimeout(this._vpsfetchtimer);
    this._vpsfetchtimer = setTimeout(() => this.fetchvpsstats(), 1500);
  },

  _rendercard(server, index) {
      if (server.locked) return `
      <div class="server-card server-card-locked" data-key="${Utils.escape(this._serverkey(server))}" data-index="${index}" role="button" tabindex="0">
        <div class="server-card-header">
          <div class="server-name-row">
            <span class="server-lock-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"></rect><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"></path></svg></span>
            <div class="server-name">${t('serverlock.cardtitle')}</div>
          </div>
        </div>
        <p>${t('serverlock.lockedcopy')}</p>
        <span class="server-lock-action">${t('serverlock.unlock')}</span>
      </div>`;
      const res = this.resources[server.uuid] || {};
      const memUsed = res.memory_bytes || 0;
      const memTotal = res.memory_limit_bytes || (server.limits?.memory || 0) * 1024 * 1024;
      const diskUsed = res.disk_bytes || 0;
      const diskTotal = (server.limits?.disk || 0) * 1024 * 1024;
      const cpu = res.cpu || 0;
      const state = res.state || server.status || 'offline';
      const ip = server.host || '-';
      const port = server.port || '';
      const key = this._serverkey(server);
      const isselected = this._selected.has(key);
      const cpupct = this._barpct(cpu);
      const rampct = this._barpct(memTotal > 0 ? (memUsed / memTotal) * 100 : 0);
      const diskpct = this._barpct(diskTotal > 0 ? (diskUsed / diskTotal) * 100 : 0);
      return `
      <div class="server-card${isselected ? ' selected' : ''}" draggable="true" data-key="${key}" data-uuid="${server.uuid || server.id || ''}" data-index="${index}">
        <div class="server-card-header">
          <div class="server-name-row">
            <label class="server-card-select">
              <input type="checkbox" ${isselected ? 'checked' : ''} />
              <span class="server-card-check"></span>
            </label>
            ${Servers.geticon(server)}
            <div class="server-name">${Utils.escape(server.name)}</div>
          </div>
          <div class="server-type">${Utils.escape(server.type)}</div>
        </div>
        ${server.description ? `<div class="server-desc">${Utils.escape(server.description)}</div>` : ''}
        <div class="server-details">
          <div class="server-info">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
            <span>${Utils.escape(ip)}${port ? ':' + port : ''}</span>
          </div>
          ${server.node ? `<div class="server-info">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="2" width="20" height="8" rx="2" ry="2" /><rect x="2" y="14" width="20" height="8" rx="2" ry="2" /><line x1="6" y1="6" x2="6.01" y2="6" /><line x1="6" y1="18" x2="6.01" y2="18" />
            </svg>
            <span>${Utils.escape(server.node)}</span>
          </div>` : ''}
        </div>
        ${server.type === 'Pterodactyl' || server.type === 'Calagopus' || server.type === 'PufferPanel' ? `
        <div class="server-stats">
          <div class="stat-row">
            <div class="stat-label">CPU</div>
            <div class="stat-bar-wrap"><div class="stat-bar" style="--bar-pct:${cpupct}"></div></div>
            <div class="stat-value">${cpu.toFixed(1)}%</div>
          </div>
          <div class="stat-row">
            <div class="stat-label">RAM</div>
            <div class="stat-bar-wrap"><div class="stat-bar" style="--bar-pct:${rampct}"></div></div>
            <div class="stat-value">${server.type === 'PufferPanel' ? Utils.formatbytes(memUsed) : `${Utils.formatbytes(memUsed)} / ${Utils.formatmb(server.limits?.memory)}`}</div>
          </div>
          ${server.type !== 'PufferPanel' ? `
          <div class="stat-row">
            <div class="stat-label">Disk</div>
            <div class="stat-bar-wrap"><div class="stat-bar" style="--bar-pct:${diskpct}"></div></div>
            <div class="stat-value">${Utils.formatbytes(diskUsed)} / ${Utils.formatmb(server.limits?.disk)}</div>
          </div>
          ` : ''}
        </div>` : ''}
        ${server.type === 'VPS/VDS' && this.vpsstats[server.id] ? this._rendervpsstats(this.vpsstats[server.id]) : ''}
        ${(server.tags && server.tags.length > 0) ? `<div class="server-card-tags">${server.tags.map(t => `<span class="server-tag" style="--tag-color:${this._tagcolor(t)}">${Utils.escape(t)}</span>`).join('')}</div>` : ''}
        <div class="server-card-footer">
          <div class="server-status">
            <span class="status-dot ${state}"></span>
            <span class="status-text">${Utils.statuslabel(state)}</span>
          </div>
          <div class="server-card-actions">
            ${res.uptime ? `<span class="status-uptime">${Utils.formatuptime(res.uptime)}</span>` : ''}
            ${((server.type === 'Pterodactyl' || server.type === 'Calagopus') && server.apiKey && server.panelUrl || server.type === 'PufferPanel') && (state === 'running' || state === 'stopped' || state === 'offline') ? `
              <button type="button" class="card-action-btn" data-power="start" data-action="start" title="${t('dashboard.start')}" ${state === 'running' ? 'disabled' : ''}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              </button>
              <button type="button" class="card-action-btn" data-power="restart" title="${t('dashboard.restart')}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
              </button>
              <button type="button" class="card-action-btn" data-power="stop" data-action="stop" title="${t('dashboard.stop')}" ${state === 'stopped' || state === 'offline' ? 'disabled' : ''}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>
              </button>
            ` : ''}
          </div>
        </div>
      </div>`;
  },

  async pollresources() {
    if (App.currentPage !== 'dashboard' || App.currentServer) return;
    const ptero = this.list.filter(s => s.type === 'Pterodactyl' && s.panelUrl);
    const calagopus = this.list.filter(s => s.type === 'Calagopus' && s.panelUrl);
    const puffer_servers = this.list.filter(server => server.type === 'PufferPanel' && server.panel_url);
    const vps = this.list.filter(s => s.type === 'VPS/VDS' && s.host && s.port);
    for (const server of ptero) {
      const apiKey = await this.resolveapikey(server);
      if (!apiKey) continue;
      try {
        const data = await Api.fetchresources(server.panelUrl, apiKey, server.uuid);
        this.resources[server.uuid] = {
          state: data.current_state,
          memory_bytes: data.resources.memory_bytes,
          cpu: data.resources.cpu_absolute,
          disk_bytes: data.resources.disk_bytes,
          uptime: data.resources.uptime
        };
        server.status = data.current_state;
        this.save();
        this.updatecard(server.uuid);
        if (typeof CTRLPlugin !== 'undefined') CTRLPlugin.emit('_serverupdate', { uuid: server.uuid, resources: this.resources[server.uuid] });
        if (App.currentServer?.uuid === server.uuid) {
          ServerConsole.updateresources(server.uuid);
        }
      } catch (e) {
        console.error('pollresources error for', server.name, e);
      }
    }
    for (const server of calagopus) {
      const apiKey = await this.resolveapikey(server);
      if (!apiKey) continue;
      try {
        const data = await Api.fetchcalagopusresources(server.panelUrl, apiKey, server.uuid);
        this.resources[server.uuid] = {
          state: data.state,
          memory_bytes: data.memory_bytes,
          memory_limit_bytes: data.memory_limit_bytes,
          cpu: data.cpu_absolute,
          disk_bytes: data.disk_bytes,
          network: data.network,
          uptime: data.uptime
        };
        server.status = data.state;
        this.save();
        this.updatecard(server.uuid);
      } catch (e) {
        console.error('pollresources error for', server.name, e);
      }
    }
    for (const server of puffer_servers) {
      const results = await Promise.allSettled([pufferpanel.status(server), pufferpanel.stats(server)]);
      const status = results[0].status === 'fulfilled' ? results[0].value : null;
      const stats = results[1].status === 'fulfilled' ? results[1].value : null;
      if (status || stats) {
        const previous = this.resources[server.uuid] || {};
        this.resources[server.uuid] = {
          ...previous,
          state: status ? status.installing ? 'starting' : status.running ? 'running' : 'offline' : previous.state || server.status || 'offline',
          memory_bytes: stats ? Number(stats.memory || 0) : previous.memory_bytes || 0,
          memory_limit_bytes: stats ? Number(stats.jvm?.heapTotal || 0) : previous.memory_limit_bytes || 0,
          cpu: stats ? Number(stats.cpu || 0) : previous.cpu || 0,
          disk_bytes: 0
        };
        server.status = this.resources[server.uuid].state;
        this.save();
        this.updatecard(server.uuid);
      } else {
        server.status = 'offline';
        this.updatecard(server.uuid);
      }
    }
    for (const server of vps) {
      try {
        const status = await window.electronAPI.checkvps(server.host, server.port);
        const prev = server.status;
        server.status = status === 'online' ? 'online' : 'offline';
        if (prev !== server.status) {
          this.save();
          this.updatecard(server.id);
          if (typeof CTRLPlugin !== 'undefined') CTRLPlugin.emit('_serverupdate', { uuid: server.id, resources: this.vpsstats[server.id] || {} });
        }
      } catch (e) {}
    }
    this._vpspollcount = (this._vpspollcount || 0) + 1;
    if (this._vpspollcount % 6 === 0) {
      this.fetchvpsstats();
    }
  },

  async fetchallfromapi() {
    const ptero = this.list.filter(s => s.type === 'Pterodactyl' && s.panelUrl);
    const panels = new Map();
    ptero.forEach(s => {
      const key = s.panelUrl;
      if (!panels.has(key)) panels.set(key, []);
      panels.get(key).push(s);
    });

    for (const [panelUrl, servers] of panels) {
      const apiKey = await this.resolveapikey(servers[0]);
      if (!apiKey) continue;
      try {
        const apiServers = await Api.fetchservers(panelUrl, apiKey);
        for (const saved of servers) {
          const api = apiServers.find(item => {
            const attributes = item.attributes || {};
            const savedids = [saved.identifier, saved.serveruuid, saved.uuid].filter(Boolean);
            return savedids.some(value => value === attributes.identifier || value === attributes.uuid || attributes.uuid?.startsWith(value));
          });
          if (api) {
            const a = api.attributes;
            const oldid = saved.uuid;
            saved.name = a.name || saved.name;
            saved.description = a.description || saved.description || '';
            saved.node = a.node || saved.node || '';
            saved.limits = a.limits || saved.limits;
            saved.allocations = (a.relationships?.allocations?.data || []).map(x => ({ id: x.attributes.id, ip: x.attributes.ip, port: x.attributes.port }));
            if (saved.allocations.length) {
              saved.host = saved.allocations[0].ip || saved.host;
              saved.port = saved.allocations[0].port || saved.port;
            }
            saved.serveruuid = a.uuid || saved.serveruuid || '';
            saved.identifier = a.identifier || saved.identifier || saved.uuid;
            saved.uuid = saved.identifier;
            if (oldid !== saved.uuid && App.currentServer === saved && typeof ServerConsole !== 'undefined') ServerConsole.credentialsChanged(saved, oldid);
          }
        }
      } catch (e) {
        console.error('fetchallfromapi error for panel', panelUrl, e);
      }
    }
    const calagopusPanels = new Map();
    this.list.filter(s => s.type === 'Calagopus' && s.panelUrl).forEach(s => {
      if (!calagopusPanels.has(s.panelUrl)) calagopusPanels.set(s.panelUrl, []);
      calagopusPanels.get(s.panelUrl).push(s);
    });
    for (const [panelUrl, servers] of calagopusPanels) {
      const apiKey = await this.resolveapikey(servers[0]);
      if (!apiKey) continue;
      try {
        const apiServers = await Api.fetchcalagopusservers(panelUrl, apiKey);
        for (const saved of servers) {
          const api = apiServers.find(item => item.uuid === saved.uuid || item.uuid_short === saved.uuid);
          if (!api) continue;
          saved.name = api.name || saved.name;
          saved.description = api.description || '';
          saved.node = api.node_name || saved.node || '';
          saved.limits = api.limits || saved.limits || {};
          saved.host = api.allocation?.ip_alias || api.allocation?.ip || saved.host;
          saved.port = api.allocation?.port || saved.port;
          saved.allocation = api.allocation || saved.allocation;
          saved.uuid = api.uuid;
        }
      } catch (e) {
        console.error('fetchallfromapi error for Calagopus panel', panelUrl, e);
      }
    }
    for (const saved of this.list.filter(server => server.type === 'PufferPanel' && server.panel_url)) {
      try {
        const data = await pufferpanel.server_info(saved);
        const remote = data.server || data;
        saved.name = remote.name || saved.name;
        saved.description = remote.type || saved.description || '';
        saved.host = remote.ip || saved.host;
        saved.port = remote.port || saved.port;
      } catch (error) {}
    }
    this.save();
    this.render();
  },

  updatecard(uuid) {
    const row = document.querySelector(`.server-row[data-uuid="${uuid}"]`);
    if (row) this._updaterow(row, uuid);
    const card = document.querySelector(`.server-card[data-uuid="${uuid}"]`);
    if (!card) return;
    const res = this.resources[uuid] || {};
    const server = this.list.find(s => s.uuid === uuid || String(s.id) === String(uuid));
    const state = res.state || (server ? server.status : '') || 'offline';

    const dot = card.querySelector('.status-dot');
    const text = card.querySelector('.status-text');
    if (dot) dot.className = 'status-dot ' + state;
    if (text) text.textContent = Utils.statuslabel(state);

    const uptime = card.querySelector('.status-uptime');
    if (uptime) uptime.textContent = Utils.formatuptime(res.uptime);

    const startbtn = card.querySelector('[data-action="start"]');
    const stopbtn = card.querySelector('[data-action="stop"]');
    if (startbtn) startbtn.disabled = state === 'running';
    if (stopbtn) stopbtn.disabled = state === 'stopped' || state === 'offline';

    if (server && (server.type === 'Pterodactyl' || server.type === 'Calagopus' || server.type === 'PufferPanel')) {
    const bars = card.querySelectorAll('.stat-row');
    const memUsed = res.memory_bytes || 0;
    const memTotal = res.memory_limit_bytes || (server.limits?.memory || 0) * 1024 * 1024;
    const diskUsed = res.disk_bytes || 0;
    const diskTotal = (server.limits?.disk || 0) * 1024 * 1024;
    const cpu = res.cpu || 0;

    if (bars[0]) {
      this._setbarwidth(bars[0].querySelector('.stat-bar'), cpu);
      bars[0].querySelector('.stat-value').textContent = cpu.toFixed(1) + '%';
    }
    if (bars[1]) {
      this._setbarwidth(bars[1].querySelector('.stat-bar'), memTotal > 0 ? (memUsed / memTotal) * 100 : 0);
      bars[1].querySelector('.stat-value').textContent = server.type === 'PufferPanel' ? Utils.formatbytes(memUsed) : Utils.formatbytes(memUsed) + ' / ' + Utils.formatmb(server.limits?.memory);
    }
    if (bars[2]) {
      this._setbarwidth(bars[2].querySelector('.stat-bar'), diskTotal > 0 ? (diskUsed / diskTotal) * 100 : 0);
      bars[2].querySelector('.stat-value').textContent = Utils.formatbytes(diskUsed) + ' / ' + Utils.formatmb(server.limits?.disk);
    }
    }

    const vpsCard = card.querySelector('.vps-stats');
    const st = server ? this.vpsstats[server.id] : null;
    if (vpsCard && st) {
      vpsCard.querySelector('.vps-stat-ram .vps-stat-val').textContent = Utils.formatbytes(st.memUsed) + ' / ' + Utils.formatbytes(st.memTotal);
      vpsCard.querySelector('.vps-stat-ram .vps-stat-bar').style.setProperty('--bar-pct', this._barpct(st.memTotal > 0 ? (st.memUsed / st.memTotal) * 100 : 0));
      vpsCard.querySelector('.vps-stat-disk .vps-stat-val').textContent = Utils.formatbytes(st.diskUsed) + ' / ' + Utils.formatbytes(st.diskTotal);
      vpsCard.querySelector('.vps-stat-disk .vps-stat-bar').style.setProperty('--bar-pct', this._barpct(st.diskTotal > 0 ? (st.diskUsed / st.diskTotal) * 100 : 0));
      vpsCard.querySelector('.vps-stat-swap .vps-stat-val').textContent = Utils.formatbytes(st.swapUsed) + ' / ' + Utils.formatbytes(st.swapTotal);
      vpsCard.querySelector('.vps-stat-swap .vps-stat-bar').style.setProperty('--bar-pct', this._barpct(st.swapTotal > 0 ? (st.swapUsed / st.swapTotal) * 100 : 0));
      vpsCard.querySelector('.vps-stat-load .vps-stat-val').textContent = st.load1.toFixed(2) + ' / ' + st.load5.toFixed(2) + ' / ' + st.load15.toFixed(2);
    }
  },

  _rendervpsstats(st) {
    const rampct = this._barpct(st.memTotal > 0 ? (st.memUsed / st.memTotal) * 100 : 0);
    const diskpct = this._barpct(st.diskTotal > 0 ? (st.diskUsed / st.diskTotal) * 100 : 0);
    const swappct = this._barpct(st.swapTotal > 0 ? (st.swapUsed / st.swapTotal) * 100 : 0);
    const loadpct = this._barpct((st.load1 / (st.cpus || 1)) * 100);
    return `
      <div class="server-stats vps-stats">
        <div class="stat-row vps-stat-ram">
          <div class="stat-label">RAM</div>
          <div class="stat-bar-wrap"><div class="vps-stat-bar stat-bar" style="--bar-pct:${rampct}"></div></div>
          <div class="vps-stat-val stat-value">${Utils.formatbytes(st.memUsed)} / ${Utils.formatbytes(st.memTotal)}</div>
        </div>
        <div class="stat-row vps-stat-disk">
          <div class="stat-label">Disk</div>
          <div class="stat-bar-wrap"><div class="vps-stat-bar stat-bar" style="--bar-pct:${diskpct}"></div></div>
          <div class="vps-stat-val stat-value">${Utils.formatbytes(st.diskUsed)} / ${Utils.formatbytes(st.diskTotal)}</div>
        </div>
        <div class="stat-row vps-stat-swap">
          <div class="stat-label">Swap</div>
          <div class="stat-bar-wrap"><div class="vps-stat-bar stat-bar" style="--bar-pct:${swappct}"></div></div>
          <div class="vps-stat-val stat-value">${Utils.formatbytes(st.swapUsed)} / ${Utils.formatbytes(st.swapTotal)}</div>
        </div>
        <div class="stat-row vps-stat-load">
          <div class="stat-label">Load</div>
          <div class="stat-bar-wrap"><div class="vps-stat-bar stat-bar" style="--bar-pct:${loadpct}"></div></div>
          <div class="vps-stat-val stat-value">${st.load1.toFixed(2)} / ${st.load5.toFixed(2)} / ${st.load15.toFixed(2)}</div>
        </div>
      </div>`;
  },

  async fetchvpsstats() {
    const vps = this.list.filter(s => s.type === 'VPS/VDS' && s.host && s.port);
    let changed = false;
    for (const server of vps) {
      try {
        if (!this._vphascredentials(server)) continue;
        const cfg = await this._vpsconfig(server);
        cfg.background = true;
        const cmd = "free -b | awk '/Mem:/{print $2,$3} /Swap:/{print $2,$3}' && df -B1 / | awk 'NR==2{print $2,$3}' && cat /proc/loadavg && nproc";
        const result = await this._execvpscommand(server, cfg, cmd);
        if (result && result.stdout) {
          const lines = result.stdout.trim().split('\n');
          const mem = lines[0]?.split(/\s+/) || [];
          const swap = lines[1]?.split(/\s+/) || [];
          const disk = lines[2]?.split(/\s+/) || [];
          const loadparts = lines[3]?.split(/\s+/) || [];
          const cpus = parseInt(lines[4]) || 1;
          this.vpsstats[server.id] = {
            memTotal: parseInt(mem[0]) || 0,
            memUsed: parseInt(mem[1]) || 0,
            swapTotal: parseInt(swap[0]) || 0,
            swapUsed: parseInt(swap[1]) || 0,
            diskTotal: parseInt(disk[0]) || 0,
            diskUsed: parseInt(disk[1]) || 0,
            load1: parseFloat(loadparts[0]) || 0,
            load5: parseFloat(loadparts[1]) || 0,
            load15: parseFloat(loadparts[2]) || 0,
            cpus: cpus,
            updated: Date.now()
          };
          changed = true;
        }
      } catch (e) {}
    }
    if (changed && App.currentPage === 'dashboard' && !App.currentServer) {
      this.rendercards();
    }
  },

  opencontextmenu(e, index) {
    e.stopPropagation();
    document.querySelectorAll('.context-menu.active').forEach(m => m.classList.remove('active'));
    const menu = this._ensurectxmenu();
    const server = this.list[index];
    if (!server) return;
    const tags = server.tags || [];
    const alltags = this._collecttags();
    this._ctxindex = index;
    this._ctxtags = alltags;
    this._ctxfolders = this.folders;
    const taghtml = alltags.length > 0
      ? alltags.map((t, ti) => `<button type="button" class="context-menu-item" data-ctx="tag" data-tag-idx="${ti}">
          <span class="ctx-tag-dot" style="--tag-dot:${this._tagcolor(t)}"></span>
          ${tags.includes(t) ? '✓ ' : ''}${Utils.escape(t)}
        </button>`).join('')
      : `<div class="context-menu-label">${t('dashboard.notags')}</div>`;
    const folderhtml = this.folders.length > 0
      ? this.folders.map((f, fi) => `<button type="button" class="context-menu-item" data-ctx="folder" data-folder-idx="${fi}">
          ${server.folder === f ? '✓ ' : ''}${Utils.escape(f)}
        </button>`).join('') + `<button type="button" class="context-menu-item" data-ctx="folder-clear">${t('dashboard.removefromfolder')}</button>`
      : '';
    if (server.locked) {
      menu.innerHTML = `
        <button type="button" class="context-menu-item" data-ctx="server-unlock">${t('serverlock.unlock')}</button>
        <div class="context-menu-separator"></div>
        <button type="button" class="context-menu-item danger" data-ctx="delete">${t('dashboard.delete')}</button>`;
    } else menu.innerHTML = `
      <button type="button" class="context-menu-item" data-ctx="${server.vaultProtected ? 'server-relock' : 'server-lock'}">
        ${server.vaultProtected ? t('serverlock.locknow') : t('serverlock.add')}
      </button>
      ${server.vaultProtected ? `<button type="button" class="context-menu-item" data-ctx="server-remove-lock">${t('serverlock.remove')}</button>` : ''}
      <div class="context-menu-separator"></div>
      <button type="button" class="context-menu-item" data-ctx="pin">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
        </svg>
        ${server.pinned ? t('dashboard.unpin') : t('dashboard.pin')}
      </button>
      <div class="context-menu-separator"></div>
      <div class="context-menu-label">${t('dashboard.tags')}</div>
      ${taghtml}
      <button type="button" class="context-menu-item" data-ctx="newtag">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
        ${t('dashboard.newtag')}
      </button>
      ${folderhtml ? `<div class="context-menu-separator"></div><div class="context-menu-label">${t('dashboard.folder')}</div>` + folderhtml : ''}
      <div class="context-menu-separator"></div>
      ${server.type === 'Pterodactyl' ? `
      <button type="button" class="context-menu-item" data-ctx="clone">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
        </svg>
        ${t('dashboard.clone')}
      </button>` : ''}
      <button type="button" class="context-menu-item danger" data-ctx="delete">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
        ${t('dashboard.delete')}
      </button>
    `;
    menu.style.left = e.clientX + 'px';
    menu.style.top = e.clientY + 'px';
    menu.classList.add('active');
    const close = (ev) => {
      if (!menu.contains(ev.target)) {
        menu.classList.remove('active');
        document.removeEventListener('click', close);
      }
    };
    setTimeout(() => document.addEventListener('click', close), 0);
  },

  openserver(index) {
    const server = this.list[index];
    if (!server) return;
    if (server.locked) return this.unlockserver(index);
    App.openserver(index);
  },

  lockserver(index) {
    const server = this.list[index];
    if (!server || server.locked) return;
    const keySecretId = server.keySecretId;
    const related = keySecretId && server.type === 'VPS/VDS'
      ? this.list.map((item, itemIndex) => ({ item, itemIndex })).filter(({ item, itemIndex }) => itemIndex === index || (item.type === 'VPS/VDS' && item.keySecretId === keySecretId && !item.locked && !item.vaultProtected))
      : [{ item: server, itemIndex: index }];
    const targets = [...new Map(related.map(({ item, itemIndex }) => [item.secretId, { server: item, itemIndex }])).values()];
    const passwordFields = targets.map(({ server: target }, targetIndex) => `
      <div class="server-lock-password-group">
        ${targets.length > 1 ? `<strong>${Utils.escape(target.name || target.type)}</strong>` : ''}
        <label class="server-lock-field"><span>${t('serverlock.password')}</span><input class="form-input" data-lock-password="${targetIndex}" type="password" autocomplete="new-password" /></label>
        <label class="server-lock-field"><span>${t('serverlock.confirm')}</span><input class="form-input" data-lock-confirm="${targetIndex}" type="password" autocomplete="new-password" /></label>
      </div>`).join('');
    Modal.open(t('serverlock.settitle'), `
      <p class="server-lock-copy">${t(targets.length > 1 ? 'serverlock.setbodyshared' : 'serverlock.setbody', { count: targets.length })}</p>
      ${passwordFields}
      <div class="server-lock-error" id="serverLockError" role="alert"></div>
      <div class="modal-actions"><button class="btn btn-secondary" id="serverLockCancel">${t('modal.cancel')}</button><button class="btn btn-primary" id="serverLockSubmit">${t('serverlock.add')}</button></div>
    `, 'server-lock-modal');
    Modal.closeguard = () => { Utils.el('modalBody')?.querySelectorAll('input[type="password"]').forEach(input => { input.value = ''; }); return true; };
    Utils.el('serverLockCancel').addEventListener('click', () => Modal.close());
    Utils.el('serverLockSubmit').addEventListener('click', async () => {
      const error = Utils.el('serverLockError');
      const entries = targets.map(({ server: target }, targetIndex) => ({
        server: target,
        password: Utils.el('modalBody').querySelector(`[data-lock-password="${targetIndex}"]`)?.value || ''
      }));
      for (let targetIndex = 0; targetIndex < targets.length; targetIndex++) {
        const password = Utils.el('modalBody').querySelector(`[data-lock-password="${targetIndex}"]`)?.value || '';
        const confirm = Utils.el('modalBody').querySelector(`[data-lock-confirm="${targetIndex}"]`)?.value || '';
        if (password.length < 7) { error.textContent = t('serverlock.minlength'); return; }
        if (password !== confirm) { error.textContent = t('serverlock.mismatch'); return; }
      }
      const submit = Utils.el('serverLockSubmit');
      submit.disabled = true;
      error.textContent = '';
      try {
        const lockedServers = await window.electronAPI.securestorelockservers(entries, this.list);
        lockedServers.forEach(locked => {
          const lockedIndex = this.list.findIndex(item => item.secretId === locked.secretId);
          if (lockedIndex >= 0) {
            const previous = this.list[lockedIndex];
            if (previous.type === 'PufferPanel' && typeof pufferpanel !== 'undefined') delete pufferpanel.token_cache[`${previous.panel_url}|${previous.client_id}`];
            this.list[lockedIndex] = locked;
          }
        });
        if (lockedServers.some(locked => App.currentServer?.secretId === locked.secretId)) App.showserverlist();
        await this.save();
        this.rendercards();
        Modal.close();
      } catch (e) {
        error.textContent = this.passwordauthmessage(e);
        submit.disabled = false;
      }
    });
    setTimeout(() => Utils.el('modalBody')?.querySelector('[data-lock-password]')?.focus(), 0);
  },

  async locknowserver(index) {
    const server = this.list[index];
    if (!server?.vaultProtected || server.locked) return;
    const secretId = server.secretId;
    this._applyvaultlocked(secretId);
    try {
      await window.electronAPI.securestorereclockserver(secretId);
      await this.save();
      this.rendercards();
    } catch (e) {
      const currentIndex = this.list.findIndex(item => item.secretId === secretId);
      if (currentIndex >= 0 && this.list[currentIndex]?.locked) this.list[currentIndex] = server;
      this.rendercards();
      Modal.alert(t('serverlock.unlocktitle'), e?.message || String(e));
    }
  },

  _applyvaultlocked(secretId) {
    const index = this.list.findIndex(server => server.secretId === secretId);
    if (index < 0 || this.list[index].locked) return false;
    const current = this.list[index];
    if (current.type === 'PufferPanel' && typeof pufferpanel !== 'undefined') {
      pufferpanel.stop_live();
      delete pufferpanel.token_cache[`${current.panel_url}|${current.client_id}`];
    }
    const windows = Windows.windows.filter(win => this.list[win.serverIndex]?.secretId === secretId).map(win => win.id);
    windows.forEach(id => Windows.close(id));
    this.list[index] = { id: secretId, secretId, name: 'Locked server', type: 'Locked', locked: true, vaultProtected: true };
    this.clearapikeycache(current);
    if (App.currentServer?.secretId === secretId) {
      if (typeof LinkBrowser !== 'undefined') LinkBrowser.hide();
      App.showserverlist();
    }
    this.rendercards();
    return true;
  },

  removeserverlock(index) {
    const server = this.list[index];
    if (!server?.vaultProtected || server.locked) return;
    Modal.open(t('serverlock.removetitle'), `
      <p class="server-lock-copy">${t('serverlock.removebody')}</p>
      <label class="server-lock-field"><span>${t('serverlock.password')}</span><input class="form-input" id="serverRemoveLockPassword" type="password" autocomplete="current-password" /></label>
      <div class="server-lock-error" id="serverRemoveLockError" role="alert"></div>
      <div class="modal-actions"><button class="btn btn-secondary" id="serverRemoveLockCancel">${t('modal.cancel')}</button><button class="btn btn-primary" id="serverRemoveLockSubmit">${t('serverlock.remove')}</button></div>
    `, 'server-lock-modal');
    Modal.closeguard = () => { const input = Utils.el('serverRemoveLockPassword'); if (input) input.value = ''; return true; };
    Utils.el('serverRemoveLockCancel').addEventListener('click', () => Modal.close());
    Utils.el('serverRemoveLockSubmit').addEventListener('click', async () => {
      const submit = Utils.el('serverRemoveLockSubmit');
      const error = Utils.el('serverRemoveLockError');
      submit.disabled = true;
      error.textContent = '';
      try {
        const restoredServer = await window.electronAPI.securestoreremoveserverlock(server.secretId, Utils.el('serverRemoveLockPassword').value);
        this.list[index] = restoredServer;
        Modal.close();
        this.rendercards();
        await this.save();
        this.rendercards();
      } catch (e) {
        error.textContent = this.passwordauthmessage(e);
        submit.disabled = false;
      }
    });
    setTimeout(() => Utils.el('serverRemoveLockPassword')?.focus(), 0);
  },

  passwordauthmessage(error) {
    const message = String(error?.message || error || '');
    if (message === 'AUTH_PASSWORD_INCORRECT') return t('serverlock.incorrect');
    const limited = message.match(/^AUTH_RATE_LIMIT:(\d+)$/);
    if (limited) return t('serverlock.retry', { seconds: limited[1] });
    return message || t('serverlock.incorrect');
  },

  unlockserver(index) {
    const server = this.list[index];
    if (!server?.locked) return;
    Modal.open(t('serverlock.unlocktitle'), `
      <p class="server-lock-copy">${t('serverlock.lockedcopy')}</p>
      <label class="server-lock-field"><span>${t('serverlock.password')}</span><input class="form-input" id="serverUnlockPassword" type="password" autocomplete="current-password" /></label>
      <div class="server-lock-error" id="serverUnlockError" role="alert"></div>
      <div class="modal-actions"><button class="btn btn-secondary" id="serverUnlockCancel">${t('modal.cancel')}</button><button class="btn btn-primary" id="serverUnlockSubmit">${t('serverlock.unlock')}</button></div>
    `, 'server-lock-modal');
    Modal.closeguard = () => { const input = Utils.el('serverUnlockPassword'); if (input) input.value = ''; return true; };
    Utils.el('serverUnlockCancel').addEventListener('click', () => Modal.close());
    Utils.el('serverUnlockSubmit').addEventListener('click', async () => {
      const submit = Utils.el('serverUnlockSubmit');
      const error = Utils.el('serverUnlockError');
      submit.disabled = true;
      error.textContent = '';
      try {
        const result = await window.electronAPI.securestoreunlockserver(server.secretId, Utils.el('serverUnlockPassword').value);
        this.list[index] = result.server;
        Modal.close();
        this.rendercards();
        App.openserver(index);
      } catch (e) {
        error.textContent = this.passwordauthmessage(e);
        submit.disabled = false;
      }
    });
    setTimeout(() => Utils.el('serverUnlockPassword')?.focus(), 0);
  },

  async handlevaultlocked(secretId) {
    if (!this._applyvaultlocked(secretId)) return;
    await this.save().catch(() => {});
    this.rendercards();
  },

  _collecttags() {
    const tags = new Set();
    this.list.forEach(s => (s.tags || []).forEach(t => tags.add(t)));
    return [...tags].sort();
  },

  _tagcolor(tag) {
    const palette = ['#3b82f6','#ef4444','#22c55e','#f59e0b','#a855f7','#ec4899','#14b8a6','#f97316','#6366f1','#84cc16'];
    let h = 0;
    for (let i = 0; i < tag.length; i++) h = tag.charCodeAt(i) + ((h << 5) - h);
    return palette[Math.abs(h) % palette.length];
  },

  toggletag(index, tag) {
    document.querySelectorAll('.context-menu.active').forEach(m => m.classList.remove('active'));
    const server = this.list[index];
    if (!server) return;
    if (!server.tags) server.tags = [];
    const i = server.tags.indexOf(tag);
    if (i >= 0) server.tags.splice(i, 1); else server.tags.push(tag);
    this.save();
    this.rendercards();
  },

  showaddtag(index) {
    document.querySelectorAll('.context-menu.active').forEach(m => m.classList.remove('active'));
    this._modaltagindex = index;
    Modal.open('New Tag', `
      <div class="form-group">
        <label class="form-label">Tag name</label>
        <input class="form-input" type="text" id="newTagInput" placeholder="e.g. production" autofocus />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-modal-action="tag-cancel">Cancel</button>
        <button type="button" class="btn btn-primary" data-modal-action="tag-add">Add</button>
      </div>
    `);
    setTimeout(() => { const inp = Utils.el('newTagInput'); if (inp) inp.focus(); }, 50);
  },

  addtag() {
    const val = Utils.el('newTagInput').value.trim().toLowerCase();
    if (!val) return;
    const server = this.list[this._modaltagindex];
    if (!server) return;
    if (!server.tags) server.tags = [];
    if (!server.tags.includes(val)) server.tags.push(val);
    this.save();
    this.renderfilterbar();
    this.rendercards();
    Modal.close();
  },

  movefolder(index, folder) {
    document.querySelectorAll('.context-menu.active').forEach(m => m.classList.remove('active'));
    const server = this.list[index];
    if (!server) return;
    server.folder = folder || undefined;
    this.save();
    this.renderfilterbar();
    this.rendercards();
  },

  showcreatefolder() {
    Modal.open('New Folder', `
      <div class="form-group">
        <label class="form-label">Folder name</label>
        <input class="form-input" type="text" id="newFolderInput" placeholder="e.g. Game Servers" autofocus />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-modal-action="folder-cancel">Cancel</button>
        <button type="button" class="btn btn-primary" data-modal-action="folder-create">Create</button>
      </div>
    `);
    setTimeout(() => { const inp = Utils.el('newFolderInput'); if (inp) inp.focus(); }, 50);
  },

  createfolder() {
    const val = Utils.el('newFolderInput').value.trim();
    if (!val) return;
    if (!this.folders.includes(val)) this.folders.push(val);
    this.save();
    this.renderfilterbar();
    this.renderworkspaces();
    Modal.close();
  },

  setfiltertag(tag) {
    this._filtertag = this._filtertag === tag ? '' : tag;
    this.renderfilterbar();
    this.rendercards();
  },

  setfilterfolder(folder) {
    if (App.currentPage !== 'dashboard') {
      Modal.alert('Workspace Filter', 'Go to the dashboard to filter by workspace.');
      return;
    }
    this._filterfolder = this._filterfolder === folder ? '' : folder;
    this.renderfilterbar();
    this.rendercards();
    this.renderworkspaces();
  },

  deletefolder(folder) {
    this.folders = this.folders.filter(f => f !== folder);
    this.list.forEach(s => { if (s.folder === folder) s.folder = undefined; });
    if (this._filterfolder === folder) this._filterfolder = '';
    this.save();
    this.renderfilterbar();
    this.rendercards();
    this.renderworkspaces();
  },

  renderworkspaces() {
    const list = Utils.el('workspacesList');
    if (!list) return;
    if (!this.folders.length) {
      list.innerHTML = '';
      return;
    }
    list.innerHTML = this.folders.map(f => {
      const count = this.list.filter(s => s.folder === f).length;
      const active = this._filterfolder === f ? ' active' : '';
      const enc = encodeURIComponent(f);
      return `<div class="workspace-item${active}" data-folder="${enc}">
        <div class="workspace-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
        </div>
        <div class="workspace-info">
          <div class="workspace-name">${Utils.escape(f)}</div>
          <div class="workspace-count">${count} server${count !== 1 ? 's' : ''}</div>
        </div>
        <button type="button" class="workspace-delete" data-folder="${enc}" title="Delete workspace">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>`;
    }).join('');
  },

  _rowdata(server) {
    const res = this.resources[server.uuid] || {};
    const admin = server.type === 'Pterodactyl Admin';
    const puffer = server.type === 'PufferPanel';
    const panel = server.type === 'Pterodactyl' || server.type === 'Calagopus' || puffer;
    const vps = server.type === 'VPS/VDS';
    const st = vps ? this.vpsstats[server.id] : null;
    const state = res.state || server.status || 'offline';
    const data = { cpu: '-', ram: '-', disk: '-', uptime: '-', status: state, state, actions: false };

    if (admin) {
      data.cpu = '-';
      data.ram = '-';
      data.disk = '-';
      data.uptime = '-';
      data.status = null;
      return data;
    }

    if (panel) {
      const memUsed = res.memory_bytes || 0;
      const diskUsed = res.disk_bytes || 0;
      data.cpu = (Number(res.cpu) || 0).toFixed(1) + '%';
      data.ram = puffer
        ? Utils.formatbytes(memUsed)
        : `${Utils.formatbytes(memUsed)} / ${Utils.formatmb(server.limits?.memory)}`;
      data.disk = puffer ? '-' : `${Utils.formatbytes(diskUsed)} / ${Utils.formatmb(server.limits?.disk)}`;
      data.uptime = res.uptime ? Utils.formatuptime(res.uptime) : '-';
      data.actions = (((server.type === 'Pterodactyl' || server.type === 'Calagopus') && server.apiKey && server.panelUrl) || puffer)
        && ['running', 'stopped', 'offline'].includes(state);
      return data;
    }

    if (vps) {
      data.status = server.status || 'offline';
      data.state = data.status;
      if (st) {
        data.ram = Utils.formatbytes(st.memUsed) + ' / ' + Utils.formatbytes(st.memTotal);
        data.disk = Utils.formatbytes(st.diskUsed) + ' / ' + Utils.formatbytes(st.diskTotal);
      }
    }

    return data;
  },

  _rowaddress(server) {
    if (server.host) {
      const port = server.port || '';
      return server.host + (port ? ':' + port : '');
    }
    if (server.panelUrl) {
      try { return new URL(server.panelUrl).host; } catch (e) {}
    }
    return '-';
  },

  _actionshtml(server, d) {
    if (!d.actions) return '<span class="srv-dash">-</span>';
    return `<div class="srv-actions">
      <button type="button" class="card-action-btn" data-power="start" data-action="start" title="${t('dashboard.start')}" ${d.state === 'running' ? 'disabled' : ''}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
      </button>
      <button type="button" class="card-action-btn" data-power="restart" title="${t('dashboard.restart')}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
      </button>
      <button type="button" class="card-action-btn" data-power="stop" data-action="stop" title="${t('dashboard.stop')}" ${d.state === 'stopped' || d.state === 'offline' ? 'disabled' : ''}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>
      </button>
    </div>`;
  },

  _dashcell(value) {
    return value === '-' || value === null || value === undefined
      ? '<span class="srv-dash">-</span>'
      : Utils.escape(String(value));
  },

  _renderrow(server, index) {
    if (server.locked) return `<tr class="server-row server-row-locked" data-key="${Utils.escape(this._serverkey(server))}" data-index="${index}" role="button" tabindex="0"><td colspan="9"><div class="server-lock-row"><span class="server-lock-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"></rect><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"></path></svg></span><strong>${t('serverlock.cardtitle')}</strong><span>${t('serverlock.lockedcopy')}</span><em>${t('serverlock.unlock')}</em></div></td></tr>`;
    const key = this._serverkey(server);
    const isselected = this._selected.has(key);
    const d = this._rowdata(server);
    return `
      <tr class="server-row${isselected ? ' selected' : ''}" data-key="${key}" data-uuid="${server.uuid || server.id || ''}" data-index="${index}">
        <td class="srv-cell srv-cell-check">
          <label class="file-checkbox">
            <input type="checkbox" ${isselected ? 'checked' : ''} />
            <span class="file-checkbox-mark"></span>
          </label>
        </td>
        <td class="srv-cell srv-cell-name">
          <div class="srv-name-wrap">${Servers.geticon(server)}<span class="srv-name">${Utils.escape(server.name)}</span></div>
        </td>
        <td class="srv-cell srv-cell-address">${this._dashcell(this._rowaddress(server))}</td>
        <td class="srv-cell srv-cell-status">
          ${d.status ? `<div class="srv-status"><span class="status-dot ${d.status}"></span><span class="status-text">${Utils.statuslabel(d.status)}</span></div>` : '<span class="srv-dash">-</span>'}
        </td>
        <td class="srv-cell srv-cell-cpu srv-cell-num">${this._dashcell(d.cpu)}</td>
        <td class="srv-cell srv-cell-ram srv-cell-num">${this._dashcell(d.ram)}</td>
        <td class="srv-cell srv-cell-disk srv-cell-num">${this._dashcell(d.disk)}</td>
        <td class="srv-cell srv-cell-uptime srv-cell-num">${this._dashcell(d.uptime)}</td>
        <td class="srv-cell srv-cell-actions">${this._actionshtml(server, d)}</td>
      </tr>`;
  },

  _rendertable(filtered) {
    const allselected = filtered.length > 0 && filtered.every(s => this._selected.has(this._serverkey(s)));
    const rows = filtered.map(server => this._renderrow(server, this.list.indexOf(server))).join('');
    const empty = filtered.length === 0 && this.list.length > 0;
    return `
      <table class="servers-table">
        <thead>
          <tr>
            <th class="srv-col-check">
              <label class="file-checkbox">
                <input type="checkbox" class="server-select-all" ${allselected ? 'checked' : ''} />
                <span class="file-checkbox-mark"></span>
              </label>
            </th>
            <th>${t('dashboard.h.name')}</th>
            <th>${t('dashboard.h.ip')}</th>
            <th>${t('dashboard.h.status')}</th>
            <th class="srv-col-num">CPU</th>
            <th class="srv-col-num">RAM</th>
            <th class="srv-col-num">Disk</th>
            <th class="srv-col-num">${t('dashboard.h.uptime')}</th>
            <th class="srv-col-actions">${t('dashboard.actions')}</th>
          </tr>
        </thead>
        <tbody>
          ${rows || (empty ? '<tr><td class="srv-empty" colspan="9">No servers match your search.</td></tr>' : '')}
        </tbody>
      </table>`;
  },

  _updaterow(row, uuid) {
    const server = this.list.find(s => s.uuid === uuid || String(s.id) === String(uuid));
    if (!server) return;
    const d = this._rowdata(server);
    const set = (sel, html) => {
      const cell = row.querySelector(sel);
      if (cell) cell.innerHTML = html;
    };
    set('.srv-cell-status', d.status
      ? `<div class="srv-status"><span class="status-dot ${d.status}"></span><span class="status-text">${Utils.statuslabel(d.status)}</span></div>`
      : '<span class="srv-dash">-</span>');
    set('.srv-cell-cpu', this._dashcell(d.cpu));
    set('.srv-cell-ram', this._dashcell(d.ram));
    set('.srv-cell-disk', this._dashcell(d.disk));
    set('.srv-cell-uptime', this._dashcell(d.uptime));

    const actioncell = row.querySelector('.srv-cell-actions');
    if (actioncell && !actioncell.querySelector('[data-power]') && d.actions) {
      actioncell.innerHTML = this._actionshtml(server, d);
    } else if (actioncell && actioncell.querySelector('[data-power]') && !d.actions) {
      actioncell.innerHTML = this._actionshtml(server, d);
    } else {
      const startbtn = row.querySelector('[data-action="start"]');
      const stopbtn = row.querySelector('[data-action="stop"]');
      if (startbtn) startbtn.disabled = d.state === 'running';
      if (stopbtn) stopbtn.disabled = d.state === 'stopped' || d.state === 'offline';
    }
  },


  deletetag(tag) {
    this.list.forEach(s => {
      if (s.tags) s.tags = s.tags.filter(t => t !== tag);
    });
    if (this._filtertag === tag) this._filtertag = '';
    this.save();
    this.renderfilterbar();
    this.rendercards();
  },

  renderfilterbar() {
    const bar = Utils.el('dashboardFilterBar');
    if (!bar) return;
    const showdashboard = typeof App === 'undefined' || (App.currentPage === 'dashboard' && !App.currentServer);
    bar.style.display = showdashboard ? '' : 'none';
    const tags = this._collecttags();
    let html = '';
    if (tags.length > 0) {
      html += tags.map(t => {
        const enc = encodeURIComponent(t);
        return `<button type="button" class="filter-pill tag-pill${this._filtertag === t ? ' active' : ''}" data-tag="${enc}">
          <span class="filter-pill-dot" style="--tag-dot:${this._tagcolor(t)}"></span>
          ${Utils.escape(t)}
          <span class="filter-pill-x" data-tag="${enc}" title="${t('dashboard.delete')}">&times;</span>
        </button>`;
      }).join('');
    }
    bar.innerHTML = html;
  },

  deleteserver(index) {
    document.querySelectorAll('.context-menu.active').forEach(m => m.classList.remove('active'));
    Modal.confirm(t('dashboard.delete'), t('dashboard.delete.confirm', { n: 1, plural: I18n.getlang() === 'ru' ? '' : 's' }), async () => {
      const server = this.list[index];
      if (server) this._selected.delete(this._serverkey(server));
      const remaining = this.list.filter((item, itemIndex) => itemIndex !== index);
      if (server) await window.electronAPI.securestoredeletevaults([server], remaining);
      this.list.splice(index, 1);
      await this.save();
      this.render();
      CTRLCloud.autosyncupload('delete');
    });
  },

  toggleselect(index) {
    const server = this.list[index];
    if (!server) return;
    const key = this._serverkey(server);
    if (this._selected.has(key)) this._selected.delete(key);
    else this._selected.add(key);
    const on = this._selected.has(key);
    document.querySelectorAll(`.server-card[data-key="${key}"], .server-row[data-key="${key}"]`).forEach(c => {
      c.classList.toggle('selected', on);
      const cb = c.querySelector('input[type="checkbox"]');
      if (cb) cb.checked = on;
    });
    this._syncselectall();
    this.updatemassbar();
  },

  toggleselectall(checked) {
    const filtered = this._filterlist();
    filtered.forEach(s => {
      const key = this._serverkey(s);
      if (checked) this._selected.add(key);
      else this._selected.delete(key);
    });
    this.rendercards();
    this.updatemassbar();
  },

  clearselection() {
    this._selected.clear();
    this.rendercards();
    this.updatemassbar();
  },

  _syncselectall() {
    const filtered = this._filterlist();
    const allselected = filtered.length > 0 && filtered.every(s => this._selected.has(this._serverkey(s)));
    document.querySelectorAll('.server-select-all').forEach(cb => { cb.checked = allselected; });
  },

  updatemassbar() {
    const bar = document.querySelector('.server-mass-actions');
    const count = bar?.querySelector('.mass-actions-count');
    if (!bar) return;
    bar.classList.toggle('is-hidden', this._selected.size === 0);
    if (count) count.textContent = t('dashboard.selected', { n: this._selected.size });
  },

  _ruplural(n) {
    if (I18n.getlang() !== 'ru') return n === 1 ? '' : 's';
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return '';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'а';
    return 'ов';
  },

  massdelete() {
    const count = this._selected.size;
    Modal.confirm(t('dashboard.delete'), t('dashboard.delete.confirm', { n: count, plural: this._ruplural(count) }), async () => {
      const removed = this.list.filter(s => this._selected.has(this._serverkey(s)));
      const remaining = this.list.filter(s => !this._selected.has(this._serverkey(s)));
      await window.electronAPI.securestoredeletevaults(removed, remaining);
      this.list = this.list.filter(s => !this._selected.has(this._serverkey(s)));
      this._selected.clear();
      await this.save();
      this.render();
      CTRLCloud.autosyncupload('delete');
    });
  },

  openaddmodal() {
    Modal.open(t('dashboard.addserver'), `
      <p class="modal-text">${t('add.selecttype')}</p>
      <div class="server-types">
        <div class="server-type-option" data-add-type="pterodactyl">
          <div class="server-type-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="2" width="20" height="8" rx="2" ry="2" /><rect x="2" y="14" width="20" height="8" rx="2" ry="2" /><line x1="6" y1="6" x2="6.01" y2="6" /><line x1="6" y1="18" x2="6.01" y2="18" />
            </svg>
          </div>
          <div class="server-type-info">
            <div class="server-type-name">Pterodactyl</div>
            <div class="server-type-desc">${t('add.pterodactyl.desc')}</div>
          </div>
        </div>
        <div class="server-type-option" data-add-type="calagopus">
          <div class="server-type-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17V7l8-4 8 4v10l-8 4-8-4z"/><path d="M8 9l4-2 4 2v6l-4 2-4-2V9z"/><path d="M12 7v10"/></svg>
          </div>
          <div class="server-type-info">
            <div class="server-type-name">Calagopus</div>
            <div class="server-type-desc">${t('add.calagopus.desc')}</div>
          </div>
        </div>
        <div class="server-type-option" data-add-type="pufferpanel">
          <div class="server-type-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 3h7a5 5 0 0 1 0 10H9v8H7z"/><path d="M9 6h5a2 2 0 0 1 0 4H9z"/></svg></div>
          <div class="server-type-info"><div class="server-type-name">PufferPanel</div><div class="server-type-desc">${t('add.pufferpanel.desc')}</div></div>
        </div>
        <div class="server-type-option" data-add-type="vps">
          <div class="server-type-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="4" y="4" width="16" height="16" rx="2" ry="2" /><rect x="9" y="9" width="6" height="6" /><line x1="9" y1="1" x2="9" y2="4" /><line x1="15" y1="1" x2="15" y2="4" /><line x1="9" y1="20" x2="9" y2="23" /><line x1="15" y1="20" x2="15" y2="23" />
            </svg>
          </div>
          <div class="server-type-info">
            <div class="server-type-name">VPS / VDS</div>
            <div class="server-type-desc">${t('add.vps.desc')}</div>
          </div>
        </div>
        <div class="server-type-option" data-add-type="link">
          <div class="server-type-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
          </div>
          <div class="server-type-info">
            <div class="server-type-name">Link Server</div>
            <div class="server-type-desc">${t('add.link.desc')}</div>
          </div>
        </div>
      </div>
    `);
  },

  async cloneserver(index) {
    const server = this.list[index];
    if (!server || (server.type !== 'Pterodactyl' && server.type !== 'Pterodactyl Admin')) return;
    if (!server.secretId) {
      Modal.alert('Unable to clone server', 'The saved API key is unavailable.');
      return;
    }
    this._cloneSourceId = server.secretId;
    this._cloneAdmin = server.type === 'Pterodactyl Admin';
    const apikey = `ctrlservers-secret:${server.secretId}`;
    this.showpterodactylform();
    const urlel = Utils.el('panelurl');
    const keyel = Utils.el('apikey');
    if (urlel) urlel.value = server.panelUrl || server.panel_url || '';
    if (keyel) keyel.value = apikey;
    this.updatepterodactylkeywarning();
  },

  showpterodactylform() {
    Modal.open('Pterodactyl', `
      <div class="form-group">
        <label class="form-label">${t('form.panelurl')}</label>
        <input class="form-input" type="url" id="panelurl" placeholder="https://panel.example.com" />
      </div>
      <div class="form-group">
        <label class="form-label">${t('form.apikey')}</label>
        <input class="form-input" type="password" id="apikey" placeholder="ptlc_..., ptla_..., hydro..., pacc..., rtlc... or any API key" oninput="Servers.updatepterodactylkeywarning()" />
        <div class="pterodactyl-key-warning" id="pterodactylkeywarning" style="display:none;">
          <strong>${t('form.key.warning.title')}</strong> ${t('form.key.warning.text')}
          <span>${t('form.key.warning.extension')}</span>
          <button type="button" class="pterodactyl-extension-link" data-modal-action="open-admin-extension">https://github.com/CTRLServers/adminextension</button>
        </div>
      </div>
      <div id="pterodactylerror"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-modal-action="ptero-back">${t('form.back')}</button>
        <button type="button" class="btn btn-primary" data-modal-action="ptero-connect">${t('form.connect')}</button>
      </div>
    `);
  },

  showcalagopusform() {
    Modal.open('Calagopus', `
      <div class="form-group">
        <label class="form-label">${t('form.panelurl')}</label>
        <input class="form-input" type="url" id="panelurl" placeholder="https://panel.example.com" />
      </div>
      <div class="form-group">
        <label class="form-label">${t('form.apikey')}</label>
        <input class="form-input" type="password" id="apikey" placeholder="Calagopus API key" />
      </div>
      <div id="pterodactylerror"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-modal-action="calagopus-back">${t('form.back')}</button>
        <button type="button" class="btn btn-primary" data-modal-action="calagopus-connect">${t('form.connect')}</button>
      </div>
    `);
  },

  showpufferpanelform() {
    Modal.open('PufferPanel', `
      <div class="form-group"><label class="form-label">${t('form.panelurl')}</label><input class="form-input" type="url" id="puffer_panel_url" placeholder="https://panel.example.com" /></div>
      <div class="form-group"><label class="form-label">${t('form.clientid')}</label><input class="form-input" id="puffer_client_id" autocomplete="off" /></div>
      <div class="form-group"><label class="form-label">${t('form.clientsecret')}</label><input class="form-input" type="password" id="puffer_client_secret" autocomplete="off" /></div>
      <div id="puffer_connect_error"></div>
      <div class="modal-actions"><button type="button" class="btn btn-secondary" data-modal-action="ptero-back">${t('form.back')}</button><button type="button" class="btn btn-primary" data-modal-action="pufferpanel-connect">${t('form.continue')}</button></div>
    `);
  },

  async fetchpufferpanel() {
    const panel_url = Utils.el('puffer_panel_url')?.value.trim();
    const client_id = Utils.el('puffer_client_id')?.value.trim();
    const client_secret = Utils.el('puffer_client_secret')?.value || '';
    const error_element = Utils.el('puffer_connect_error');
    if (!panel_url || !client_id || !client_secret) {
      if (error_element) error_element.innerHTML = `<div class="form-error">${t('form.key.required')}</div>`;
      return;
    }
    try {
      const normalized_url = pufferpanel.normalize_url(panel_url);
      const servers = await pufferpanel.list_servers(normalized_url, client_id, client_secret);
      this._addData = {
        type: 'PufferPanel',
        panel_url: normalized_url,
        client_id,
        client_secret,
        servers: servers.map(server => ({ attributes: { name: server.name, node: server.node?.name || `Node ${server.nodeId || ''}`, identifier: server.id, uuid: server.id }, puffer_server: server }))
      };
      this.showserverselect(this._addData.servers);
    } catch (error) {
      if (error_element) error_element.innerHTML = `<div class="form-error">${Utils.escape(error.message || 'Unable to connect to PufferPanel.')}</div>`;
    }
  },

  normalizepanelurl(value) {
    const parsed = new URL(String(value || '').trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Panel URL must use HTTP or HTTPS');
    parsed.hash = '';
    parsed.search = '';
    parsed.pathname = parsed.pathname.replace(/\/+$/, '');
    return parsed.href.replace(/\/+$/, '');
  },

  async fetchcalagopus() {
    const enteredurl = Utils.el('panelurl').value.trim();
    const apikey = Utils.el('apikey').value.trim();
    const errorbox = Utils.el('pterodactylerror');
    if (!enteredurl || !apikey) { errorbox.innerHTML = '<div class="error-msg">Fill all fields</div>'; return; }
    Utils.el('modalBody').innerHTML = '<div class="loading"><div class="spinner"></div><div class="loading-text">Fetching servers...</div></div>';
    let panelurl = enteredurl;
    try {
      const normalizedurl = this.normalizepanelurl(panelurl);
      const servers = await Api.fetchcalagopusservers(normalizedurl, apikey);
      const normalized = servers.map(s => ({ attributes: {
        uuid: s.uuid,
        identifier: s.uuid_short,
        name: s.name,
        description: s.description || '',
        node: s.node_name || '',
        limits: s.limits || {},
        allocation: s.allocation || null,
        feature_limits: s.feature_limits || {}
      }}));
      this._addData = { type: 'Calagopus', panelUrl: normalizedurl, apiKey: apikey, servers: normalized };
      this.showserverselect(normalized);
    } catch (e) {
      this.showcalagopusform();
      Utils.el('panelurl').value = panelurl;
      Utils.el('apikey').value = apikey;
      Utils.el('pterodactylerror').innerHTML = `<div class="error-msg">${Utils.escape(e.message)}</div>`;
    }
  },

  updatepterodactylkeywarning() {
    const warning = Utils.el('pterodactylkeywarning');
    const apikey = Utils.el('apikey')?.value.trim().toLowerCase() || '';
    if (warning) warning.style.display = apikey.startsWith('ptla_') ? 'flex' : 'none';
  },

  async fetchpterodactyl() {
    const enteredurl = Utils.el('panelurl').value.trim();
    const apikey = Utils.el('apikey').value.trim();
    const errorbox = Utils.el('pterodactylerror');
    if (!enteredurl || !apikey) { errorbox.innerHTML = '<div class="error-msg">Fill all fields</div>'; return; }

    Utils.el('modalBody').innerHTML = `<div class="loading"><div class="spinner"></div><div class="loading-text">${apikey.startsWith('ptla_') ? 'Connecting to panel...' : 'Fetching servers...'}</div></div>`;

    let panelurl = enteredurl;
    try {
      panelurl = this.normalizepanelurl(panelurl);
      const clonedAdminKey = this._cloneAdmin && this._cloneSourceId && apikey === `ctrlservers-secret:${this._cloneSourceId}`;
      if (apikey.startsWith('ptla_') || clonedAdminKey) {
        await this.addpterodactyladmin(panelurl, apikey);
        return;
      }
      const servers = await Api.fetchservers(panelurl, apikey);
      this._addData = { panelUrl: panelurl.replace(/\/+$/, ''), apiKey: apikey, servers };
      this.showserverselect(servers);
    } catch (e) {
      this.showpterodactylform();
      Utils.el('panelurl').value = panelurl;
      Utils.el('apikey').value = apikey;
      this.updatepterodactylkeywarning();
      const message = apikey.startsWith('ptla_') && e.status === 404
        ? 'CTRLServers Admin Extension was not found on this panel.'
        : e.message;
      Utils.el('pterodactylerror').innerHTML = `<div class="error-msg">${Utils.escape(message)}</div>`;
    }
  },

  async addpterodactyladmin(panelurl, apikey) {
    const normalizedurl = panelurl.replace(/\/+$/, '');
    if (this.list.some(server => server.type === 'Pterodactyl Admin' && server.panelUrl === normalizedurl)) {
      throw new Error('This panel is already added');
    }
    const information = await Api.adminrequest(normalizedurl, apikey, '/admin/gettitle');
    let host = normalizedurl.replace(/^https?:\/\//, '');
    try {
      host = new URL(normalizedurl).host;
    } catch (error) {}
    const cloneSourceId = /^ctrlservers-secret:(.+)$/.exec(apikey)?.[1];
    const server = {
      id: Date.now() + Math.random(),
      type: 'Pterodactyl Admin',
      name: information.title || host,
      description: 'Pterodactyl panel administration',
      panelUrl: normalizedurl,
      ...(cloneSourceId ? { secretId: `server_${crypto.randomUUID()}` } : { apiKey: apikey }),
      host,
      status: 'online'
    };
    this.list.push(server);
    if (cloneSourceId) {
      try { await window.electronAPI.securestorecopyserversecret(cloneSourceId, server.secretId, normalizedurl); }
      catch (error) {
        this.list = this.list.filter(item => item !== server);
        throw error;
      }
    }
    this._cloneSourceId = null;
    this._cloneAdmin = false;
    await this.save();
    this.render();
    CTRLCloud.autosyncupload('add');
    Modal.close();
  },

  showserverselect(servers) {
    this._addselected = new Set();
    Modal.open('Select Servers', `
      <p class="modal-hint">Found ${servers.length} server(s)</p>
      <div class="modal-toolbar">
        <button type="button" class="btn btn-sm btn-secondary" data-modal-action="add-select-all">Select All</button>
      </div>
      <div class="server-select-list">
        ${servers.map((s, i) => `
          <div class="server-select-item" data-add-select="${i}">
            <div class="server-checkbox">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="3"><polyline points="20 6 9 17 4 12" /></svg>
            </div>
            <div class="server-select-info">
              <div class="server-select-name">${Utils.escape(s.attributes.name)}</div>
              <div class="server-select-detail">${Utils.escape(s.attributes.node)} &middot; ${Utils.escape(s.attributes.identifier)}</div>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-modal-action="ptero-select-back">Back</button>
        <button type="button" class="btn btn-primary" data-modal-action="add-selected">Add Selected</button>
      </div>
    `);
  },

  toggleaddselect(i) {
    if (this._addselected.has(i)) this._addselected.delete(i);
    else this._addselected.add(i);
    document.querySelectorAll('.server-select-item').forEach((el, idx) => {
      el.classList.toggle('selected', this._addselected.has(idx));
    });
  },

  toggleaddall() {
    const items = document.querySelectorAll('.server-select-item');
    const all = this._addselected.size === items.length;
    items.forEach((el, i) => {
      if (all) this._addselected.delete(i);
      else this._addselected.add(i);
      el.classList.toggle('selected', this._addselected.has(i));
    });
  },

  async addselected() {
    const { type = 'Pterodactyl', panelUrl, apiKey, servers } = this._addData;
    if (!this._addselected.size) return;
    if (type === 'PufferPanel') {
      const encrypted_secret = this._addData.client_secret;
      for (const index of this._addselected) {
        const remote = servers[index]?.puffer_server;
        if (!remote) continue;
        const server_key = `${this._addData.panel_url}|${remote.id}`;
        if (this.list.some(server => server.type === 'PufferPanel' && server.server_key === server_key)) continue;
        this.list.push({
          id: Date.now() + Math.random(),
          type: 'PufferPanel',
          name: remote.name || remote.id,
          description: remote.type || '',
          panel_url: this._addData.panel_url,
          client_id: this._addData.client_id,
          client_secret: encrypted_secret,
          server_id: remote.id,
          server_key,
          uuid: server_key,
          host: remote.ip || new URL(this._addData.panel_url).hostname,
          port: remote.port || '',
          status: 'offline'
        });
      }
      this.save();
      this.render();
      CTRLCloud.autosyncupload('add');
      Modal.close();
      return;
    }
    const cloneSourceId = /^ctrlservers-secret:(.+)$/.exec(apiKey)?.[1];
    const clonedServers = [];
    for (const i of this._addselected) {
      const s = servers[i];
      if (!s) continue;
      const serverid = type === 'Calagopus' ? s.attributes.uuid : (s.attributes.identifier || s.attributes.uuid);
      const remoteids = [serverid, s.attributes.uuid, s.attributes.identifier].filter(Boolean);
      if (this.list.some(item => item.panelUrl === panelUrl && remoteids.some(value => [item.uuid, item.identifier, item.serveruuid].includes(value)))) continue;
      const alloc = type === 'Calagopus' ? s.attributes.allocation : s.attributes.relationships?.allocations?.data?.[0]?.attributes;
      const importedServer = {
        id: Date.now() + Math.random(),
        type,
        name: s.attributes.name,
        description: s.attributes.description || '',
        panelUrl,
        ...(cloneSourceId ? { secretId: `server_${crypto.randomUUID()}` } : { apiKey }),
        uuid: serverid,
        identifier: type === 'Calagopus' ? s.attributes.identifier : serverid,
        serveruuid: type === 'Calagopus' ? undefined : s.attributes.uuid,
        node: s.attributes.node,
        host: alloc?.ip_alias || alloc?.ip || panelUrl.replace(/^https?:\/\//, ''),
        port: alloc?.port || '',
        limits: s.attributes.limits || {},
        featurelimits: s.attributes.feature_limits || {},
        allocation: type === 'Calagopus' ? alloc : undefined,
        allocations: type === 'Calagopus' ? [] : (s.attributes.relationships?.allocations?.data || []).map(a => ({ id: a.attributes.id, ip: a.attributes.ip, port: a.attributes.port })),
        status: 'offline'
      };
      this.list.push(importedServer);
      if (cloneSourceId) clonedServers.push(importedServer);
    }
    try {
      for (const server of clonedServers) await window.electronAPI.securestorecopyserversecret(cloneSourceId, server.secretId, panelUrl);
    } catch (error) {
      const ids = new Set(clonedServers.map(server => server.secretId));
      this.list = this.list.filter(server => !ids.has(server.secretId));
      Modal.alert('Unable to clone server', error.message || String(error));
      return;
    }
    this._cloneSourceId = null;
    this._cloneAdmin = false;
    await this.save();
    this.render();
    this.fetchallfromapi();
    CTRLCloud.autosyncupload('add');
    Modal.close();
  },

  showvpsform() {
    const keys = ServerKeychain.keys || [];
    const showLimit = 20;
    const hasMore = keys.length > showLimit;

    let keyOptions = '<option value="">Select a key...</option>';
    const keysToShow = hasMore ? keys.slice(0, showLimit) : keys;
    keysToShow.forEach((key, i) => {
      keyOptions += `<option value="${i}">${Utils.escape(key.name)}</option>`;
    });

    Modal.open('VPS / VDS', `
      <div class="form-group"><label class="form-label">Server Name</label><input class="form-input" type="text" id="vpsName" placeholder="My VPS" /></div>
      <div class="form-group"><label class="form-label">IP Address</label><input class="form-input" type="text" id="vpsIp" placeholder="192.168.1.1" /></div>
      <div class="form-group"><label class="form-label">Port</label><input class="form-input" type="number" id="vpsPort" value="22" /></div>
      <div class="form-group"><label class="form-label">Username</label><input class="form-input" type="text" id="vpsUser" placeholder="root" value="root" /></div>
      <div class="form-group">
        <label class="form-label">Authentication</label>
        <div class="vps-auth-toggle">
          <button type="button" class="vps-auth-btn active" id="vpsAuthPassword" data-modal-action="vps-auth" data-auth="password">Password</button>
          <button type="button" class="vps-auth-btn" id="vpsAuthKey" data-modal-action="vps-auth" data-auth="key">Key</button>
        </div>
      </div>
      <div class="form-group" id="vpsPasswordField">
        <label class="form-label">Password</label>
        <input class="form-input" type="password" id="vpsPassword" placeholder="SSH password" />
      </div>
      <div class="form-group is-hidden" id="vpsKeyField">
        <label class="form-label">SSH Key</label>
        <select class="form-input" id="vpsKeySelect">${keyOptions}</select>
        ${hasMore ? `<button type="button" class="btn btn-sm btn-secondary vps-key-more" data-modal-action="vps-all-keys">Show all ${keys.length} keys</button>` : ''}
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-modal-action="vps-back">Back</button>
        <button type="button" class="btn btn-primary" data-modal-action="vps-add">Add</button>
      </div>
    `);
  },

  togglevpsauth(type) {
    const pwbtn = Utils.el('vpsAuthPassword');
    const keybtn = Utils.el('vpsAuthKey');
    const pwfield = Utils.el('vpsPasswordField');
    const keyfield = Utils.el('vpsKeyField');
    if (type === 'key') {
      pwbtn.classList.remove('active');
      keybtn.classList.add('active');
      pwfield.classList.add('is-hidden');
      keyfield.classList.remove('is-hidden');
    } else {
      keybtn.classList.remove('active');
      pwbtn.classList.add('active');
      keyfield.classList.add('is-hidden');
      pwfield.classList.remove('is-hidden');
    }
  },

  showallvpskeys() {
    const keys = ServerKeychain.keys || [];
    const select = Utils.el('vpsKeySelect');
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">Select a key...</option>';
    keys.forEach((key, i) => {
      select.innerHTML += `<option value="${i}" ${String(i) === current ? 'selected' : ''}>${Utils.escape(key.name)}</option>`;
    });
    const btn = select.parentElement.querySelector('.btn');
    if (btn) btn.remove();
  },

  addvps() {
    const name = Utils.el('vpsName').value.trim();
    const ip = Utils.el('vpsIp').value.trim();
    const port = Utils.el('vpsPort').value.trim() || '22';
    const username = Utils.el('vpsUser').value.trim() || 'root';
    const authType = Utils.el('vpsAuthKey').classList.contains('active') ? 'key' : 'password';

    if (!name || !ip) return;

    const server = {
      id: Date.now(),
      type: 'VPS/VDS',
      name,
      host: ip,
      port,
      username,
      authType,
      ...(authType === 'key' ? { keySecretId: ServerKeychain.keys[parseInt(Utils.el('vpsKeySelect').value)]?.secretId } : {}),
      status: 'offline'
    };

    if (authType === 'password') {
      server.password = Utils.el('vpsPassword').value;
    } else {
      const keyIdx = parseInt(Utils.el('vpsKeySelect').value);
      if (!isNaN(keyIdx) && ServerKeychain.keys[keyIdx]) {
        server.keyIndex = keyIdx;
      } else {
        return;
      }
    }

    this.list.push(server);
    this.save();
    this.render();
    CTRLCloud.autosyncupload('add');
    Modal.close();
  },

  showlinkform() {
    Modal.open('Link Server', `
      <div class="form-group"><label class="form-label">Server Name</label><input class="form-input" type="text" id="linkName" placeholder="My Server" /></div>
      <div class="form-group"><label class="form-label">Link URL</label><input class="form-input" type="url" id="linkUrl" placeholder="https://example.com" /></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-modal-action="link-back">Back</button>
        <button type="button" class="btn btn-primary" data-modal-action="link-add">Add</button>
      </div>
    `);
  },

  addlink() {
    const name = Utils.el('linkName').value.trim();
    const url = Utils.el('linkUrl').value.trim();
    if (!name || !url) return;
    this.list.push({ id: Date.now(), type: 'Link', name, host: url, status: 'offline' });
    this.save(); this.render(); CTRLCloud.autosyncupload('add'); Modal.close();
  },

  _buildsshconfig(server) {
    return {
      host: server.host,
      port: parseInt(server.port) || 22,
      username: server.username || 'root',
      authType: server.authType === 'key' ? 'privateKey' : 'password',
      secretId: server.secretId,
      keySecretId: server.keySecretId,
      privateKey: '',
      publicKey: ''
    };
  },

  openssh(index) {
    const server = this.list[index];
    if (!server || server.type !== 'VPS/VDS') return;

    const config = this._buildsshconfig(server);
    window.electronAPI.sshopencmd(config).then(result => {
      if (result?.keyFile) this._showsshkeymodal(result.keyFile, result.pubFile);
    }).catch(err => Modal.alert('SSH Error', 'Failed to open SSH session: ' + (err.message || err)));
  },

  _showsshkeymodal(keyFile, pubFile) {
    Modal.open('SSH Key Files Created', `
      <p class="modal-text-sm" style="margin-bottom:16px;">I have created new files on your computer.</p>
      <p class="modal-text-sm" style="margin-bottom:12px;">Here are paths to them:</p>
      <div class="form-group" style="margin-bottom:12px;">
        <label class="form-label">Private Key</label>
        <div class="password-reveal-wrap">
          <input class="form-input" type="text" value="${Utils.escape(keyFile)}" readonly style="font-family:monospace;font-size:12px;padding-right:56px;" />
          <button type="button" class="password-copy-btn" onclick="navigator.clipboard.writeText('${Utils.escape(keyFile)}')" style="position:absolute;right:30px;top:50%;transform:translateY(-50%);" title="Copy path">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
          <button type="button" class="password-copy-btn" onclick="window.electronAPI.openinexplorer('${Utils.escape(keyFile)}')" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);" title="Open in Explorer">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </button>
        </div>
      </div>
      ${pubFile ? `<div class="form-group" style="margin-bottom:16px;">
        <label class="form-label">Public Key</label>
        <div class="password-reveal-wrap">
          <input class="form-input" type="text" value="${Utils.escape(pubFile)}" readonly style="font-family:monospace;font-size:12px;padding-right:56px;" />
          <button type="button" class="password-copy-btn" onclick="navigator.clipboard.writeText('${Utils.escape(pubFile)}')" style="position:absolute;right:30px;top:50%;transform:translateY(-50%);" title="Copy path">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
          <button type="button" class="password-copy-btn" onclick="window.electronAPI.openinexplorer('${Utils.escape(pubFile)}')" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);" title="Open in Explorer">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </button>
        </div>
      </div>` : ''}
      <p class="modal-text-sm" style="color:#f59e0b;font-weight:500;">Don't forget to delete them after you ended up working with your SSH session!</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-primary" onclick="Modal.close()">Got it</button>
      </div>
    `);
  },

  _showsshpasswordmodal(server) {
    const user = server.username || 'root';
    const host = server.host;
    const port = server.port || '22';
    Modal.open('Open SSH Connection', `
      <p class="modal-text-sm">A new CMD will open right now. This is your SSH window but in CMD, it will request for password.</p>
      <div class="form-group" style="margin-top:16px;">
        <label class="form-label">Password</label>
        <div class="password-reveal-wrap">
          <input class="form-input" type="password" id="sshPasswordModal" value="${Utils.escape(server.password || '')}" readonly />
          <button type="button" class="password-reveal-btn" onclick="const inp=this.previousElementSibling;inp.type=inp.type==='password'?'text':'password'">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button type="button" class="password-copy-btn" onclick="navigator.clipboard.writeText(document.getElementById('sshPasswordModal').value)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button type="button" class="btn btn-primary" id="sshOpenBtn">Open CMD</button>
      </div>
    `);
    setTimeout(() => {
      const openBtn = Utils.el('sshOpenBtn');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          const config = {
            host: server.host,
            port: parseInt(server.port) || 22,
            username: server.username || 'root',
            authType: 'password',
            password: server.password || ''
          };
          window.electronAPI.sshopencmd(config).then(() => {
            Modal.close();
          }).catch(err => {
            Modal.close();
            Modal.alert('SSH Error', 'Failed to open SSH session: ' + (err.message || err));
          });
        });
      }
    }, 0);
  },

  openscpmodal(index) {
    const server = this.list[index];
    if (!server || server.type !== 'VPS/VDS') return;

    const user = server.username || 'root';
    const host = server.host;
    const port = server.port || '22';

    Modal.open('Copy File via SCP', `
      <p class="modal-text-sm">Download a file from your VPS using SCP.</p>
      <div class="form-group" style="margin-top:16px;">
        <label class="form-label">Remote file path (on VPS)</label>
        <input class="form-input" type="text" id="scpRemotePath" placeholder="/var/www/html/index.php" />
      </div>
      <div class="form-group">
        <label class="form-label">Local save path (on your PC)</label>
        <div class="password-reveal-wrap">
          <input class="form-input" type="text" id="scpLocalPath" placeholder="C:\\Users\\${user}\\Desktop\\index.php" style="padding-right:36px;" />
          <button type="button" class="password-copy-btn" id="scpBrowseBtn" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);" title="Browse...">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </button>
        </div>
      </div>
          <div id="scpError" style="color:#ef4444;font-size:13px;margin-top:8px;display:none;"></div>
          <div id="scpSuccess" style="color:#22c55e;font-size:13px;margin-top:8px;display:none;"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button type="button" class="btn btn-primary" id="scpDownloadBtn">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Download
        </button>
      </div>
    `);

    setTimeout(() => {
      const dlBtn = Utils.el('scpDownloadBtn');
      const browseBtn = Utils.el('scpBrowseBtn');
      if (browseBtn) {
        browseBtn.addEventListener('click', async () => {
          const current = Utils.el('scpLocalPath').value.trim();
          const filePath = await window.electronAPI.showsavedialog(current);
          if (filePath) Utils.el('scpLocalPath').value = filePath;
        });
      }
      if (dlBtn) {
        dlBtn.addEventListener('click', async () => {
          const remotePath = Utils.el('scpRemotePath').value.trim();
          const localPath = Utils.el('scpLocalPath').value.trim();
          const errEl = Utils.el('scpError');
          const okEl = Utils.el('scpSuccess');

          if (!remotePath || !localPath) {
            errEl.textContent = 'Please fill both fields.';
            errEl.style.display = '';
            okEl.style.display = 'none';
            return;
          }

          dlBtn.disabled = true;
          dlBtn.innerHTML = '<span class="spinner-sm"></span> Copying...';
          errEl.style.display = 'none';
          okEl.style.display = 'none';

          const config = this._buildsshconfig(server);

          if (!this._vphascredentials(server)) {
            dlBtn.disabled = false;
            dlBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download';
            this._showscppasswordmodal(server, remotePath, localPath);
            return;
          }

          try {
            await window.electronAPI.scpcopy(config, remotePath, localPath);
            okEl.textContent = 'File downloaded successfully!';
            okEl.style.display = '';
            errEl.style.display = 'none';
          } catch (err) {
            errEl.textContent = 'SCP Error: ' + (err.message || err);
            errEl.style.display = '';
            okEl.style.display = 'none';
          } finally {
            dlBtn.disabled = false;
            dlBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download';
          }
        });
      }
    }, 0);
  },

  _showscppasswordmodal(server, remotePath, localPath) {
    Modal.open('SCP Password Required', `
      <p class="modal-text-sm">No saved credentials were found for this server. Enter the password to continue the SCP copy.</p>
      <div class="form-group" style="margin-top:16px;">
        <label class="form-label">Password</label>
        <div class="password-reveal-wrap">
          <input class="form-input" type="password" id="scpPasswordModal" value="" />
          <button type="button" class="password-reveal-btn" onclick="const inp=this.previousElementSibling;inp.type=inp.type==='password'?'text':'password'">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button type="button" class="password-copy-btn" onclick="navigator.clipboard.writeText(document.getElementById('scpPasswordModal').value)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
        </div>
      </div>
      <div id="scpModalError" style="color:#ef4444;font-size:13px;margin-top:8px;display:none;"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button type="button" class="btn btn-primary" id="scpOpenCmdBtn">Open CMD</button>
      </div>
    `);
    setTimeout(() => {
      const btn = Utils.el('scpOpenCmdBtn');
      if (btn) {
        btn.addEventListener('click', () => {
          const password = (Utils.el('scpPasswordModal')?.value || '').trim();
          const errEl = Utils.el('scpModalError');
          if (!password) {
            if (errEl) { errEl.textContent = 'Please enter the password.'; errEl.style.display = ''; }
            return;
          }
          if (errEl) errEl.style.display = 'none';
          const config = {
            host: server.host,
            port: parseInt(server.port) || 22,
            username: server.username || 'root',
            authType: 'password',
            secretId: server.secretId,
            keySecretId: server.keySecretId,
            password
          };
          window.electronAPI.scpcopy(config, remotePath, localPath).then(() => {
            Modal.close();
          }).catch(err => {
            Modal.close();
            Modal.alert('SCP Error', 'Failed to copy file: ' + (err.message || err));
          });
        });
      }
    }, 0);
  },

  exportlist() {
    Modal.open('Export servers', `
      <p class="modal-text">How would you like to export your servers?</p>
      <p class="modal-text-sm">An unencrypted export contains API keys and private keys. Keep it private.</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-modal-action="export-plain">Export without encryption</button>
        <button type="button" class="btn btn-primary" data-modal-action="export-encrypted">Encrypt export</button>
      </div>
    `);
  },

  showencryptedexport() {
    Modal.open('Encrypt export', `
      <p class="modal-text-sm">Protect the export with AES-256-GCM. Keep this password: it cannot be recovered.</p>
      <div class="form-group"><label class="form-label">Password</label><input class="form-input" type="text" id="exportPassword" autocomplete="off" /></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-modal-action="export-generate">Generate password</button>
        <button type="button" class="btn btn-primary" data-modal-action="export-download">Encrypt and download</button>
      </div>
    `);
  },

  generateexportpassword() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const password = Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('');
    const input = Utils.el('exportPassword');
    if (input) {
      input.value = password;
      input.focus();
      input.select();
    }
  },

  async downloadexport(password) {
    try {
      if (password !== undefined && !password) return;
      const data = await this.getexportdata();
      const result = await window.electronAPI.securestoreexportfile(data, password || '');
      if (!result?.canceled) Modal.close();
    } catch (e) {
      this.showexporterror('Unable to prepare the export. Reconnect the affected Pterodactyl server and try again.');
    }
  },

  async getexportdata() {
    const servers = await Promise.all(this.list.map(async (server) => {
      if (server.vaultProtected) {
        const envelope = await window.electronAPI.securestoreexportvault(server.secretId);
        const copy = { id: server.secretId, secretId: server.secretId, name: 'Locked server', type: 'Locked', locked: true, vaultProtected: true };
        if (envelope) copy.lockEnvelope = envelope;
        return copy;
      }
      const copy = { ...server };
      for (const field of ['apiKey', 'api_key', 'key', 'client_secret', 'password', 'privateKey', 'passphrase']) delete copy[field];
      return copy;
    }));
    return {
      servers,
      folders: this.folders,
      keychain: (ServerKeychain.keys || []).map(key => {
        const copy = { ...key };
        delete copy.privateKey;
        delete copy.passphrase;
        return copy;
      })
    };
  },

  showexporterror(message) {
    Modal.open('Export Error', `
      <p class="modal-text-center">${Utils.escape(message)}</p>
      <div class="modal-actions"><button type="button" class="btn btn-primary" data-modal-action="export-ok">OK</button></div>
    `);
  },

  async encryptlist(text, password) {
    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    crypto.getRandomValues(salt);
    crypto.getRandomValues(iv);
    const key = await this.deriveexportkey(password, salt);
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
    return {
      format: 'CTRLServers Encrypted Export',
      version: 1,
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA-256',
      iterations: 310000,
      salt: this.arraytobase64(salt),
      iv: this.arraytobase64(iv),
      ciphertext: this.arraytobase64(new Uint8Array(ciphertext))
    };
  },

  async decryptlist(data, password) {
    const salt = this.base64toarray(data.salt);
    const iv = this.base64toarray(data.iv);
    const ciphertext = this.base64toarray(data.ciphertext);
    const key = await this.deriveexportkey(password, salt, data.iterations);
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return new TextDecoder().decode(plaintext);
  },

  async deriveexportkey(password, salt, iterations) {
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iterations || 310000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },

  arraytobase64(bytes) {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  },

  base64toarray(value) {
    const binary = atob(value);
    return Uint8Array.from(binary, char => char.charCodeAt(0));
  },

  importlist() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ctrlservers,.json';
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        let data;
        try { data = JSON.parse(text); }
        catch (error) {
          const trimmed = text.trim();
          if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) throw error;
          data = JSON.parse(`[${trimmed}]`);
        }
        if (data.format === 'CTRLServers Encrypted Export' && data.algorithm === 'AES-256-GCM') {
          this.showdecryptimport(data);
          return;
        }
        await this.applyimport(data);
      } catch (e) {
        this.showimporterror('Invalid JSON file');
      }
    };
    input.click();
  },

  showdecryptimport(data) {
    this._encryptedimport = data;
    Modal.open('Encrypted file', `
      <p class="modal-text-sm">This file is encrypted. Enter the password.</p>
      <div class="form-group"><label class="form-label">Password</label><input class="form-input" id="importPassword" type="password" autocomplete="off" /></div>
      <div class="modal-actions"><button type="button" class="btn btn-secondary" data-modal-action="import-cancel">Cancel</button><button type="button" class="btn btn-primary" data-modal-action="import-decrypt">Import</button></div>
    `);
    setTimeout(() => Utils.el('importPassword')?.focus(), 0);
  },

  async decryptimport() {
    const password = Utils.el('importPassword')?.value || '';
    if (!password || !this._encryptedimport) return;
    try {
      const data = JSON.parse(await this.decryptlist(this._encryptedimport, password));
      this._encryptedimport = null;
      await this.applyimport(data);
    } catch (e) {
      this.showimporterror('Unable to decrypt file. Check the password.');
    }
  },

  showimporterror(message) {
    Modal.open('Import Error', `
      <p class="modal-text-center">${Utils.escape(message)}</p>
      <div class="modal-actions"><button type="button" class="btn btn-primary" data-modal-action="export-ok">OK</button></div>
    `);
  },

  async applyimport(data) {
    const sourceServers = Array.isArray(data) ? data : Array.isArray(data?.servers) ? data.servers : data?.type ? [data] : null;
    if (!sourceServers) {
      this.showimporterror('This file does not contain a server list.');
      return;
    }

    const incoming = sourceServers.filter(server => server && typeof server === 'object' && !Array.isArray(server)).map(source => {
      const server = { ...source };
      const type = String(server.type || 'Pterodactyl');
      const panelUrl = server.panelUrl || server.panel_url || server.panel || server.url || '';
      if (panelUrl) {
        server.panelUrl = panelUrl;
        if (type === 'PufferPanel') server.panel_url = panelUrl;
      }
      server.type = type;
      if (type === 'Calagopus' && !server.uuid) server.uuid = server.identifier || server.serveruuid || '';
      if (type === 'Calagopus' && !server.identifier) server.identifier = server.uuid || '';
      if (type === 'Pterodactyl' || type === 'Pterodactyl Admin' || type === 'Calagopus') {
        server.apiKey = server.apiKey || server.api_key || server.key || '';
        delete server.api_key;
        delete server.key;
      }
      if (type === 'Pterodactyl' || type === 'Pterodactyl Admin') {
        server.uuid = server.uuid || server.identifier || server.serveruuid || server.serverUuid || '';
        server.identifier = server.identifier || server.uuid;
        server.serveruuid = server.serveruuid || server.serverUuid || server.uuid;
      }
      if (!server.apiKey || server.apiKey === 'safeStorage') delete server.apiKey;
      if (server.feature_limits && !server.featurelimits) server.featurelimits = server.feature_limits;
      if (!server.secretId && server.id != null) server.secretId = `server_${String(server.id)}`;
      return server;
    });

    let added = 0;
    const imported = [];
    for (const server of incoming) {
      const existing = this.list.find(current =>
        (server.secretId && current.secretId === server.secretId) ||
        (server.id != null && String(current.id) === String(server.id)) ||
        (server.uuid && current.type === server.type &&
          String(current.panelUrl || current.panel_url || '').replace(/\/+$/, '').toLowerCase() === String(server.panelUrl || server.panel_url || '').replace(/\/+$/, '').toLowerCase() &&
          [current.uuid, current.identifier, current.serveruuid].some(id => String(id || '') === String(server.uuid)))
      );
      if (existing) {
        const secretId = existing.secretId || server.secretId;
        Object.assign(existing, server, { secretId });
        imported.push(existing);
      } else {
        this.list.push(server);
        imported.push(server);
        added++;
      }
    }

    if (Array.isArray(data?.folders)) {
      for (const folder of data.folders) if (typeof folder === 'string' && !this.folders.includes(folder)) this.folders.push(folder);
    }

    const incomingKeys = Array.isArray(data?.keychain) ? data.keychain.filter(key => key && typeof key === 'object') : [];
    for (const server of imported) {
      if (server.authType === 'key' && server.privateKey && !incomingKeys.some(key => key.privateKey === server.privateKey)) {
        incomingKeys.push({ name: `${server.name || 'Imported'} Key`, publicKey: '', privateKey: server.privateKey, createdAt: Date.now(), updatedAt: Date.now() });
      }
    }
    for (const key of incomingKeys) if (!key.secretId) key.secretId = `key_${crypto.randomUUID()}`;
    const keyIdMap = new Map();
    let keysAdded = 0;
    let keysUpdated = 0;
    for (const key of incomingKeys) {
      const existing = ServerKeychain.keys.find(current =>
        (key.secretId && current.secretId === key.secretId) ||
        (key.publicKey && current.publicKey === key.publicKey)
      );
      if (existing) {
        const oldId = key.secretId;
        if (!existing.secretId) existing.secretId = `key_${crypto.randomUUID()}`;
        if (key.privateKey || key.passphrase) {
          Object.assign(existing, key, { secretId: existing.secretId });
          keysUpdated++;
        }
        if (oldId) keyIdMap.set(oldId, existing.secretId);
      } else {
        const importedKey = { ...key, secretId: key.secretId || `key_${crypto.randomUUID()}` };
        ServerKeychain.keys.push(importedKey);
        keyIdMap.set(key.secretId, importedKey.secretId);
        keysAdded++;
      }
    }

    for (const server of imported) {
      if (server.keySecretId && keyIdMap.has(server.keySecretId)) server.keySecretId = keyIdMap.get(server.keySecretId);
      if (server.privateKey && server.authType === 'key') {
        const importedKey = incomingKeys.find(key => key.privateKey === server.privateKey);
        if (importedKey?.secretId && keyIdMap.has(importedKey.secretId)) server.keySecretId = keyIdMap.get(importedKey.secretId);
        else if (importedKey) {
          const matchingKey = ServerKeychain.keys.find(key => key.privateKey === importedKey.privateKey || (key.name === importedKey.name && key.hasPrivateKey));
          if (matchingKey) server.keySecretId = matchingKey.secretId;
        }
      }
      if (server.authType === 'key' && Number.isInteger(server.keyIndex)) {
        const original = incomingKeys[server.keyIndex];
        if (original?.secretId && keyIdMap.has(original.secretId)) server.keySecretId = keyIdMap.get(original.secretId);
      }
      if (server.privateKey && server.authType === 'key') delete server.privateKey;
    }

    try {
      if (keysAdded || keysUpdated) {
        await ServerKeychain.save();
        ServerKeychain.renderall();
      }
      await this.save();
      this.render();
      this.renderworkspaces();
      this.fetchallfromapi();
      const messages = [`Added ${added} server(s)`];
      if (keysAdded) messages.push(`${keysAdded} key(s)`);
      if (keysUpdated) messages.push(`restored ${keysUpdated} key(s)`);
      Modal.open('Import Complete', `
        <p class="modal-text-center">${Utils.escape(messages.join(', '))}</p>
        <div class="modal-actions"><button type="button" class="btn btn-primary" data-modal-action="export-ok">OK</button></div>
      `);
    } catch (error) {
      this.showimporterror(`Unable to save imported servers: ${error.message || error}`);
    }
  }
};
