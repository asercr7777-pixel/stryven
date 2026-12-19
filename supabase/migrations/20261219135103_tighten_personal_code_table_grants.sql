-- STRYVEN THE RULES: explicitly neutralize broad default table grants.
-- RLS remains enabled; this additionally enforces least-privilege at the ACL layer.
REVOKE ALL ON TABLE public.personal_elements FROM authenticated;
REVOKE ALL ON TABLE public.personal_rules FROM authenticated;
REVOKE ALL ON TABLE public.personal_rule_completions FROM authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.personal_elements TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.personal_rules TO authenticated;
GRANT SELECT ON TABLE public.personal_rule_completions TO authenticated;
