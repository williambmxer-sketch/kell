-- Cadastro de uma nova oficina por uma conta autenticada e confirmada.
-- A identidade do administrador vem exclusivamente da sessão Supabase.
BEGIN;
CREATE FUNCTION kell_security.create_my_tenant(p_details jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid(); existing_id uuid; new_id uuid; field text;
BEGIN
  IF caller IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.users WHERE id = caller AND email_confirmed_at IS NOT NULL
      AND deleted_at IS NULL AND NOT coalesce(is_anonymous, false)
      AND (banned_until IS NULL OR banned_until <= now())
  ) THEN
    RAISE EXCEPTION 'Confirme seu e-mail antes de criar a oficina.' USING ERRCODE = '42501';
  END IF;
  IF p_details IS NULL OR jsonb_typeof(p_details) <> 'object'
    OR length(trim(coalesce(p_details->>'nome_oficina', ''))) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Informe um nome de oficina entre 2 e 120 caracteres.' USING ERRCODE = '22023';
  END IF;
  FOREACH field IN ARRAY ARRAY['endereco','numero','bairro','cidade'] LOOP
    IF length(trim(coalesce(p_details->>field, ''))) NOT BETWEEN 1 AND 160 THEN
      RAISE EXCEPTION 'Campo obrigatório inválido: %', field USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF length(regexp_replace(coalesce(p_details->>'cnpj',''), '[^0-9]', '', 'g')) <> 14
    OR length(regexp_replace(coalesce(p_details->>'telefone',''), '[^0-9]', '', 'g')) NOT BETWEEN 10 AND 11
    OR length(regexp_replace(coalesce(p_details->>'cep',''), '[^0-9]', '', 'g')) <> 8
    OR coalesce(p_details->>'estado','') !~ '^[A-Za-z]{2}$'
    OR length(coalesce(p_details->>'email','')) > 254
    OR coalesce(p_details->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Confira CNPJ, telefone, CEP, UF e e-mail de contato.' USING ERRCODE = '22023';
  END IF;
  -- Evita duplicação por cliques simultâneos ou repetição da requisição.
  PERFORM pg_advisory_xact_lock(hashtextextended(caller::text, 0));
  SELECT tenant_id INTO existing_id FROM kell_security.tenant_members
    WHERE user_id = caller ORDER BY tenant_id LIMIT 1;
  IF existing_id IS NOT NULL THEN RETURN existing_id; END IF;
  new_id := kell_security.create_tenant(trim(p_details->>'nome_oficina'), caller);
  UPDATE public.configuracoes SET
    cnpj = trim(p_details->>'cnpj'), telefone = trim(p_details->>'telefone'),
    email = trim(p_details->>'email'), cep = trim(p_details->>'cep'),
    endereco = trim(p_details->>'endereco'), numero = trim(p_details->>'numero'),
    bairro = trim(p_details->>'bairro'), cidade = trim(p_details->>'cidade'),
    estado = upper(trim(p_details->>'estado'))
    WHERE tenant_id = new_id;
  RETURN new_id;
END $$;

CREATE FUNCTION public.create_my_tenant(p_details jsonb) RETURNS uuid
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT kell_security.create_my_tenant(p_details);
$$;
REVOKE ALL ON FUNCTION kell_security.create_my_tenant(jsonb), public.create_my_tenant(jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION kell_security.create_my_tenant(jsonb), public.create_my_tenant(jsonb)
  TO authenticated;
COMMIT;
