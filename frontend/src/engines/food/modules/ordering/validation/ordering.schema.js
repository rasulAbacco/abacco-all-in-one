import { z } from 'zod';

/** Reason for comp / void: same limits as the API (3–200 characters). */
export const reasonSchema = z.object({ reason: z.string().trim().min(3, 'Give a short reason (3+ characters).').max(200) });

/** Quick-add customer from the POS ticket (same limits as the API). */
export const quickCustomerSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120),
  phone: z.string().trim().max(30).regex(/^[+\d\s()-]*$/, 'Digits, spaces, + ( ) - only.').optional().or(z.literal('')),
});

/** Move items / KOT: at least one item and a target table. */
export const moveItemsSchema = z.object({
  toTableId: z.string().uuid('Choose a table.'),
  lineIds: z.array(z.string().uuid()).min(1, 'Choose at least one item.'),
});
