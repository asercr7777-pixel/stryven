-- Protect user-specific background media and enforce upload restrictions server-side.
UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/ogg'
  ]::text[]
WHERE id = 'backgrounds';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'backgrounds') THEN
    RAISE EXCEPTION 'Required Storage bucket "backgrounds" does not exist';
  END IF;
END;
$$;

DROP POLICY IF EXISTS backgrounds_insert_own ON storage.objects;
CREATE POLICY backgrounds_insert_own
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'backgrounds'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND COALESCE(metadata ->> 'mimetype', '') = ANY (ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/webm', 'video/ogg'
  ]::text[])
);

DROP POLICY IF EXISTS backgrounds_update_own ON storage.objects;
CREATE POLICY backgrounds_update_own
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'backgrounds'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
)
WITH CHECK (
  bucket_id = 'backgrounds'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND COALESCE(metadata ->> 'mimetype', '') = ANY (ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/webm', 'video/ogg'
  ]::text[])
);
