# Purchasing and suppliers (core/purchasing, core/vendors)

Screens: **Suppliers** (`/suppliers`, cards) and **Purchase orders** (`/purchasing` cards, `/purchasing/:id` detail).

## Purchase order lifecycle

| Status | Meaning | Next |
|---|---|---|
| `draft` | Being written; editable | submit, approve, cancel |
| `submitted` | Awaiting approval; editing sends it back to draft | approve, cancel |
| `approved` | Approved (`purchasing.po.approve` or a manager override) | send, receive, cancel |
| `ordered` | Sent to the supplier (`sentAt`) | receive, cancel (until anything arrives) |
| `partial` | Some goods received | receive, close |
| `received` | Every line fully received | close |
| `closed` | Finished; anything still due is no longer expected | |
| `cancelled` | Cancelled with a reason; only before any goods arrive | |

## Rules (service layer)

- Lines carry quantity, unit cost and a GST rate (%). Line GST = round(line amount × rate / 100); PO tax = Σ line GST. Same maths in `backend/src/core/purchasing/purchasing.calc.js` and `frontend/src/core/purchasing/utils/poMath.js`.
- Receive (`POST /purchasing/orders/:id/receive`) runs in one transaction with an `Idempotency-Key` and a row lock on the PO: a retry or a second click never doubles stock, and two people can't over-receive.
- Each received line: stock movement `PURCHASE` (ref `goods_receipt`), weighted average cost update, the item's cost set to the received unit cost, optional lot / expiry batch, PO line `receivedQty` incremented. Receiving more than is due is rejected (`PO_OVER_RECEIVE`).
- Suppliers: names unique per business; a supplier with open POs can't be deleted (soft delete otherwise); switched-off suppliers can't be ordered from.
- Print / PDF and CSV export are built in the browser from the PO detail (`utils/poDocument.js`).

## Migration

`20261130173000_purchase_order_gst_lifecycle` (additive): `po_lines.tax_rate`, `po_lines.tax_cents`, `po_lines.unit`, `purchase_orders.reference`, `sent_at`, `closed_at`, `cancelled_at`, `status_note`.
