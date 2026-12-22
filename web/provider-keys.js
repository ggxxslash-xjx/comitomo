// The unlocked keys live in this page's memory. The backup format never reads this entry.
export const vaultName = 'comitomo-provider-vault-v1';
export const providerPaths = new Set([
  'personal/menu-image','personal/artwork','personal/passages','personal/placement','team/placement','public-catalog/discover',
  'public-catalog/find-cover','public-catalog/cover','import-x','watch',
]);
const xOnly = new Set(['personal/passages','personal/placement','team/placement','public-catalog/find-cover','public-catalog/cover']);
export const acceptsAI = path => providerPaths.has(path) && !xOnly.has(path);
let unlocked = {};
let revision = 0;
export function keyStatus() {
  return {x:!!unlocked.x, ai:!!unlocked.ai};
}
export function lockKeys() { unlocked = {}; revision++; }
export function hasSavedKeys() {
  try { return !!localStorage.getItem(vaultName); } catch { return false; }
}
export function forgetKeys() { lockKeys(); localStorage.removeItem(vaultName); }
export function keyHeaders(path, data) {
  if (!providerPaths.has(path)) return {};
  const headers = {};
  if (unlocked.x && path !== 'personal/menu-image' && (path !== 'import-x' || data?.source || data?.account)) headers['X-Comitomo-X-Key'] = unlocked.x;
  if (unlocked.ai && acceptsAI(path) && (path !== 'personal/artwork' || data?.menu)) headers['X-Comitomo-AI-Key'] = unlocked.ai;
  return headers;
}
const encoder = new TextEncoder();
const encode = bytes => btoa(String.fromCharCode(...bytes));
const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
async function derive(passphrase,salt) {
  const material=await crypto.subtle.importKey('raw',encoder.encode(passphrase),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function saveKeys(x,ai,passphrase,remember,active=()=>true) {
  const operation=++revision;
  if ((!x && !ai) || [x,ai].some(key=>key && !/^[!-~]{1,2048}$/.test(key))) throw Error('Enter a valid provider key.');
  const keys={x,ai};
  if (remember) {
    if (passphrase.length<12) throw Error('Use a passphrase of at least 12 characters.');
    const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
    const key=await derive(passphrase,salt);
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(JSON.stringify(keys)));
    if (operation!==revision || !active()) return false;
    try {
      localStorage.setItem(vaultName,JSON.stringify({salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(data))}));
    } catch { throw Error('Browser storage is unavailable. Use keys for this page only.'); }
  }
  if (!active()) return false;
  unlocked=keys;
  return true;
}
export async function unlockKeys(passphrase,active=()=>true) {
  const operation=++revision;
  try {
    const vault=JSON.parse(localStorage.getItem(vaultName));
    const key=await derive(passphrase,decode(vault.salt));
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(vault.iv)},key,decode(vault.data));
    const {x,ai}=JSON.parse(new TextDecoder().decode(plain));
    if (operation!==revision || !active()) return false;
    return saveKeys(x,ai,'',false,active);
  } catch { throw Error('Could not unlock the saved keys.'); }
}
