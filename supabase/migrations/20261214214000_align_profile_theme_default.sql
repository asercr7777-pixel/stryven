-- The database profile default must match the supported Void theme.
ALTER TABLE public.profiles
  ALTER COLUMN theme SET DEFAULT 'void';
