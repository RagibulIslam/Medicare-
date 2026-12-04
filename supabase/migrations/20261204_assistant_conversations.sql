create table if not exists public.assistant_conversations (
  "userId" text primary key references public.users("_id") on delete cascade,
  messages text not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
grant select, insert, update, delete on public.assistant_conversations to service_role;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new."updatedAt" = now();
  return new;
end;
$$;

drop trigger if exists assistant_conversations_touch_updated_at on public.assistant_conversations;
create trigger assistant_conversations_touch_updated_at
  before update on public.assistant_conversations
  for each row execute function public.touch_updated_at();
