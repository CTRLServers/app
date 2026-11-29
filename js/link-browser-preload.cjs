const { ipcRenderer } = require('electron');

function inputValue(input) {
  return input && typeof input.value === 'string' ? input.value.trim() : '';
}

function credentialFields(root = document) {
  const password = root.querySelector('input[type="password"]');
  if (!password) return null;
  const user = root.querySelector('input[autocomplete="username"], input[type="email"], input[name*="user" i], input[name*="email" i], input[id*="user" i], input[id*="email" i]');
  return { user, password };
}

function saveCredentials(target) {
  const root = target?.closest?.('form') || document;
  const fields = credentialFields(root);
  if (!fields) return;
  const password = inputValue(fields.password);
  if (!password) return;
  const origin = location.origin;
  ipcRenderer.send('link-browser-save-credentials', {
    origin,
    username: inputValue(fields.user),
    password
  });
}

function setValue(input, value) {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function fillCredentials(credentials) {
  if (!credentials?.password) return false;
  const fields = credentialFields();
  if (!fields) return false;
  if (fields.user && !inputValue(fields.user) && credentials.username) setValue(fields.user, credentials.username);
  if (!inputValue(fields.password)) setValue(fields.password, credentials.password);
  return true;
}

document.addEventListener('submit', (event) => saveCredentials(event.target), true);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') saveCredentials(event.target);
}, true);

function askAndFill(credentials) {
  if (!credentials?.password) return;
  ipcRenderer.send('link-browser-request-fill', {
    origin: location.origin,
    username: credentials.username,
    password: credentials.password
  });
}

ipcRenderer.on('link-browser-fill-approved', (event, credentials) => fillCredentials(credentials));

ipcRenderer.on('link-browser-autofill', (event, credentials) => {
  if (credentialFields()) {
    askAndFill(credentials);
    return;
  }
  const observer = new MutationObserver(() => {
    if (!credentialFields()) return;
    observer.disconnect();
    askAndFill(credentials);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(() => observer.disconnect(), 10000);
});
