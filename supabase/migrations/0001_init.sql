begin;

create table public.intentos (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id),
  pregunta_id text not null,
  fecha timestamptz not null,
  elegida smallint check (elegida between 1 and 4),
  seguridad text not null check (seguridad in ('segura', 'dudo', 'azar')),
  ms integer not null check (ms >= 0),
  modo text not null check (modo in ('practica', 'repaso', 'simulacro')),
  simulacro_id text,
  recibido_en timestamptz not null default now()
);

create index intentos_user_recibido_idx on public.intentos (user_id, recibido_en);

create function public.guard_intento() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and
    (to_jsonb(new) - 'recibido_en') is distinct from (to_jsonb(old) - 'recibido_en') then
    raise exception 'Los intentos son inmutables' using errcode = '23514';
  end if;
  -- Even an explicitly supplied timestamp is replaced on INSERT and UPDATE.
  new.recibido_en := now();
  return new;
end;
$$;

create trigger intentos_guard before insert or update on public.intentos
for each row execute function public.guard_intento();

create table public.reportes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id),
  pregunta_id text not null,
  texto text not null check (length(btrim(texto)) > 0),
  creado_en timestamptz not null default now(),
  resuelto boolean not null default false
);

create table public.tutor_uso (
  user_id uuid not null references auth.users(id),
  dia date not null,
  mensajes integer not null default 0 check (mensajes >= 0),
  tokens_in integer not null default 0 check (tokens_in >= 0),
  tokens_out integer not null default 0 check (tokens_out >= 0),
  primary key (user_id, dia)
);

alter table public.intentos enable row level security;
alter table public.reportes enable row level security;
alter table public.tutor_uso enable row level security;

-- Explicit grants avoid depending on the project's default table privileges.
revoke all on public.intentos, public.reportes, public.tutor_uso from anon, authenticated;
grant select, insert, update on public.intentos to authenticated;
grant select, insert, update, delete on public.reportes to authenticated;
grant select on public.tutor_uso to authenticated;
grant all on public.intentos, public.reportes, public.tutor_uso to service_role;

create policy intentos_select on public.intentos for select to authenticated
using ((select auth.uid()) = user_id);
create policy intentos_insert on public.intentos for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy intentos_update on public.intentos for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- No DELETE grant or policy: attempts are an append-only event log.

create policy reportes_owner on public.reportes for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tutor_uso_select on public.tutor_uso for select to authenticated
using ((select auth.uid()) = user_id);
-- No client write policy for tutor_uso. service_role bypasses RLS.

-- Atomic reservation: the ON CONFLICT lock serializes concurrent phone requests.
-- UTC day is chosen by PostgreSQL, never by the caller's clock.
create function public.tutor_reservar(p_user_id uuid, p_limite integer)
returns table (dia date, restantes integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_dia date := (now() at time zone 'UTC')::date;
  v_mensajes integer;
begin
  if p_limite is null or p_limite < 1 then
    raise exception 'Límite inválido' using errcode = '22023';
  end if;
  insert into public.tutor_uso as uso (user_id, dia, mensajes)
  values (p_user_id, v_dia, 1)
  on conflict on constraint tutor_uso_pkey do update set mensajes = uso.mensajes + 1
  where uso.mensajes < p_limite
  returning mensajes into v_mensajes;

  return query select v_dia,
    case when v_mensajes is null then -1 else p_limite - v_mensajes end;
end;
$$;

-- Add counters, rather than read/overwrite, to preserve concurrent usage logs.
-- p_dia is the reservation day, so a call spanning midnight stays on that day.
create function public.tutor_registrar_tokens(
  p_user_id uuid, p_dia date, p_tokens_in integer, p_tokens_out integer
) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_tokens_in is null or p_tokens_out is null or p_tokens_in < 0 or p_tokens_out < 0 then
    raise exception 'Uso inválido' using errcode = '22023';
  end if;
  update public.tutor_uso set
    tokens_in = tokens_in + p_tokens_in,
    tokens_out = tokens_out + p_tokens_out
  where user_id = p_user_id and dia = p_dia;
  if not found then
    raise exception 'Reserva inexistente' using errcode = '23503';
  end if;
end;
$$;

revoke all on function public.guard_intento() from public, anon, authenticated;
revoke all on function public.tutor_reservar(uuid, integer) from public, anon, authenticated;
revoke all on function public.tutor_registrar_tokens(uuid, date, integer, integer)
  from public, anon, authenticated;
grant execute on function public.tutor_reservar(uuid, integer) to service_role;
grant execute on function public.tutor_registrar_tokens(uuid, date, integer, integer) to service_role;

commit;
