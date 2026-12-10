import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LuSparkles } from 'react-icons/lu';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { Button, ErrorText, Modal } from '../../../shared/ui/index.jsx';
import { catalogApi } from '../api/catalog.api.js';

/**
 * "Load sample menu": fills the business with its platform's sample items (50+ with categories, prices, sizes,
 * extras and, where the platform uses them, recipes, bottles / kegs or fruit by weight). Items the business already
 * has are skipped, so it is safe to press again. Shown to people who can manage products; hidden once all are loaded.
 * `big` renders the empty-state version; `reloadOnDone` refreshes screens that do not use React Query.
 */
export function SampleDataButton({ big = false, reloadOnDone = false }) {
  const { can, ent } = useAuth();
  const allowed = can('catalog.product.manage');
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(null);
  const info = useQuery({ queryKey: ['catalog', 'sample-data'], queryFn: catalogApi.sampleInfo, enabled: allowed, staleTime: 60_000 });
  const load = useMutation({
    mutationFn: catalogApi.loadSample,
    onSuccess: (r) => {
      setDone(r);
      qc.invalidateQueries({ queryKey: ['catalog'] });
      qc.invalidateQueries({ queryKey: ['food'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
    },
  });
  const d = info.data;
  if (!allowed || !d?.available || (d.loaded >= d.items && !done)) return null;
  const word = ent?.engine === 'food' ? 'menu' : 'products';
  const close = () => { setOpen(false); if (done && reloadOnDone) window.location.reload(); setDone(null); load.reset(); };

  return (
    <>
      {big ? (
        <Button className="mt-4" onClick={() => setOpen(true)}><LuSparkles className="h-4 w-4" aria-hidden />Load sample {word} ({d.items} items)</Button>
      ) : (
        <Button variant="secondary" onClick={() => setOpen(true)}><LuSparkles className="h-4 w-4" aria-hidden />Load sample {word}</Button>
      )}
      <Modal open={open} title={`Load sample ${word}`} onClose={close}
        footer={done ? <Button onClick={close}>Done</Button> : <>
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button loading={load.isPending} onClick={() => load.mutate()}>Load {d.items} items</Button>
        </>}>
        {done ? (
          <p role="status" className="text-sm">
            Added {done.products} item{done.products === 1 ? '' : 's'}
            {done.ingredients ? `, ${done.ingredients} ingredients` : ''}{done.recipes ? ` and ${done.recipes} recipes` : ''}.
            {done.skipped ? ` ${done.skipped} were already there and were left as they are.` : ''}
          </p>
        ) : (
          <div className="grid gap-2 text-sm text-slate-600 dark:text-slate-300">
            <p>Adds a ready-made {d.platform} {word}: {d.items} items with categories, prices, sizes and extras{d.ingredients ? `, plus ${d.ingredients} stocked ingredients with recipes` : ''}.</p>
            <p>Items you already have (same name or SKU) are skipped, and nothing you made is changed. Edit or delete the sample items any time.</p>
            <ErrorText error={load.error} />
          </div>
        )}
      </Modal>
    </>
  );
}
