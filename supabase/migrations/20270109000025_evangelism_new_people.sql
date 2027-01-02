-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0025: Evangelism new people &
-- push to Cell Ministry
--
-- * Evangelism contacts record new people met during outreach using their
--   own name and phone, before they have a central persons record.
-- * Follow-up stays focused on church members (Cell Ministry members).
-- * Pushing an evangelism contact into Cell Ministry creates (or reuses) the
--   linked central persons record and adds them as a cell member, recording
--   the push metadata on the contact and clearing it if the member is later
--   removed so they can be pushed again.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Evangelism contacts: own details, optional person link, push metadata
-- ---------------------------------------------------------------------------
alter table public.evangelism_contacts
  alter column person_id drop not null;

alter table public.evangelism_contacts
  add column full_name text,
  add column phone text,
  add column email text,
  add column pushed_to_cell_at timestamptz,
  add column pushed_to_cell_by uuid references public.users(id) on delete set null,
  add column pushed_cell_id uuid references public.cells(id) on delete set null;

-- Backfill contact details from the linked central persons record.
update public.evangelism_contacts c
set
  full_name = left(
    coalesce(nullif(btrim(p.first_name || ' ' || p.last_name), ''), 'Unknown person'),
    120
  ),
  phone = left(coalesce(nullif(btrim(c.phone), ''), p.phone), 40),
  email = left(coalesce(nullif(btrim(c.email), ''), p.email), 254)
from public.persons p
where p.id = c.person_id
  and c.full_name is null;

update public.evangelism_contacts
set full_name = coalesce(nullif(btrim(full_name), ''), 'Unknown person')
where full_name is null or length(btrim(full_name)) = 0;

alter table public.evangelism_contacts
  alter column full_name set not null;

alter table public.evangelism_contacts
  add constraint evangelism_contacts_full_name_not_blank check (
    length(btrim(full_name)) > 0
  ),
  add constraint evangelism_contacts_full_name_length check (
    length(full_name) <= 120
  ),
  add constraint evangelism_contacts_phone_length check (
    phone is null or length(phone) <= 40
  ),
  add constraint evangelism_contacts_email_length check (
    email is null or length(email) <= 254
  );

create index evangelism_contacts_pushed_cell_idx
  on public.evangelism_contacts (pushed_cell_id);

-- ---------------------------------------------------------------------------
-- 2. Link cell members back to their source evangelism contact
-- ---------------------------------------------------------------------------
alter table public.cell_members
  add column evangelism_contact_id uuid
    references public.evangelism_contacts(id) on delete set null;

create unique index cell_members_evangelism_contact_unique
  on public.cell_members (evangelism_contact_id)
  where evangelism_contact_id is not null;

-- Clear the contact's push markers when the cell member is removed so the
-- contact can be pushed into a cell again later.
create or replace function public.clear_evangelism_push_on_member_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.evangelism_contact_id is not null then
    update public.evangelism_contacts
    set
      pushed_to_cell_at = null,
      pushed_to_cell_by = null,
      pushed_cell_id = null
    where id = old.evangelism_contact_id
      and pushed_cell_id = old.cell_id;
  end if;
  return old;
end;
$$;

revoke all on function public.clear_evangelism_push_on_member_delete()
  from public, anon, authenticated;

create trigger cell_members_clear_evangelism_push
  after delete on public.cell_members
  for each row execute function public.clear_evangelism_push_on_member_delete();

