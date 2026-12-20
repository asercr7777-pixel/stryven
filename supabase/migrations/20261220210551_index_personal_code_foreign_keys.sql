-- STRYVEN: covering indexes for composite THE RULES ownership foreign keys.
-- Additive and idempotent; no user rows or existing constraints are modified.

CREATE INDEX IF NOT EXISTS personal_rules_element_owner_fk_idx
  ON public.personal_rules (element_id, user_id);

CREATE INDEX IF NOT EXISTS personal_rule_completions_rule_owner_fk_idx
  ON public.personal_rule_completions (rule_id, user_id);

CREATE INDEX IF NOT EXISTS personal_rule_completions_element_owner_fk_idx
  ON public.personal_rule_completions (element_id, user_id);
