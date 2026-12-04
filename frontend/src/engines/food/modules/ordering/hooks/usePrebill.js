import { useMutation, useQueryClient } from '@tanstack/react-query';
import { printDocument } from '../../../../../shared/utils/printDocument.js';
import { orderingApi } from '../api/ordering.api.js';

/** Prints the guest check (pre-bill) and flags the table as "bill requested". */
export function usePrebill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId) => orderingApi.prebill(orderId),
    onSuccess: (data) => { printDocument(data.document, `Guest check ${data.order.number}`); qc.invalidateQueries({ queryKey: ['food', 'floor'] }); },
  });
}
