create extension if not exists pgcrypto;

create table if not exists public.users (
  "_id" text primary key default gen_random_uuid()::text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  email text not null unique,
  "passwordHash" text,
  name text not null,
  phone text,
  role text not null check (role in ('patient', 'doctor', 'admin')),
  status text not null default 'pending' check (status in ('active', 'suspended', 'pending')),
  "emailVerifiedAt" timestamptz,
  "lastLoginAt" timestamptz,
  "failedLogins" integer not null default 0 check ("failedLogins" >= 0),
  "lockedUntil" timestamptz
);
create index if not exists users_role_status_idx on public.users(role, status);

create table if not exists public.departments (
  "_id" text primary key default gen_random_uuid()::text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  name text not null unique,
  description text
);

create table if not exists public.doctor_profiles (
  "_id" text primary key default gen_random_uuid()::text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "userId" text not null unique references public.users("_id") on delete cascade,
  "departmentId" text references public.departments("_id") on delete set null,
  specialization text not null,
  qualifications text[] not null default '{}',
  "experienceYears" integer not null default 0 check ("experienceYears" between 0 and 70),
  "consultationFee" numeric not null check ("consultationFee" >= 0),
  bio text,
  "photoUrl" text,
  "telemedicineEnabled" boolean not null default false,
  "isOnline" boolean not null default false,
  timezone text not null default 'Asia/Dhaka',
  "licenseStatus" text not null default 'pending' check ("licenseStatus" in ('pending', 'verified', 'rejected')),
  license jsonb not null default '{"number":"","status":"pending"}'::jsonb,
  availability jsonb not null default '[]'::jsonb
);
create index if not exists doctor_profiles_specialization_license_idx on public.doctor_profiles(specialization, "licenseStatus");
create index if not exists doctor_profiles_telemedicine_online_idx on public.doctor_profiles("telemedicineEnabled", "isOnline");
create index if not exists doctor_profiles_department_idx on public.doctor_profiles("departmentId");

