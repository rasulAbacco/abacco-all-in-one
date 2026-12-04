-- Which storage driver holds each file (local disk or Cloudflare R2), so switching STORAGE_DRIVER keeps old files readable.
ALTER TABLE "core"."files" ADD COLUMN "storage_driver" TEXT NOT NULL DEFAULT 'local';
