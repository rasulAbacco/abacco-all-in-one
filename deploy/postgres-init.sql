-- Runs once when the Postgres volume is created (docker-compose). Roles and databases only; tables, RLS
-- policies and grants come from the Prisma migrations. Passwords are taken from the compose environment.
\set owner_pw `echo "$ABACCO_OWNER_PASSWORD"`
\set app_pw `echo "$ABACCO_APP_PASSWORD"`
CREATE ROLE abacco_owner LOGIN CREATEDB PASSWORD :'owner_pw';
CREATE ROLE abacco_app LOGIN NOBYPASSRLS PASSWORD :'app_pw';
CREATE DATABASE abacco_main OWNER abacco_owner;
CREATE DATABASE abacco_health OWNER abacco_owner;
GRANT CONNECT ON DATABASE abacco_main TO abacco_app;
GRANT CONNECT ON DATABASE abacco_health TO abacco_app;
