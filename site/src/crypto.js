export const ITERATIONS = 600000;
function encode(bytes) { return btoa(String.fromCharCode(...bytes)); }
function decode(str) {
  const raw = atob(str);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function webp(value) {
  if (typeof value !== 'string' || value.length < 32 || value.length > 4_000_000 ||
      value.length % 4 || /[^A-Za-z0-9+/=]/.test(value)) return false;
  try {
    const bytes = decode(value);
    const header = String.fromCharCode(...bytes.subarray(0, 16));
    return header.startsWith('RIFF') && /^WEBPVP8[ LX]$/.test(header.slice(8)) &&
      new DataView(bytes.buffer).getUint32(4, true) === bytes.length - 8;
  } catch { return false; }
}
async function derive(password, salt, usages) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations:ITERATIONS, hash:'SHA-256'}, material, {name:'AES-GCM', length:256}, false, usages);
}
export async function encrypt(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derive(password, salt, ['encrypt']);
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, new TextEncoder().encode(JSON.stringify(data)));
  // Encode in chunks: large drafts must not overflow the JS call stack.
  let encoded = ''; const bytes = new Uint8Array(encrypted);
  for (let i=0; i<bytes.length; i+=8192) encoded += String.fromCharCode(...bytes.subarray(i,i+8192));
  return {version:1, algorithm:'AES-256-GCM', kdf:'PBKDF2-SHA-256', iterations:ITERATIONS, salt:encode(salt), iv:encode(iv), ciphertext:btoa(encoded)};
}
export async function decrypt(envelope, password) {
  if (envelope?.version !== 1 || envelope.algorithm !== 'AES-256-GCM' || envelope.kdf !== 'PBKDF2-SHA-256' || envelope.iterations !== ITERATIONS) throw new Error('Unsupported encrypted format');
  const salt = decode(envelope.salt), iv = decode(envelope.iv);
  if (salt.length !== 16 || iv.length !== 12) throw new Error('Invalid encrypted format');
  const key = await derive(password, salt, ['decrypt']);
  const plain = await crypto.subtle.decrypt({name:'AES-GCM', iv}, key, decode(envelope.ciphertext));
  return JSON.parse(new TextDecoder().decode(plain));
}
export function validPrivateData(data) {
  const text = x => typeof x === 'string';
  const list = (x, check) => Array.isArray(x) && x.every(check);
  const link = x => x && text(x.label) && !!safeURL(x.url);
  const opaque = x => typeof x === 'string' && /^[a-f0-9]{32}$/.test(x);
  const item = x => x && text(x.eyebrow) && text(x.title) && list(x.lines, text) && list(x.links, link) &&
    (x.id === undefined || opaque(x.id)) && (x.rating === undefined || Number.isInteger(x.rating) && x.rating >= 0 && x.rating <= 3) &&
    (x.meta === undefined || text(x.meta)) && (x.time === undefined || text(x.time)) &&
    (x.refs === undefined || list(x.refs, r => r && opaque(r.target) && text(r.label)));
  const section = x => x && text(x.title) && text(x.body) && list(x.items, item);
  const page = x => x && opaque(x.id) && text(x.label) && text(x.kicker) && text(x.title) && text(x.intro) && list(x.sections, section) &&
    (x.layout === undefined || ['timeline','mapping'].includes(x.layout)) &&
    (x.summaryLabel === undefined || text(x.summaryLabel)) && (x.ratingLabel === undefined || text(x.ratingLabel));
  const valid = !!data && data.version === 1 && text(data.title) && text(data.subtitle) &&
    list(data.pages, page) && data.pages.length > 0 && new Set(data.pages.map(x => x.id)).size === data.pages.length;
  if (!valid) return false;
  const media = data.media === undefined ? [] : data.media;
  if (!list(media, m => m && opaque(m.id) && text(m.caption) && m.caption.trim() &&
    text(m.credit) && m.credit.trim() && (m.source === undefined || text(m.source) && safeURL(m.source)) &&
    webp(m.bytes))) return false;
  const images = new Set(media.map(m => m.id));
  const known = id => images.has(id);
  const items = data.pages.flatMap(p => p.sections.flatMap(s => s.items));
  const ids = new Set(items.filter(i => i.id).map(i => i.id));
  const records = [...data.pages, ...items];
  const all = records.filter(x => x.id).concat(media);
  return new Set(all.map(x => x.id)).size === all.length &&
    records.every(x => x.photo === undefined || known(x.photo)) &&
    data.pages.every(p => p.maps === undefined || p.layout === 'timeline' && list(p.maps, known)) &&
    items.every(i => !i.refs || i.refs.every(r => ids.has(r.target)));
}
export function safeURL(value) {
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch { return null; }
}
