-- Cover the optional subject foreign key used by study-session joins and subject deletion.
CREATE INDEX IF NOT EXISTS study_sessions_subject_id_idx
  ON public.study_sessions (subject_id)
  WHERE subject_id IS NOT NULL;
