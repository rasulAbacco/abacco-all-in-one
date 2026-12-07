import { useEffect } from 'react';

const setMeta = (name, content) => {
  let el = document.head.querySelector(`meta[name="${name}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute('name', name); document.head.appendChild(el); }
  el.setAttribute('content', content);
};

/** Page title and description for search engines and link previews; restores the app title on leave. */
export function usePageMeta(title, description) {
  useEffect(() => {
    const prev = document.title;
    document.title = title ? `${title} | Abacco All-in-One` : 'Abacco All-in-One | POS, billing and business management';
    if (description) setMeta('description', description);
    return () => { document.title = prev; };
  }, [title, description]);
}
