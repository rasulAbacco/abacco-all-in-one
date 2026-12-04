-- Local development / CI database bootstrap (run as a PostgreSQL superuser).
-- Owner role runs migrations; app role is used by the API and is subject to RLS.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'abacco_owner') THEN
    CREATE ROLE abacco_owner LOGIN PASSWORD 'abacco_owner_dev' CREATEDB;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'abacco_app') THEN
    CREATE ROLE abacco_app LOGIN PASSWORD 'abacco_app_dev' NOBYPASSRLS;
  END IF;
END $$;
