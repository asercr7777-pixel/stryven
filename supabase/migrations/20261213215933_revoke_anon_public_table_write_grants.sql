-- Anonymous users have no public-schema write policies. Remove their
-- unused write grants while preserving existing public SELECT access.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON ALL TABLES IN SCHEMA public FROM anon;
