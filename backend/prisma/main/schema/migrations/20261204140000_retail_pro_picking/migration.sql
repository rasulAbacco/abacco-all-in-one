-- Retail Pro includes online order picking (the Supermarket's online orders screen); it was left out of the seeded plan.
UPDATE "platform"."plans" SET modules = array_append(modules, 'picking') WHERE key = 'retail-pro' AND NOT ('picking' = ANY(modules));
