-- Additive migration: account_status, assessor_reg_id, assessor_sector on profiles
-- Preserves all existing users, tables, and RLS policies.

alter table public.profiles
  add column if not exists account_status text not null default 'active'
    check (account_status in ('active', 'pending_verification', 'disabled')),
  add column if not exists assessor_reg_id text not null default '',
  add column if not exists assessor_sector text not null default '';

update public.profiles
set account_status = case
  when role = 'assessor' and not assessor_approved then 'pending_verification'
  else 'active'
end;

create or replace function private.is_approved_assessor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and role = 'assessor'
      and assessor_approved = true
      and account_status = 'active'
  );
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req_role text := coalesce(new.raw_user_meta_data->>'requested_role', 'candidate');
  v_reg_id text := trim(coalesce(new.raw_user_meta_data->>'assessor_reg_id', ''));
  v_sector text := trim(coalesce(new.raw_user_meta_data->>'assessor_sector', ''));
  v_trade text := trim(coalesce(new.raw_user_meta_data->>'trade', ''));
  v_phone text := trim(coalesce(new.raw_user_meta_data->>'phone', ''));
begin
  if v_req_role = 'assessor' and v_reg_id <> '' then
    insert into public.profiles (
      id, email, full_name, role, assessor_approved, account_status, assessor_reg_id, assessor_sector, phone
    )
    values (
      new.id,
      coalesce(new.email, ''),
      coalesce(new.raw_user_meta_data->>'full_name', ''),
      'assessor',
      false,
      'pending_verification',
      v_reg_id,
      v_sector,
      v_phone
    )
    on conflict (id) do nothing;
  else
    insert into public.profiles (
      id, email, full_name, role, assessor_approved, account_status, phone
    )
    values (
      new.id,
      coalesce(new.email, ''),
      coalesce(new.raw_user_meta_data->>'full_name', ''),
      'candidate',
      false,
      'active',
      v_phone
    )
    on conflict (id) do nothing;

    if v_trade <> '' then
      insert into public.candidate_profiles (user_id, trade)
      values (new.id, v_trade)
      on conflict (user_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;

create or replace function private.guard_profile_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  if (select auth.uid()) is not null then
    if (
      new.role is distinct from old.role
      or new.assessor_approved is distinct from old.assessor_approved
      or new.account_status is distinct from old.account_status
    ) then
      if not private.is_admin() then
        raise exception 'Only an admin can modify role, approval, or account status';
      end if;
    end if;
  end if;

  if new.role = 'assessor' and new.assessor_approved is distinct from old.assessor_approved then
    if new.assessor_approved = true then
      new.account_status = 'active';
    elsif old.account_status = 'active' then
      new.account_status = 'disabled';
    else
      new.account_status = 'pending_verification';
    end if;
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';
