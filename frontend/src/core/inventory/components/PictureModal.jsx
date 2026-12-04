import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../../shared/api/client.js';
import { Button, ErrorText, Modal } from '../../../shared/ui/index.jsx';
import { ImageField } from '../../../shared/components/ImageField.jsx';

/** Change an item's picture straight from the stock list (same picture as Products and the till). */
export function PictureModal({ item, onClose }) {
  const qc = useQueryClient();
  const [url, setUrl] = useState(item.imageUrl || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api.patch(`/catalog/products/${item.productId}`, { imageUrl: url });
      qc.invalidateQueries({ queryKey: ['inventory'] }); qc.invalidateQueries({ queryKey: ['catalog'] });
      onClose();
    } catch (e) { setError(e); setBusy(false); }
  };
  return (
    <Modal open title={`Picture: ${item.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={url === (item.imageUrl || null)} onClick={save}>Save picture</Button></>}>
      <ImageField label="Picture (shown on the till)" value={url} onChange={setUrl} entity="product-image" entityId={item.productId} name={item.name} />
      <ErrorText error={error} />
    </Modal>
  );
}
