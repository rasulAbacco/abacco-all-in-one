# ADR 0006: Transactional outbox for realtime events
Status: accepted
**Decision**: domain events are written to an outbox table in the same transaction as the change; a publisher (in-process for one instance, the `worker` for several) relays them to Socket.IO rooms via Redis. Scheduled jobs run in `cron` with advisory locks. No BullMQ yet.
**Consequences**: no lost or phantom events; delivery is at-least-once, so clients reload state rather than apply deltas.