create table if not exists public.patient_profiles (
  "_id" text primary key default gen_random_uuid()::text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "userId" text not null unique references public.users("_id") on delete cascade,
  dob timestamptz,
  gender text check (gender in ('male', 'female', 'other')),
  "bloodGroup" text check ("bloodGroup" in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  address text,
  "emergencyContact" jsonb,
  allergies text[] not null default '{}',
  "chronicConditions" text[] not null default '{}'
);
alter table public.patient_profiles
  alter column allergies set default '{}',
  alter column "chronicConditions" set default '{}';

create table if not exists public.appointments (
  "_id" text primary key default gen_random_uuid()::text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "patientId" text not null references public.users("_id"),
  "doctorId" text not null references public.users("_id"),
  type text not null check (type in ('in_person', 'video_scheduled', 'video_on_demand')),
  "startAt" timestamptz not null,
  "endAt" timestamptz not null,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled', 'completed', 'no_show')),
  triage jsonb not null default '{}'::jsonb,
  fee numeric check (fee >= 0),
  "paymentStatus" text not null default 'unpaid' check ("paymentStatus" in ('unpaid', 'paid', 'refunded', 'failed')),
  "cancelledBy" text references public.users("_id"),
  "cancelReason" text,
  check ("endAt" > "startAt"),
  check (type = 'in_person' or coalesce((triage->>'passed')::boolean, false))
);
create unique index if not exists appointments_active_doctor_slot_idx
  on public.appointments("doctorId", "startAt")
  where status in ('pending', 'confirmed');
create index if not exists appointments_patient_start_idx on public.appointments("patientId", "startAt" desc);
create index if not exists appointments_doctor_status_start_idx on public.appointments("doctorId", status, "startAt");

create table if not exists public.consultations (
  "_id" text primary key default gen_random_uuid()::text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "appointmentId" text not null unique references public.appointments("_id"),
  "patientId" text not null references public.users("_id"),
  "doctorId" text not null references public.users("_id"),
  "roomName" text not null unique,
  state text not null default 'scheduled' check (state in ('scheduled', 'waiting', 'admitted', 'in_progress', 'ended', 'missed')),
  intake jsonb not null default '{}'::jsonb,
  "deviceCheck" jsonb not null default '{}'::jsonb,
  session jsonb not null default '{}'::jsonb,
  "callLog" jsonb not null default '[]'::jsonb,
  chat jsonb not null default '[]'::jsonb,
  "clinicalNotes" jsonb not null default '{}'::jsonb,
  prescription jsonb not null default '{"items":[]}'::jsonb,
  summary jsonb not null default '{}'::jsonb
);
create index if not exists consultations_doctor_state_created_idx on public.consultations("doctorId", state, "createdAt" desc);
create index if not exists consultations_patient_created_idx on public.consultations("patientId", "createdAt" desc);

create table if not exists public.assistant_conversations (
  "userId" text primary key references public.users("_id") on delete cascade,
  messages text not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
grant select, insert, update, delete on public.assistant_conversations to service_role;

create table if not exists public.medical_records (
  "_id" text primary key default gen_random_uuid()::text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "patientId" text not null references public.users("_id"),
  "doctorId" text references public.users("_id"),
  "appointmentId" text references public.appointments("_id"),
  "consultationId" text references public.consultations("_id"),
  type text not null default 'visit' check (type in ('visit', 'lab', 'imaging', 'diagnosis')),
  title text,
  diagnosis text,
  notes text,
  attachments jsonb not null default '[]'::jsonb,
  "recordedAt" timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  "deletedAt" timestamptz
);
create index if not exists medical_records_patient_recorded_idx on public.medical_records("patientId", "recordedAt" desc);
create index if not exists medical_records_doctor_recorded_idx on public.medical_records("doctorId", "recordedAt" desc);
create unique index if not exists medical_records_consultation_unique_idx on public.medical_records("consultationId") where "consultationId" is not null;

create table if not exists public.notifications (
  "_id" text primary key default gen_random_uuid()::text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "userId" text not null references public.users("_id") on delete cascade,
  type text not null check (type in ('appointment', 'consultation', 'payment', 'system')),
  message text not null check (char_length(message) <= 300),
  link text,
  "readAt" timestamptz
);
create index if not exists notifications_user_read_created_idx on public.notifications("userId", "readAt", "createdAt" desc);

create table if not exists public.audit_logs (
  "_id" text primary key default gen_random_uuid()::text,
  "actorId" text references public.users("_id") on delete set null,
  role text,
  action text not null,
  "resourceType" text not null,
  "resourceId" text,
  ip text,
  "userAgent" text,
  at timestamptz not null default now()
);
create index if not exists audit_logs_resource_at_idx on public.audit_logs("resourceType", "resourceId", at desc);
create index if not exists audit_logs_actor_at_idx on public.audit_logs("actorId", at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new."updatedAt" = now();
  return new;
end;
$$;

drop trigger if exists users_touch_updated_at on public.users;
create trigger users_touch_updated_at before update on public.users for each row execute function public.touch_updated_at();
drop trigger if exists departments_touch_updated_at on public.departments;
create trigger departments_touch_updated_at before update on public.departments for each row execute function public.touch_updated_at();
drop trigger if exists doctor_profiles_touch_updated_at on public.doctor_profiles;
create trigger doctor_profiles_touch_updated_at before update on public.doctor_profiles for each row execute function public.touch_updated_at();
drop trigger if exists patient_profiles_touch_updated_at on public.patient_profiles;
create trigger patient_profiles_touch_updated_at before update on public.patient_profiles for each row execute function public.touch_updated_at();
drop trigger if exists appointments_touch_updated_at on public.appointments;
create trigger appointments_touch_updated_at before update on public.appointments for each row execute function public.touch_updated_at();
drop trigger if exists consultations_touch_updated_at on public.consultations;
create trigger consultations_touch_updated_at before update on public.consultations for each row execute function public.touch_updated_at();
drop trigger if exists assistant_conversations_touch_updated_at on public.assistant_conversations;
create trigger assistant_conversations_touch_updated_at before update on public.assistant_conversations for each row execute function public.touch_updated_at();
drop trigger if exists medical_records_touch_updated_at on public.medical_records;
create trigger medical_records_touch_updated_at before update on public.medical_records for each row execute function public.touch_updated_at();
drop trigger if exists notifications_touch_updated_at on public.notifications;
create trigger notifications_touch_updated_at before update on public.notifications for each row execute function public.touch_updated_at();

create or replace function public.record_login_failure(
  p_user_id text, p_max_fails integer, p_lock_until text
)
returns boolean
language sql
as $$
  with updated as (
    update public.users
    set "lockedUntil" = case when "failedLogins" + 1 >= p_max_fails then p_lock_until::timestamptz else "lockedUntil" end,
        "failedLogins" = case when "failedLogins" + 1 >= p_max_fails then 0 else "failedLogins" + 1 end
    where "_id" = p_user_id
    returning 1
  )
  select exists(select 1 from updated);
$$;

create or replace function public.reject_audit_log_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_logs is append-only';
end;
$$;
drop trigger if exists audit_logs_append_only on public.audit_logs;
create trigger audit_logs_append_only
  before update or delete on public.audit_logs
  for each row execute function public.reject_audit_log_mutation();

create or replace function public.append_consultation_chat(
  p_consultation_id text, p_sender_id text, p_text text, p_at text
)
returns boolean
language sql
as $$
  with updated as (
    update public.consultations
    set chat = coalesce(chat, '[]'::jsonb) || jsonb_build_array(
      jsonb_build_object('senderId', p_sender_id, 'text', p_text, 'at', p_at)
    ),
    "updatedAt" = now()
    where "_id" = p_consultation_id and state = 'in_progress'
    returning 1
  )
  select exists(select 1 from updated);
$$;

create or replace function public.append_consultation_call_event(
  p_consultation_id text, p_event text, p_actor_id text, p_at text
)
returns boolean
language sql
as $$
  with updated as (
    update public.consultations
    set "callLog" = coalesce("callLog", '[]'::jsonb) || jsonb_build_array(
      jsonb_build_object('event', p_event, 'actorId', p_actor_id, 'at', p_at)
    ),
    "updatedAt" = now()
    where "_id" = p_consultation_id
    returning 1
  )
  select exists(select 1 from updated);
$$;

create or replace function public.admit_consultation(
  p_consultation_id text, p_doctor_id text, p_at text
)
returns boolean
language sql
as $$
  with updated as (
    update public.consultations
    set state = 'admitted',
    session = coalesce(session, '{}'::jsonb) || jsonb_build_object('admittedAt', p_at),
    "callLog" = coalesce("callLog", '[]'::jsonb) || jsonb_build_array(
      jsonb_build_object('event', 'admit', 'actorId', p_doctor_id, 'at', p_at)
    ),
    "updatedAt" = now()
    where "_id" = p_consultation_id and "doctorId" = p_doctor_id and state = 'waiting'
    returning 1
  )
  select exists(select 1 from updated);
$$;

create or replace function public.mark_consultation_joined(
  p_consultation_id text, p_side text, p_at text
)
returns boolean
language plpgsql
as $$
begin
  if p_side = 'doctor' then
    update public.consultations
    set session = coalesce(session, '{}'::jsonb) || jsonb_build_object('doctorJoinedAt', p_at),
        "updatedAt" = now()
    where "_id" = p_consultation_id
      and state in ('waiting', 'admitted', 'in_progress')
      and session->>'doctorJoinedAt' is null;
    return found;
  elsif p_side = 'patient' then
    update public.consultations
    set state = case when state = 'admitted' then 'in_progress' else state end,
        session = coalesce(session, '{}'::jsonb) || case
          when state = 'admitted' then jsonb_build_object('patientJoinedAt', p_at, 'startedAt', p_at)
          else jsonb_build_object('patientJoinedAt', p_at)
        end,
        "updatedAt" = now()
    where "_id" = p_consultation_id
      and state in ('admitted', 'in_progress')
      and session->>'patientJoinedAt' is null;
    return found;
  end if;
  return false;
end;
$$;

create or replace function public.reset_demo_data()
returns void
language sql
security definer
set search_path = public
as $$
  truncate table
    public.audit_logs, public.medical_records, public.consultations, public.appointments,
    public.notifications, public.patient_profiles, public.doctor_profiles, public.departments, public.users
  restart identity cascade;
$$;
revoke all on function public.reset_demo_data() from public, anon, authenticated;
grant execute on function public.reset_demo_data() to service_role;

alter table public.users enable row level security;
alter table public.departments enable row level security;
alter table public.doctor_profiles enable row level security;
alter table public.patient_profiles enable row level security;
alter table public.appointments enable row level security;
alter table public.consultations enable row level security;
alter table public.medical_records enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

grant usage on schema public to service_role;
grant all privileges on table
  public.users,
  public.departments,
  public.doctor_profiles,
  public.patient_profiles,
  public.appointments,
  public.consultations,
  public.medical_records,
  public.notifications,
  public.audit_logs
to service_role;
