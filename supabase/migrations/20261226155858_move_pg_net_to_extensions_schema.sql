-- Move pg_net out of the exposed public extension registry.
-- Pre-apply verification on 2026-12-26:
--   * net.http_request_queue contains 0 pending requests.
--   * net._http_response contains 0 retained responses.
--   * cron.job contains no pg_net/http_* jobs.
--   * no application-owned function references net.http_*.
-- Do not add CASCADE: an unexpected dependency must stop this migration safely.
DROP EXTENSION pg_net;
CREATE EXTENSION pg_net WITH SCHEMA extensions;
