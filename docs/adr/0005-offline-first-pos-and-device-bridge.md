# ADR 0005: Offline-first POS and a local Device Bridge
Status: accepted
**Decision**: the POS caches the catalog in IndexedDB and queues sales with a client id; the server reprices and deduplicates on sync. Hardware (ESC/POS printers, cash drawer, scale) is reached through a small local HTTPS service (Electron/Node) paired to a business with a one-time code, not through browser USB APIs.
**Consequences**: sales continue during outages (card payments need connectivity); stores install one small app per POS PC.
