-- Fotos compartilhadas entre usuários autenticados da oficina.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('mechanic-photos', 'mechanic-photos', false, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Mechanic photos read" ON storage.objects;
CREATE POLICY "Mechanic photos read" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'mechanic-photos');

DROP POLICY IF EXISTS "Mechanic photos upload" ON storage.objects;
CREATE POLICY "Mechanic photos upload" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'mechanic-photos');

DROP POLICY IF EXISTS "Mechanic photos delete" ON storage.objects;
CREATE POLICY "Mechanic photos delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'mechanic-photos');
