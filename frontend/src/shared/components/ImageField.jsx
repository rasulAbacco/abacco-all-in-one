import { useRef, useState } from 'react';
import { api } from '../api/client.js';
import { ErrorText } from '../ui/index.jsx';

const API_ORIGIN = (() => { try { return import.meta.env.VITE_API_URL ? new URL(import.meta.env.VITE_API_URL, window.location.origin).origin : ''; } catch { return ''; } })();
/** Where to load a stored picture from: R2 public URLs as they are, Abacco media paths from the API's origin. */
export const imageSrc = (url) => (!url ? null : url.startsWith('/api/') ? `${API_ORIGIN}${url}` : url);

/** Shrinks a photo to fit `max` px (keeps the aspect), as WebP (JPEG where WebP is not supported). */
export async function shrinkImage(file, max = 800) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale)); canvas.height = Math.max(1, Math.round(bmp.height * scale));
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.85));
  return blob?.type === 'image/webp' ? blob : new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
}

export async function uploadPicture(file, { entity, entityId, name }) {
  if (!/^image\/(png|jpeg|webp|gif|heic|heif)$/.test(file.type) && !/\.(png|jpe?g|webp|heic)$/i.test(file.name)) throw new Error('Choose a photo (PNG, JPEG or WebP).');
  let blob;
  try { blob = await shrinkImage(file); } catch { throw new Error('This photo could not be read. Try a PNG or JPEG.'); }
  const r = await api.post('/files', blob, { query: { entity, entityId, fileName: `${(name || 'picture').slice(0, 60)}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}` }, headers: { 'Content-Type': blob.type } });
  return r.data.url;
}

/** Thumbnail, or the first letters when there is no picture. */
export function Thumb({ url, name, size = 'h-10 w-10', className = '' }) {
  const [broken, setBroken] = useState(false);
  const src = imageSrc(url);
  if (src && !broken) return <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className={`${size} shrink-0 rounded-lg object-cover ${className}`} />;
  return <span aria-hidden className={`${size} grid shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-300 ${className}`}>{String(name || '?').trim().slice(0, 2).toUpperCase()}</span>;
}

/**
 * Picture picker for an item or category: take or choose a photo, it is shrunk, uploaded (local disk or R2) and
 * `onChange(url)` gets its address. Remove clears it.
 */
export function ImageField({ label = 'Picture', value, onChange, entity, entityId, name }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setBusy(true); setError(null);
    try { onChange(await uploadPicture(file, { entity, entityId, name })); } catch (err) { setError(err); } finally { setBusy(false); }
  };
  return (
    <div className="text-sm">
      <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>
      <div className="flex items-center gap-3">
        <Thumb url={value} name={name} size="h-16 w-16" />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="rounded-lg border px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Uploading…' : value ? 'Change picture' : 'Upload picture'}</button>
          {value && !busy && <button type="button" className="rounded-lg border border-red-200 px-3 py-1.5 font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10" onClick={() => onChange(null)}>Remove</button>}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/heic" className="sr-only" aria-label={`${label} file`} onChange={pick} />
      </div>
      <ErrorText error={error} />
    </div>
  );
}

/** Picture on a till tile: fixed shape so tiles line up; hidden if it cannot load (e.g. offline and not cached). */
export function TileImage({ url }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return <img src={imageSrc(url)} alt="" loading="lazy" draggable={false} onError={() => setBroken(true)} className="-mx-1 -mt-1 aspect-[4/3] w-[calc(100%+0.5rem)] rounded-xl bg-slate-100 object-cover dark:bg-white/5" />;
}
