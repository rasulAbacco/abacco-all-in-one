import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveInvalidate } from '../../../../../shared/hooks/useLiveQuery.js';
import { pickupApi } from '../api/pickup.api.js';
import { callKey, calloutText } from '../utils/pickup.rules.js';
import { createAnnouncer, soundPreference, unlockAudio } from '../utils/announcer.js';

const K = ['food', 'pickup', 'board'];

/** Today's pickup board. Live: refetches on kitchen, order and pickup events (Socket.IO) and every 4 s as a fallback. */
export function usePickupBoard(enabled = true) {
  useLiveInvalidate(['kds.', 'order.', 'pickup.'], [K, ['food', 'counter', 'board']]);
  return useQuery({ queryKey: K, queryFn: pickupApi.board, enabled, refetchInterval: 4_000 });
}

function useAction(fn) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => { qc.invalidateQueries({ queryKey: K }); qc.invalidateQueries({ queryKey: ['food', 'kitchen'] }); } });
}
export const useMarkReady = () => useAction(pickupApi.ready);
export const useCallAgain = () => useAction(pickupApi.call);
export const useCollected = () => useAction(pickupApi.collected);
export const useRecall = () => useAction(pickupApi.recall);

/**
 * Sound on this screen: on by default, but browsers need one tap first. Returns { on, unlocked, unlock, toggle }.
 */
export function useSound() {
  const [on, setOn] = useState(soundPreference.get());
  const [unlocked, setUnlocked] = useState(false);
  const unlock = () => { if (unlockAudio()) setUnlocked(true); };
  useEffect(() => {
    const first = () => unlock();
    window.addEventListener('pointerdown', first, { once: true });
    window.addEventListener('keydown', first, { once: true });
    return () => { window.removeEventListener('pointerdown', first); window.removeEventListener('keydown', first); };
  }, []);
  const toggle = () => { const next = !on; setOn(next); soundPreference.set(next); if (next) unlock(); };
  return { on, unlocked, unlock, toggle };
}

/**
 * Calls out every order that turns ready (or is called again) after the screen opened: the big banner, the chime and
 * the spoken number, one after another. Orders that were already ready when the screen opened are not called.
 * Returns the order on the banner right now (or null).
 */
export function useCallouts(ready, settings, sound) {
  const seen = useRef(null);
  const [banner, setBanner] = useState(null);
  const opts = useRef({});
  opts.current = { chime: settings?.chime !== false, announce: settings?.announce !== false, sound: sound.on && sound.unlocked };
  const announcer = useMemo(() => createAnnouncer({ show: setBanner, hide: () => setBanner(null), options: () => opts.current }), []);
  useEffect(() => {
    if (!ready) return;
    const keys = new Set(ready.map(callKey));
    if (seen.current) {
      // Oldest first, so numbers are called in the order they turned ready.
      const fresh = ready.filter((o) => !seen.current.has(callKey(o))).sort((a, b) => new Date(a.calledAt || a.readyAt) - new Date(b.calledAt || b.readyAt));
      for (const o of fresh) announcer.push({ key: callKey(o), callNumber: o.callNumber, name: settings?.showNames === false ? null : o.name, text: calloutText(o, settings || {}) });
    }
    seen.current = new Set([...(seen.current || []), ...keys]);
  }, [ready, settings, announcer]);
  useEffect(() => () => announcer.clear(), [announcer]);
  return banner;
}
