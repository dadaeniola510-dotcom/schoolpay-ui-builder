-- 1. Duplicate indexes
DROP INDEX IF EXISTS public.idx_exams_campus_id_active;
DROP INDEX IF EXISTS public.idx_payments_reference_unique;

-- 2. Server-only tables: explicit deny for browser roles (the server uses the service role, which bypasses RLS)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['credit_packages','domain_requests','inbound_emails','messaging_settings',
    'password_reset_requests','platform_payment_settings','reminder_log','staff_ai_chats','staff_ai_messages','staff_invitations']
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=t) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)', t || '_service_only', t);
    END IF;
  END LOOP;
END $$;

-- 3. RLS speed: evaluate auth.uid() once per query instead of once per row
DO $$
DECLARE r record; q text; w text;
BEGIN
  FOR r IN SELECT schemaname, tablename, policyname, qual, with_check FROM pg_policies WHERE schemaname='public' LOOP
    q := r.qual; w := r.with_check;
    IF q IS NOT NULL AND q ~ 'auth\.uid\(\)' AND q !~* 'select auth\.uid\(\)' THEN
      q := regexp_replace(q, 'auth\.uid\(\)', '(select auth.uid())', 'g');
    ELSE q := NULL; END IF;
    IF w IS NOT NULL AND w ~ 'auth\.uid\(\)' AND w !~* 'select auth\.uid\(\)' THEN
      w := regexp_replace(w, 'auth\.uid\(\)', '(select auth.uid())', 'g');
    ELSE w := NULL; END IF;
    IF q IS NOT NULL THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I USING (%s)', r.policyname, r.schemaname, r.tablename, q);
    END IF;
    IF w IS NOT NULL THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I WITH CHECK (%s)', r.policyname, r.schemaname, r.tablename, w);
    END IF;
  END LOOP;
END $$;

-- 4. Index every foreign key that has no covering index
DO $$
DECLARE r record; idxname text;
BEGIN
  FOR r IN
    SELECT c.conrelid, c.conrelid::regclass AS tbl, c.conkey, c.conname,
           (SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY k.ord)
              FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ord)
              JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum) AS cols
    FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE c.contype = 'f' AND n.nspname = 'public'
      AND NOT EXISTS (
        SELECT 1 FROM pg_index i
        WHERE i.indrelid = c.conrelid
          AND (i.indkey::int2[])[0:array_length(c.conkey,1)-1] = c.conkey)
  LOOP
    idxname := left('idx_fk_' || r.conname, 63);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %s (%s)', idxname, r.tbl, r.cols);
  END LOOP;
END $$;
