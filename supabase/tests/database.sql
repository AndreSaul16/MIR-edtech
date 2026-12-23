-- Run with psql -v ON_ERROR_STOP=1 after 0001_init.sql. All fixtures roll back.
begin;

insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

insert into public.intentos (id, pregunta_id, fecha, elegida, seguridad, ms, modo, recibido_en)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '2026-011', now(), 2, 'dudo', 100, 'practica', '2099-01-01');

-- Idempotent offline upload; the conflicting payload must never replace content.
insert into public.intentos (id, pregunta_id, fecha, elegida, seguridad, ms, modo)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'forged', now(), 4, 'azar', 0, 'repaso')
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from public.intentos where pregunta_id = '2026-011'
    and elegida = 2 and user_id = auth.uid() and recibido_en = now()) then
    raise exception 'INSERT timestamp/default owner/idempotency failed';
  end if;
  begin
    update public.intentos set elegida = 3;
    raise exception 'Content mutation should fail';
  exception when check_violation then null;
  end;
  begin
    update public.intentos set user_id = '22222222-2222-4222-8222-222222222222';
    raise exception 'Ownership mutation should fail';
  exception when check_violation or insufficient_privilege then null;
  end;
  begin
    delete from public.intentos;
    raise exception 'Attempt deletion should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.intentos (id, user_id, pregunta_id, fecha, seguridad, ms, modo)
    values (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', '2026-011', now(), 'segura', 1, 'practica');
    raise exception 'Cross-user INSERT should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.intentos (id, pregunta_id, fecha, elegida, seguridad, ms, modo)
    values (gen_random_uuid(), '2026-011', now(), 5, 'segura', 1, 'practica');
    raise exception 'Invalid option should fail';
  exception when check_violation then null;
  end;
end;
$$;

-- Exact same content can be re-upserted; timestamps always come from PostgreSQL.
update public.intentos set recibido_en = '1900-01-01';
do $$
begin
  if exists (select 1 from public.intentos where recibido_en <> now()) then
    raise exception 'UPDATE timestamp forgery succeeded';
  end if;
end;
$$;

insert into public.reportes (id, pregunta_id, texto)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '2026-011', 'Revisar bibliografía');

reset role;
set local role service_role;
do $$
declare r record;
begin
  select * into r from public.tutor_reservar('11111111-1111-4111-8111-111111111111', 2);
  if r.restantes <> 1 then raise exception 'First reservation failed'; end if;
  perform public.tutor_registrar_tokens('11111111-1111-4111-8111-111111111111', r.dia, 10, 5);
  perform public.tutor_registrar_tokens('11111111-1111-4111-8111-111111111111', r.dia, 7, 3);
  select * into r from public.tutor_reservar('11111111-1111-4111-8111-111111111111', 2);
  if r.restantes <> 0 then raise exception 'Last reservation failed'; end if;
  select * into r from public.tutor_reservar('11111111-1111-4111-8111-111111111111', 2);
  if r.restantes <> -1 then raise exception 'Quota exceeded'; end if;
  if not exists (select 1 from public.tutor_uso where mensajes = 2 and tokens_in = 17 and tokens_out = 8) then
    raise exception 'Usage aggregation failed';
  end if;
end;
$$;

reset role;
set local role authenticated;
do $$
begin
  if (select count(*) from public.tutor_uso) <> 1 then raise exception 'Owner cannot read usage'; end if;
  begin
    update public.tutor_uso set mensajes = 0;
    raise exception 'Client counter UPDATE should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.tutor_uso (user_id, dia) values (auth.uid(), current_date + 1);
    raise exception 'Client counter INSERT should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.tutor_reservar(auth.uid(), 40);
    raise exception 'Client reservation RPC should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.tutor_registrar_tokens(auth.uid(), current_date, 1, 1);
    raise exception 'Client token RPC should fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
begin
  if exists (select 1 from public.intentos) or exists (select 1 from public.reportes)
    or exists (select 1 from public.tutor_uso) then
    raise exception 'Cross-user SELECT leaked data';
  end if;
  update public.reportes set texto = 'forged';
  if found then raise exception 'Cross-user report UPDATE succeeded'; end if;
  begin
    insert into public.reportes (id, user_id, pregunta_id, texto)
    values (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', '2026-011', 'forged');
    raise exception 'Cross-user report INSERT should fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role anon;
do $$
begin
  begin
    perform 1 from public.intentos;
    raise exception 'Anonymous SELECT should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.tutor_reservar('11111111-1111-4111-8111-111111111111', 40);
    raise exception 'Anonymous RPC should fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
