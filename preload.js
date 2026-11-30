const { contextBridge, ipcRenderer } = require('electron');

const wsCallbacks = { message: [], close: [], error: [] };
const sshCallbacks = { data: [], close: [] };
const wsCallbackIds = new Map();
const sshDataCallbackIds = new Map();
const sshCloseCallbackIds = new Map();
let wsMsgId = 0;
let wsCloseId = 0;
let wsErrorId = 0;
let sshDataId = 0;
let sshCloseId = 0;

ipcRenderer.on('ws-message', (event, id, data) => {
  wsCallbacks.message.forEach(cb => cb(id, data));
});

ipcRenderer.on('ws-close', (event, id, code, reason) => {
  wsCallbacks.close.forEach(cb => cb(id, code, reason));
});

ipcRenderer.on('ws-error', (event, id, err) => {
  wsCallbacks.error.forEach(cb => cb(id, err));
});

ipcRenderer.on('ssh-data', (event, id, data) => {
  sshCallbacks.data.forEach(c => c.cb(id, data));
});

ipcRenderer.on('ssh-close', (event, id, reason) => {
  sshCallbacks.close.forEach(c => c.cb(id, reason));
});

ipcRenderer.on('custom-locales-diagnostics', (event, reports) => {
  if (!Array.isArray(reports)) return;
  reports.forEach(report => {
    if (!report || typeof report.name !== 'string' || !Array.isArray(report.errors)) return;
    console.warn(`[custom-locales] skipped "${report.name}":\n  - ${report.errors.slice(0, 10).join('\n  - ')}${report.errors.length > 10 ? '\n  ...' : ''}`);
  });
});

