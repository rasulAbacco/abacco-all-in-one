import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveInvalidate } from '../../../../../shared/hooks/useLiveQuery.js';
import { kitchenApi } from '../api/kitchen.api.js';

const K = ['food', 'kitchen'];

export function useTickets(params) {
  useLiveInvalidate(['kds.', 'order.'], [K]);
  return useQuery({ queryKey: [...K, 'tickets', params], queryFn: () => kitchenApi.tickets(params), refetchInterval: 15_000 });
}
export const useAllDay = (params, enabled = true) => useQuery({ queryKey: [...K, 'all-day', params], queryFn: () => kitchenApi.allDay(params), enabled, refetchInterval: 15_000 });
export function useExpo() {
  useLiveInvalidate(['kds.', 'order.'], [K]);
  return useQuery({ queryKey: [...K, 'expo'], queryFn: kitchenApi.expo, refetchInterval: 15_000 });
}
export const useStations = () => useQuery({ queryKey: [...K, 'stations'], queryFn: kitchenApi.stations, staleTime: 5 * 60_000 });
export const useStationRoutes = () => useQuery({ queryKey: [...K, 'routes'], queryFn: kitchenApi.routes });

export function useKitchenMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, ...opts, onSuccess: (...a) => { qc.invalidateQueries({ queryKey: K }); opts.onSuccess?.(...a); } });
}

/** Seconds since the data was fetched, ticking once a second (keeps timers live between refetches). */
export function useTick(dataUpdatedAt) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return Math.max(0, Math.floor((now - (dataUpdatedAt || now)) / 1000));
}

/** Short beep (Web Audio, no asset) when a ticket id appears that was not on screen before. */
export function useNewTicketChime(tickets, enabled) {
  const seen = useRef(null);
  useEffect(() => {
    if (!tickets) return;
    const ids = new Set(tickets.map((t) => t.id));
    if (seen.current && enabled && [...ids].some((id) => !seen.current.has(id))) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        const ctx = new Ctx(); const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.15, ctx.currentTime);
        o.start(); o.stop(ctx.currentTime + 0.25); o.onended = () => ctx.close();
      } catch { /* audio blocked until the first tap: ignore */ }
    }
    seen.current = ids;
  }, [tickets, enabled]);
}
