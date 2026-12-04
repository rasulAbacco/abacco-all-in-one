import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { session } from '../api/client.js';

/** Subscribes to the business event stream (outbox events). onEvent receives { type, payload }. */
export function useBusinessEvents(onEvent, types) {
  const cb = useRef(onEvent);
  cb.current = onEvent;
  const key = (types || []).join(',');
  useEffect(() => {
    const token = session.getToken(); const businessId = session.getBusiness();
    if (!token || !businessId) return undefined;
    const s = io(import.meta.env.VITE_API_URL || '/', { auth: { token, businessId }, transports: ['websocket', 'polling'] });
    const wanted = key ? key.split(',') : null;
    s.on('event', (e) => { if (!wanted || wanted.some((t) => e.type.startsWith(t))) cb.current(e); });
    return () => s.close();
  }, [key]);
}
