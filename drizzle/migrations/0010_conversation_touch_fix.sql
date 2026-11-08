
create or replace function public.conversation_touch() returns trigger language plpgsql security definer set search_path=public as $$
begin if new.kind <> 'system' then update public.conversations set last_message_at = new.created_at where id = new.conversation_id; end if; return new; end $$;
