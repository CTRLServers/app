const SecretStorage = {
  tokenStatus: {},
  ready: false,

  _json(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
    catch { return fallback; }
  },

  async init() {
    if (this.ready) return;
    const legacyServers = this._json('ctrl_servers', []).map(source => {
      const server = { ...source };
      const type = server.type || server.panelkind || '';
      if (['Pterodactyl', 'Pterodactyl Admin', 'Calagopus'].includes(type)) {
        const apiKey = server.key;
        if (typeof apiKey === 'string' && apiKey && apiKey !== 'safeStorage') server.apiKey = apiKey;
        delete server.key;
      }
      const panelUrl = server.panelUrl || server.panel_url || server.panel || server.url;
      if (panelUrl) {
        server.panelUrl = panelUrl;
        if (type === 'PufferPanel') server.panel_url = panelUrl;
      }
      if (type === 'Calagopus') {
        server.uuid = server.uuid || server.identifier || server.serveruuid || '';
        server.identifier = server.identifier || server.uuid;
      } else if (type === 'Pterodactyl' || type === 'Pterodactyl Admin') {
        server.uuid = server.uuid || server.identifier || server.serveruuid || '';
        server.identifier = server.identifier || server.uuid;
      }
      return server;
    });
    const legacy = {
      servers: legacyServers,
      keychain: this._json('ctrlservers_keychain', []),
      sftp: this._json('ctrlservers_sftp', []),
      appPasscode: {
        enabled: localStorage.getItem('ctrl_passcode_enabled') === 'true',
        hash: localStorage.getItem('ctrl_passcode_hash') || '',
        salt: localStorage.getItem('ctrl_passcode_salt') || '',
      },
      tokens: {
        cloud: localStorage.getItem('ctrl_cloud_token') || '',
        selfhost: localStorage.getItem('selfhost_token') || '',
        mcplugin: localStorage.getItem('mcplugin_token') || '',
      },
      mcplugin: Object.fromEntries(Object.keys(localStorage)
        .filter(key => key.startsWith('mcplugin_apikey_'))
        .map(key => [key.slice('mcplugin_apikey_'.length), localStorage.getItem(key) || ''])),
    };
    const migrated = await window.electronAPI.securestoremigrate(legacy);
    localStorage.removeItem('ctrl_passcode_hash');
    localStorage.removeItem('ctrl_passcode_salt');
    const ids = migrated.servers.map(server => server.secretId).filter(Boolean);
    const lockStates = await window.electronAPI.securestoreserverlockstates(ids).catch(() => ({}));
    const servers = migrated.servers.map(server => lockStates[server.secretId]
      ? { id: server.secretId, secretId: server.secretId, name: 'Locked server', type: 'Locked', locked: true, vaultProtected: true }
      : server);
    this.loadedServers = servers;
    const persistedServers = servers.map(server => server.vaultProtected
      ? { id: server.secretId, secretId: server.secretId, name: 'Locked server', type: 'Locked', locked: true, vaultProtected: true }
      : server);
    localStorage.setItem('ctrl_servers', JSON.stringify(persistedServers));
    localStorage.setItem('ctrlservers_keychain', JSON.stringify(migrated.keychain));
    localStorage.setItem('ctrlservers_sftp', JSON.stringify(migrated.sftp));
    localStorage.removeItem('ctrl_cloud_token');
    localStorage.removeItem('selfhost_token');
    localStorage.removeItem('mcplugin_token');
    Object.keys(localStorage).filter(key => key.startsWith('mcplugin_apikey_')).forEach(key => localStorage.removeItem(key));
    this.tokenStatus = migrated.tokenStatus || {};
    this.ready = true;
  },

  tokenref(name) {
    return this.tokenStatus[name] ? `ctrlservers-token:${name}` : null;
  },

  async savetoken(name, value) {
    this.tokenStatus[name] = await window.electronAPI.securestoresavetoken(name, value);
    return this.tokenref(name);
  },

  async saveservers(servers) {
    const incoming = Array.isArray(servers) ? servers.map(server => ({ ...server })) : [];
    const vaults = incoming.filter(server => server.lockEnvelope && server.secretId).map(server => ({ secretId: server.secretId, envelope: server.lockEnvelope }));
    if (vaults.length) await window.electronAPI.securestoreimportvaults(vaults);
    incoming.forEach(server => delete server.lockEnvelope);
    const publicServers = await window.electronAPI.securestoresaveservers(incoming);
    const persisted = publicServers.map(server => server.vaultProtected || server.locked
      ? { id: server.secretId || server.id, secretId: server.secretId, name: 'Locked server', type: 'Locked', locked: true, vaultProtected: true }
      : server);
    localStorage.setItem('ctrl_servers', JSON.stringify(persisted));
    return publicServers;
  },

  async savekeychain(keys) {
    const publicKeys = await window.electronAPI.securestoresavekeychain(keys);
    localStorage.setItem('ctrlservers_keychain', JSON.stringify(publicKeys));
    return publicKeys;
  },

  async savesftp(connections) {
    const publicConnections = await window.electronAPI.securestoresavesftp(connections);
    localStorage.setItem('ctrlservers_sftp', JSON.stringify(publicConnections));
    return publicConnections;
  },
};
