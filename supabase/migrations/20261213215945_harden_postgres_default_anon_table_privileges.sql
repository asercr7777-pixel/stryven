-- Prevent future tables created by the postgres migration role from
-- inheriting anonymous write privileges. Public SELECT remains unchanged.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon;