-- ---------------------------------------------------------------------------
-- 3. Push an evangelism contact into Cell Ministry
--
-- Requires both evangelism.manage and cells.register_members, plus manage
-- access to the target cell. The contact keeps its own record and gains a
-- linked persons record and cell member row. A matching existing central
-- person is reused by phone or full name instead of creating a duplicate.
-- ---------------------------------------------------------------------------
create or replace function public.push_evangelism_contact_to_cell(
  p_contact_id uuid,
  p_cell_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contact record;
  v_full text;
  v_first text;
  v_last text;
  v_phone text;
  v_email text;
  v_phone_digits text;
  v_person uuid;
  v_member uuid;
begin
  if not public.current_user_has_permission('evangelism.manage') then
    raise exception 'You do not have permission to update evangelism contacts.';
  end if;

  if not public.current_user_has_permission('cells.register_members') then
    raise exception 'You do not have permission to register cell members.';
  end if;

  if not public.current_user_can_manage_cell(p_cell_id) then
    raise exception 'You can only add members to a cell you manage.';
  end if;

  select *
    into v_contact
  from public.evangelism_contacts
  where id = p_contact_id
  for update;

  if not found then
    raise exception 'That evangelism contact could not be found.';
  end if;

  if v_contact.person_id is not null then
    if exists (
      select 1
      from public.cell_members m
      where m.person_id = v_contact.person_id
    ) then
      raise exception 'This person is already a member of a cell.';
    end if;
    v_person := v_contact.person_id;
  else
    v_full := btrim(coalesce(v_contact.full_name, ''));
    v_first := split_part(v_full, ' ', 1);
    v_last := nullif(btrim(substr(v_full, length(v_first) + 1)), '');
    if v_last is null then
      v_last := v_first;
    end if;

    v_phone := nullif(btrim(coalesce(v_contact.phone, '')), '');
    v_email := nullif(btrim(coalesce(v_contact.email, '')), '');
    v_phone_digits := nullif(regexp_replace(coalesce(v_phone, ''), '\D', '', 'g'), '');

    if v_phone_digits is not null and length(v_phone_digits) >= 7 then
      select p.id
        into v_person
      from public.persons p
      where p.record_status = 'active'
        and nullif(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), '') is not null
        and case
          when length(v_phone_digits) >= 10 then
            right(regexp_replace(p.phone, '\D', '', 'g'), 10) = right(v_phone_digits, 10)
          else
            regexp_replace(p.phone, '\D', '', 'g') = v_phone_digits
        end
      order by p.created_at
      limit 1;
    end if;

    if v_person is null then
      select p.id
        into v_person
      from public.persons p
      where p.record_status = 'active'
        and lower(btrim(p.first_name)) = lower(v_first)
        and lower(btrim(p.last_name)) = lower(v_last)
      order by p.created_at
      limit 1;
    end if;

    if v_person is not null then
      if exists (
        select 1
        from public.cell_members m
        where m.person_id = v_person
      ) then
        raise exception 'This person is already a member of a cell.';
      end if;

      update public.persons p
      set
        phone = coalesce(nullif(btrim(p.phone), ''), v_phone),
        email = coalesce(nullif(btrim(p.email), ''), v_email)
      where p.id = v_person
        and (
          (nullif(btrim(p.phone), '') is null and v_phone is not null)
          or (nullif(btrim(p.email), '') is null and v_email is not null)
        );
    else
      insert into public.persons (
        first_name,
        last_name,
        phone,
        email,
        record_status,
        created_by
      )
      values (
        v_first,
        v_last,
        v_phone,
        v_email,
        'active',
        public.current_app_user_id()
      )
      returning id into v_person;
    end if;
  end if;

  begin
    insert into public.cell_members (
      cell_id,
      person_id,
      evangelism_contact_id,
      full_name,
      phone,
      email,
      notes,
      added_by
    )
    values (
      p_cell_id,
      v_person,
      v_contact.id,
      v_contact.full_name,
      nullif(btrim(coalesce(v_contact.phone, '')), ''),
      nullif(btrim(coalesce(v_contact.email, '')), ''),
      'Added from Evangelism',
      public.current_app_user_id()
    )
    returning id into v_member;
  exception
    when unique_violation then
      raise exception 'This person is already a member of a cell.';
  end;

  update public.evangelism_contacts
  set
    person_id = v_person,
    status = 'connected',
    pushed_to_cell_at = now(),
    pushed_to_cell_by = public.current_app_user_id(),
    pushed_cell_id = p_cell_id
  where id = v_contact.id;

  return v_member;
end;
$$;

revoke all on function public.push_evangelism_contact_to_cell(uuid, uuid)
  from public, anon;
grant execute on function public.push_evangelism_contact_to_cell(uuid, uuid)
  to authenticated, service_role;
