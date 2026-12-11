-- Existing assignment and handoff guards read from Lovable Cloud on Dec 11 2026.
CREATE FUNCTION public.is_dealer_staff(_u uuid,_d uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT public.is_dealer_manager(_u,_d) $$;
CREATE FUNCTION public.assignment_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
begin
 if coalesce(current_setting('app.claiming',true),'')='1' then return new; end if;
 if new.assigned_to is distinct from old.assigned_to and auth.uid() is not null
 and not public.is_dealer_staff(auth.uid(),new.dealership_id)
 and not (old.assigned_to is null and new.assigned_to=auth.uid()) then raise exception 'Only a manager can reassign'; end if;
 return new;
end $$;
CREATE FUNCTION public.handoff_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
begin
 if coalesce(current_setting('app.claiming',true),'')='1' then return new; end if;
 new.handoff_requested_at:=old.handoff_requested_at; new.handoff_sla_due_at:=old.handoff_sla_due_at;
 new.handoff_claimed_by:=old.handoff_claimed_by; new.handoff_claimed_at:=old.handoff_claimed_at; new.handoff_ack_at:=old.handoff_ack_at;
 if new.handoff_status is distinct from old.handoff_status then
  if new.handoff_status='requested' then
   new.handoff_requested_at:=now(); new.handoff_sla_due_at:=now()+interval '15 minutes';
   new.handoff_claimed_by:=null; new.handoff_claimed_at:=null; new.handoff_ack_at:=null; new.handler:='staff';
   insert into public.conversation_messages(dealership_id,conversation_id,kind,body,author_id)
   values(new.dealership_id,new.id,'system','Handoff to a salesperson requested'||coalesce(': '||new.handoff_reason,'')||'. Reply target: 15 minutes.',auth.uid());
  elsif new.handoff_status='acknowledged' then
   if old.handoff_status<>'claimed' or old.handoff_claimed_by is distinct from auth.uid() then raise exception 'Only the salesperson who claimed this handoff can acknowledge it'; end if;
   new.handoff_ack_at:=now();
  elsif new.handoff_status='claimed' then raise exception 'Use claim_handoff to claim'; end if;
  insert into public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
  values(new.dealership_id,auth.uid(),'handoff.'||new.handoff_status,'conversation',new.id,jsonb_build_object('from',old.handoff_status,'reason',new.handoff_reason));
 end if;
 return new;
end $$;
CREATE TRIGGER customers_assignment_guard BEFORE UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION assignment_guard();
CREATE TRIGGER conversations_assignment_guard BEFORE UPDATE ON conversations FOR EACH ROW EXECUTE FUNCTION assignment_guard();
CREATE TRIGGER conversations_handoff_guard BEFORE UPDATE ON conversations FOR EACH ROW EXECUTE FUNCTION handoff_guard();