contextBridge.exposeInMainWorld('electronAPI', {
  appversion: () => ipcRenderer.invoke('get-app-version'),
  getlocale: (lang) => ipcRenderer.invoke('get-locale-data', lang),
  getopenconsoleserverids: () => ipcRenderer.invoke('get-open-console-server-ids'),
  getcustomlocales: () => ipcRenderer.invoke('get-custom-locales'),
  checkupdate: () => ipcRenderer.invoke('check-update'),
  checkinstaller: (installerPath) => ipcRenderer.invoke('check-installer', installerPath),
  runinstallerupdate: (installerPath) => ipcRenderer.invoke('run-installer-update', installerPath),
  quitapp: () => ipcRenderer.invoke('quit-app'),
  openconsolewindow: (serverId) => ipcRenderer.invoke('open-console-window', serverId),
  connectwebsocket: (url, token, headers, origin) => {
    return ipcRenderer.invoke('ws-connect', url, token, headers, origin);
  },
  sendws: (id, data) => {
    ipcRenderer.invoke('ws-send', id, data);
  },
  closews: (id) => {
    ipcRenderer.invoke('ws-close', id);
  },
  onwsmessage: (callback) => {
    const id = ++wsMsgId;
    wsCallbackIds.set(callback, id);
    wsCallbacks.message.push(callback);
    return id;
  },
  offwsmessage: (callback) => {
    const idx = wsCallbacks.message.indexOf(callback);
    if (idx !== -1) wsCallbacks.message.splice(idx, 1);
  },
  onwsclose: (callback) => {
    wsCallbacks.close.push(callback);
  },
  offwsclose: (callback) => {
    const idx = wsCallbacks.close.indexOf(callback);
    if (idx !== -1) wsCallbacks.close.splice(idx, 1);
  },
  onwserror: (callback) => {
    wsCallbacks.error.push(callback);
  },
  offwserror: (callback) => {
    const idx = wsCallbacks.error.indexOf(callback);
    if (idx !== -1) wsCallbacks.error.splice(idx, 1);
  },
  openexternal: (url) => {
    return ipcRenderer.invoke('open-external', url);
  },
  openinexplorer: (filePath) => {
    return ipcRenderer.invoke('open-in-explorer', filePath);
  },
  showsavedialog: (defaultPath) => {
    return ipcRenderer.invoke('show-save-dialog', defaultPath);
  },
  getplatform: () => {
    return ipcRenderer.sendSync('get-platform');
  },
  getappversion: () => {
    return ipcRenderer.sendSync('get-app-version');
  },
  getelectronversion: () => {
    return ipcRenderer.sendSync('get-electron-version');
  },
  getchromeversion: () => {
    return ipcRenderer.sendSync('get-chrome-version');
  },
  getnodeversion: () => {
    return ipcRenderer.sendSync('get-node-version');
  },
  sshconnect: (config) => {
    return ipcRenderer.invoke('ssh-connect', config);
  },
  sshready: (id) => {
    ipcRenderer.send('ssh-ready', id);
  },
  sshdata: (id, data) => {
    ipcRenderer.send('ssh-data', id, data);
  },
  sshresize: (id, cols, rows) => {
    ipcRenderer.send('ssh-resize', id, cols, rows);
  },
  sshdisconnect: (id) => {
    return ipcRenderer.invoke('ssh-disconnect', id);
  },
  sshsessionstatus: (id) => {
    return ipcRenderer.invoke('ssh-session-status', id);
  },
  sshexecsession: (id, command) => {
    return ipcRenderer.invoke('ssh-exec-session', id, command);
  },
  sshexec: (config, command) => {
    return ipcRenderer.invoke('ssh-exec', config, command);
  },
  onsshdata: (callback) => {
    const id = ++sshDataId;
    sshDataCallbackIds.set(id, callback);
    sshCallbacks.data.push({ id, cb: callback });
    return id;
  },
  offsshdata: (id) => {
    const idx = sshCallbacks.data.findIndex(c => c.id === id);
    if (idx !== -1) sshCallbacks.data.splice(idx, 1);
    sshDataCallbackIds.delete(id);
  },
  onsshclose: (callback) => {
    const id = ++sshCloseId;
    sshCloseCallbackIds.set(id, callback);
    sshCallbacks.close.push({ id, cb: callback });
    return id;
  },
  offsshclose: (id) => {
    const idx = sshCallbacks.close.findIndex(c => c.id === id);
    if (idx !== -1) sshCallbacks.close.splice(idx, 1);
    sshCloseCallbackIds.delete(id);
  },
  sftpconnect: (config) => {
    return ipcRenderer.invoke('sftp-connect', config);
  },
  sftpconnectsession: (sshId) => {
    return ipcRenderer.invoke('sftp-connect-session', sshId);
  },
  sftplist: (id, remotePath) => {
    return ipcRenderer.invoke('sftp-list', id, remotePath);
  },
  sftpstat: (id, remotePath) => {
    return ipcRenderer.invoke('sftp-stat', id, remotePath);
  },
  sftpread: (id, remotePath) => {
    return ipcRenderer.invoke('sftp-read', id, remotePath);
  },
  sftpwrite: (id, remotePath, content) => {
    return ipcRenderer.invoke('sftp-write', id, remotePath, content);
  },
  sftpmkdir: (id, remotePath) => {
    return ipcRenderer.invoke('sftp-mkdir', id, remotePath);
  },
  sftprename: (id, oldPath, newPath) => {
    return ipcRenderer.invoke('sftp-rename', id, oldPath, newPath);
  },
  sftpdelete: (id, remotePath) => {
    return ipcRenderer.invoke('sftp-delete', id, remotePath);
  },
  sftprmdir: (id, remotePath) => {
    return ipcRenderer.invoke('sftp-rmdir', id, remotePath);
  },
  sftpupload: (id, remotePath, buffer) => {
    return ipcRenderer.invoke('sftp-upload', id, remotePath, buffer);
  },
  sftpdownload: (id, remotePath) => {
    return ipcRenderer.invoke('sftp-download', id, remotePath);
  },
  sftpchmod: (id, remotePath, mode) => {
    return ipcRenderer.invoke('sftp-chmod', id, remotePath, mode);
  },
  sftpdisconnect: (id) => {
    return ipcRenderer.invoke('sftp-disconnect', id);
  },
  toggledevtools: () => {
    return ipcRenderer.invoke('toggle-devtools');
  },
  discordrpcconnect: () => {
    return ipcRenderer.invoke('discord-rpc-connect');
  },
  discordrpcdisconnect: () => {
    return ipcRenderer.invoke('discord-rpc-disconnect');
  },
  discordrpcsetactivity: (activity) => {
    return ipcRenderer.invoke('discord-rpc-set-activity', activity);
  },
  monitorstart: (servers, tick, alerts) => {
    return ipcRenderer.invoke('monitor-start', servers, tick, alerts);
  },
  monitorupdatecredentials: (id, apiKey) => {
    return ipcRenderer.invoke('monitor-update-credentials', id, apiKey);
  },
  monitorstop: () => {
    return ipcRenderer.invoke('monitor-stop');
  },
  monitorstatus: () => {
    return ipcRenderer.invoke('monitor-status');
  },
  checkvps: (host, port) => {
    return ipcRenderer.invoke('checkvps', host, port);
  },
  sshping: (host, port) => {
    return ipcRenderer.invoke('sshping', host, port);
  },
  onserverstatus: (callback) => {
    return ipcRenderer.on('server-status', (event, data) => callback(data));
  },
  securestoremigrate: (legacy) => ipcRenderer.invoke('secure-store-migrate', legacy),
  securestoresaveservers: (servers) => ipcRenderer.invoke('secure-store-save-servers', servers),
  securestorelockservers: (targets, allServers) => ipcRenderer.invoke('secure-store-lock-servers', targets, allServers),
  securestoreunlockserver: (secretId, password) => ipcRenderer.invoke('secure-store-unlock-server', secretId, password),
  securestoreremoveserverlock: (secretId, password) => ipcRenderer.invoke('secure-store-remove-server-lock', secretId, password),
  securestoreserverlockstates: (ids) => ipcRenderer.invoke('secure-store-server-lock-states', ids),
  securestoreassertserver: (secretId) => ipcRenderer.invoke('secure-store-assert-server', secretId),
  securestorereclockserver: (secretId) => ipcRenderer.invoke('secure-store-relock-server', secretId),
  securestoreexportvault: (secretId) => ipcRenderer.invoke('secure-store-export-vault', secretId),
  securestoreexportfile: (payload, password) => ipcRenderer.invoke('secure-store-export-file', payload, password),
  securestorecopyserversecret: (sourceId, targetId, panelUrl) => ipcRenderer.invoke('secure-store-copy-server-secret', sourceId, targetId, panelUrl),
  securestoreimportvaults: (vaults) => ipcRenderer.invoke('secure-store-import-vaults', vaults),
  securestoredeletevaults: (servers, remainingServers) => ipcRenderer.invoke('secure-store-delete-vaults', servers, remainingServers),
  onservervaultexpired: (callback) => {
    const handler = (event, secretId) => callback(secretId);
    ipcRenderer.on('server-vault-expired', handler);
    return () => ipcRenderer.removeListener('server-vault-expired', handler);
  },
  securestoresavekeychain: (keys) => ipcRenderer.invoke('secure-store-save-keychain', keys),
  securestoresavesftp: (connections) => ipcRenderer.invoke('secure-store-save-sftp', connections),
  securestoresavetoken: (name, value) => ipcRenderer.invoke('secure-store-save-token', name, value),
  securestoresavemcpluginkey: (id, value, origin) => ipcRenderer.invoke('secure-store-save-mcplugin-key', id, value, origin),
  securestoreclear: () => ipcRenderer.invoke('secure-store-clear'),
  securestoresetapppasscode: (hash, salt) => ipcRenderer.invoke('secure-store-set-app-passcode', hash, salt),
  securestoreremoveapppasscode: () => ipcRenderer.invoke('secure-store-remove-app-passcode'),
  securestoreverifyapppasscode: (passcode, hash, salt) => ipcRenderer.invoke('secure-store-verify-app-passcode', passcode, hash, salt),
  securestoreapppasscodestate: () => ipcRenderer.invoke('secure-store-app-passcode-state'),
  securestorelockapp: () => ipcRenderer.invoke('secure-store-lock-app'),
  securetokenrequest: (name, url, options) => ipcRenderer.invoke('secure-token-request', name, url, options),
  securemcpluginrequest: (id, url, options) => ipcRenderer.invoke('secure-mcplugin-request', id, url, options),
  pufferauthenticate: (secretId, panelUrl, clientId) => ipcRenderer.invoke('puffer-authenticate', secretId, panelUrl, clientId),
  panelrequest: (url, options) => {
    return ipcRenderer.invoke('panel-request', url, options);
  },
  serverrequest: (secretId, url, options) => ipcRenderer.invoke('server-request', secretId, url, options),
  plugindir: () => {
    return ipcRenderer.invoke('plugin-dir');
  },
  pluginlist: () => {
    return ipcRenderer.invoke('plugin-list');
  },
  pluginreadmanifest: (folder) => {
    return ipcRenderer.invoke('plugin-read-manifest', folder);
  },
  pluginreadentry: (folder, entry) => {
    return ipcRenderer.invoke('plugin-read-entry', folder, entry);
  },
  sshopencmd: (config) => {
    return ipcRenderer.invoke('ssh-open-cmd', config);
  },
  sshcleanupkey: (keyPath) => {
    return ipcRenderer.invoke('ssh-cleanup-tempkey', keyPath);
  },
  scpcopy: (config, remotePath, localPath) => {
    return ipcRenderer.invoke('scp-copy-file', config, remotePath, localPath);
  },
  hostkeyslist: () => ipcRenderer.invoke('host-keys-list'),
  hostkeysimport: (filePath) => ipcRenderer.invoke('host-keys-import', filePath),
  hostkeysremove: (id) => ipcRenderer.invoke('host-keys-remove', id),
  hostkeysclear: () => ipcRenderer.invoke('host-keys-clear'),
  onhosttrustrequest: (callback) => {
    const handler = (event, id, payload) => callback(id, payload);
    ipcRenderer.on('host-trust-request', handler);
    return () => ipcRenderer.removeListener('host-trust-request', handler);
  },
  hosttrustresponse: (id, accepted) => ipcRenderer.invoke('host-trust-response', id, accepted),
  oncloudaction: (callback) => {
    ipcRenderer.on('cloud-action', (event, data) => callback(data));
  },
  onacceptservers: (callback) => {
    const drain = () => {
      ipcRenderer.invoke('accept-servers-pending')
        .then(data => {
          if (data?.servers?.length) callback(data);
        })
        .catch(() => {});
    };
    ipcRenderer.on('accept-servers-available', drain);
    drain();
    return () => ipcRenderer.removeListener('accept-servers-available', drain);
  },
  mcpgetstatus: () => ipcRenderer.invoke('mcp-get-status'),
  mcpsetenabled: (enabled) => ipcRenderer.invoke('mcp-set-enabled', enabled),
  mcpsetpermission: (permission, mode) => ipcRenderer.invoke('mcp-set-permission', permission, mode),
  mcpsetallpermissions: (mode) => ipcRenderer.invoke('mcp-set-all-permissions', mode),
  mcpregeneratetoken: () => ipcRenderer.invoke('mcp-regenerate-token'),
  mcpclearactivity: () => ipcRenderer.invoke('mcp-clear-activity'),
  linkbrowseropen: (payload) => ipcRenderer.invoke('link-browser-open', payload),
  linkbrowsershow: () => ipcRenderer.invoke('link-browser-show'),
  linkbrowserhide: () => ipcRenderer.invoke('link-browser-hide'),
  linkbrowsersuspend: () => ipcRenderer.invoke('link-browser-suspend'),
  linkbrowsernavigate: (payload) => ipcRenderer.invoke('link-browser-navigate', payload),
  linkbrowserbounds: (bounds) => ipcRenderer.send('link-browser-bounds', bounds),
  onlinkbrowserstate: (callback) => {
    const handler = (event, state) => callback(state);
    ipcRenderer.on('link-browser-state', handler);
    return () => ipcRenderer.removeListener('link-browser-state', handler);
  },
  onlinkbrowserconsent: (callback) => {
    const handler = (event, payload) => callback(payload);
    ipcRenderer.on('link-browser-consent', handler);
    return () => ipcRenderer.removeListener('link-browser-consent', handler);
  },
  onlinkbrowserconsentcancel: (callback) => {
    const handler = (event, requestId) => callback(requestId);
    ipcRenderer.on('link-browser-consent-cancel', handler);
    return () => ipcRenderer.removeListener('link-browser-consent-cancel', handler);
  },
  linkbrowserconsentresponse: (payload) => ipcRenderer.send('link-browser-consent-response', payload),
  mcpsetlocked: (locked) => ipcRenderer.send('mcp-set-locked', locked),
  mcpoperationresult: (payload) => ipcRenderer.send('mcp-operation-result', payload),
  mcpapprovalresult: (payload) => ipcRenderer.send('mcp-approval-result', payload),
  onmcpoperation: (callback) => {
    const handler = (event, payload) => callback(payload);
    ipcRenderer.on('mcp-operation', handler);
    return () => ipcRenderer.removeListener('mcp-operation', handler);
  },
  onmcpapproval: (callback) => {
    const handler = (event, payload) => callback(payload);
    ipcRenderer.on('mcp-approval', handler);
    return () => ipcRenderer.removeListener('mcp-approval', handler);
  },
  onmcpstatus: (callback) => {
    const handler = (event, payload) => callback(payload);
    ipcRenderer.on('mcp-status', handler);
    return () => ipcRenderer.removeListener('mcp-status', handler);
  },
  winminimize: () => ipcRenderer.invoke('win-minimize'),
  winmaximize: () => ipcRenderer.invoke('win-maximize'),
  winclose: () => ipcRenderer.invoke('win-close'),
  winismaximized: () => ipcRenderer.invoke('win-is-maximized'),
});
