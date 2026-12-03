-- READ-ONLY security audit of the fiscal / myDATA / waiver database objects. Run in the Supabase SQL editor.
-- It changes nothing. It ends with an ERROR listing every problem, or prints PASS. NOT executed by the author (no database access).
--
-- FAIL = a problem in objects created by this work (mydata_*, waiver_*, withdrawal_*, fiscal_engine_*, fiscal_tax_*, fiscal_payment_*,
--        fiscal_corrections, fiscal_document_relations, fiscal_admins).
-- WARN = the same kind of finding in older fiscal_* objects that this work did not create (review them, they may be intentional).

do $$
declare
  r record;
  problems text[] := '{}';
  warnings text[] := '{}';
  ours text := '^(mydata_|waiver_|withdrawal_|fiscal_engine_|fiscal_tax_|fiscal_payment_|fiscal_corrections|fiscal_document_relations|fiscal_admins)';
  scope text := '^(mydata_|waiver_|withdrawal_|fiscal_)';
begin
  -- 1. Row level security is on for every table in scope
  for r in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and c.relname ~ scope and not c.relrowsecurity
  loop
    if r.relname ~ ours then problems := array_append(problems, 'RLS is OFF on public.' || r.relname);
    else warnings := array_append(warnings, 'RLS is OFF on public.' || r.relname); end if;
  end loop;

  -- 2. anon has no privilege at all on these tables
  for r in
    select table_name, string_agg(privilege_type, ',') as p from information_schema.role_table_grants
     where table_schema = 'public' and grantee = 'anon' and table_name ~ scope group by table_name
  loop
    if r.table_name ~ ours then problems := array_append(problems, 'anon has ' || r.p || ' on public.' || r.table_name);
    else warnings := array_append(warnings, 'anon has ' || r.p || ' on public.' || r.table_name); end if;
  end loop;

  -- 3. authenticated may only SELECT (all writes go through service-role functions)
  for r in
    select table_name, string_agg(privilege_type, ',') as p from information_schema.role_table_grants
     where table_schema = 'public' and grantee = 'authenticated' and privilege_type <> 'SELECT' and table_name ~ scope group by table_name
  loop
    if r.table_name ~ ours then problems := array_append(problems, 'authenticated has ' || r.p || ' on public.' || r.table_name);
    else warnings := array_append(warnings, 'authenticated has ' || r.p || ' on public.' || r.table_name); end if;
  end loop;

  -- 4. No policy allows anything but SELECT, and fiscal_admins has no policy at all
  for r in
    select tablename, policyname, cmd from pg_policies where schemaname = 'public' and tablename ~ scope and cmd <> 'SELECT'
  loop
    if r.tablename ~ ours then problems := array_append(problems, format('policy %s on %s allows %s', r.policyname, r.tablename, r.cmd));
    else warnings := array_append(warnings, format('policy %s on %s allows %s', r.policyname, r.tablename, r.cmd)); end if;
  end loop;
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'fiscal_admins' loop
    problems := array_append(problems, 'fiscal_admins has a policy: ' || r.policyname);
  end loop;

  -- 5. SECURITY DEFINER functions pin their search_path
  for r in
    select p.oid::regprocedure::text as fn, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef and p.proname ~ '^(mydata_|waiver_|fiscal_)'
       and (p.proconfig is null or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))
  loop
    if r.proname ~ ours then problems := array_append(problems, 'SECURITY DEFINER without search_path: ' || r.fn);
    else warnings := array_append(warnings, 'SECURITY DEFINER without search_path: ' || r.fn); end if;
  end loop;

  -- 6. No function in scope identifies the caller with current_user / session_user (use auth.uid() or an explicit actor check)
  for r in
    select p.oid::regprocedure::text as fn, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname ~ '^(mydata_|waiver_|fiscal_|profiles_role_guard)' and p.prosrc ~* '(current_user|session_user)'
  loop
    if r.proname ~ ours or r.proname = 'profiles_role_guard' then problems := array_append(problems, 'uses current_user/session_user: ' || r.fn);
    else warnings := array_append(warnings, 'uses current_user/session_user: ' || r.fn); end if;
  end loop;

  -- 7. Server-only functions cannot be executed by anon or authenticated (fiscal_is_admin is the one intended exception)
  for r in
    select p.oid::regprocedure::text as fn, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname ~ '^(mydata_|waiver_|fiscal_)' and p.proname <> 'fiscal_is_admin'
       and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
  loop
    if r.proname ~ '^(mydata_|waiver_)' or r.proname ~ ours then problems := array_append(problems, 'anon/authenticated can EXECUTE ' || r.fn);
    else warnings := array_append(warnings, 'anon/authenticated can EXECUTE ' || r.fn); end if;
  end loop;

  -- 8. fiscal_is_admin() exists, is SECURITY DEFINER, and does not use current_user
  if to_regprocedure('public.fiscal_is_admin()') is null then
    problems := array_append(problems, 'public.fiscal_is_admin() is missing');
  elsif not (select prosecdef from pg_proc where oid = 'public.fiscal_is_admin()'::regprocedure) then
    problems := array_append(problems, 'fiscal_is_admin() is not SECURITY DEFINER');
  elsif (select prosrc from pg_proc where oid = 'public.fiscal_is_admin()'::regprocedure) !~* 'fiscal_admins' then
    problems := array_append(problems, 'fiscal_is_admin() does not consult public.fiscal_admins (live definition differs from the repo)');
  end if;

  -- 9. Credentials in Vault are not readable by API roles
  if to_regclass('vault.decrypted_secrets') is not null then
    if has_table_privilege('anon', 'vault.decrypted_secrets', 'select') or has_table_privilege('authenticated', 'vault.decrypted_secrets', 'select') then
      problems := array_append(problems, 'anon/authenticated can read vault.decrypted_secrets');
    end if;
  end if;

  -- 10. profiles.role cannot be changed through the API (if the column exists)
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'role') then
    if not exists (select 1 from pg_trigger where tgrelid = 'public.profiles'::regclass and tgname = 'profiles_role_guard' and not tgisinternal) then
      problems := array_append(problems, 'profiles has a role column but no profiles_role_guard trigger');
    end if;
  end if;

  if array_length(warnings, 1) is not null then
    raise notice 'WARNINGS (older objects, review them): %', array_to_string(warnings, ' | ');
  end if;
  if array_length(problems, 1) is not null then
    raise exception 'SECURITY AUDIT FAILED (% problem(s)): %', array_length(problems, 1), array_to_string(problems, ' | ');
  end if;
  raise notice 'PASS: security audit found no problem in the fiscal / myDATA / waiver objects';
end $$;
