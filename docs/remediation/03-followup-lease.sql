-- PROPOSAL ONLY. Never apply against shared backend before isolated review.
ALTER TABLE public.followup_touches ADD COLUMN claim_token uuid;
ALTER TABLE public.followup_touches ADD COLUMN lease_expires_at timestamptz;
ALTER TABLE public.sales_tasks ADD COLUMN followup_touch_id uuid REFERENCES public.followup_touches(id);
CREATE UNIQUE INDEX sales_tasks_one_per_touch ON public.sales_tasks(followup_touch_id) WHERE followup_touch_id IS NOT NULL;
COMMENT ON COLUMN public.sales_tasks.followup_touch_id IS 'Permanent idempotency identity for follow-up call tasks; not customer identity.';

CREATE FUNCTION public.followup_claim(_dealer uuid, _limit integer DEFAULT 20, _lease_seconds integer DEFAULT 300)
RETURNS SETOF public.followup_touches LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF _limit NOT BETWEEN 1 AND 50 OR _lease_seconds NOT BETWEEN 60 AND 600 THEN RAISE EXCEPTION 'Invalid claim limits'; END IF;
 RETURN QUERY WITH due AS (
  SELECT t.id FROM public.followup_touches t
  JOIN public.followup_enrollments e ON e.id=t.enrollment_id AND e.dealership_id=t.dealership_id
  WHERE t.dealership_id=_dealer AND t.status='scheduled' AND t.scheduled_for<=now() AND e.status='active'
   AND (t.lease_expires_at IS NULL OR t.lease_expires_at<=now())
   AND NOT EXISTS(SELECT 1 FROM public.followup_settings s WHERE s.dealership_id=_dealer AND s.paused)
  ORDER BY t.scheduled_for,t.id LIMIT _limit FOR UPDATE OF t SKIP LOCKED
 ) UPDATE public.followup_touches t SET claim_token=gen_random_uuid(),lease_expires_at=now()+make_interval(secs=>_lease_seconds),
  attempts=t.attempts+1,last_attempt_at=now(),updated_at=now() FROM due WHERE t.id=due.id RETURNING t.*;
END $$;

CREATE FUNCTION public.followup_finish(_touch uuid,_claim uuid,_status text,_reason text DEFAULT NULL,_scheduled timestamptz DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE changed integer;
BEGIN
 -- Provider sent completion deliberately unsupported until approved idempotent adapter exists.
 IF _status NOT IN ('scheduled','held','failed','skipped','cancelled') THEN RAISE EXCEPTION 'Unsupported outcome'; END IF;
 UPDATE public.followup_touches SET status=_status,reason=left(_reason,200),scheduled_for=coalesce(_scheduled,scheduled_for),
  claim_token=NULL,lease_expires_at=NULL,updated_at=now()
 WHERE id=_touch AND claim_token=_claim AND lease_expires_at>now() AND status='scheduled';
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END $$;

-- Task and touch completion occur together under row lock; crashes cannot split them.
CREATE FUNCTION public.followup_call_task(_touch uuid,_claim uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.followup_touches; c public.customers; task_id uuid;
BEGIN
 SELECT * INTO t FROM public.followup_touches WHERE id=_touch FOR UPDATE;
 IF t.id IS NULL OR t.claim_token IS DISTINCT FROM _claim OR t.lease_expires_at IS NULL OR t.lease_expires_at<=now() OR t.status<>'scheduled' OR t.channel<>'phone' THEN RAISE EXCEPTION 'Claim lost'; END IF;
 SELECT * INTO c FROM public.customers WHERE id=t.customer_id AND dealership_id=t.dealership_id;
 IF c.id IS NULL OR c.assigned_to IS NULL OR c.status IN ('sold','lost') THEN RAISE EXCEPTION 'Customer unavailable for call task'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.followup_enrollments e WHERE e.id=t.enrollment_id AND e.status='active')
 OR EXISTS(SELECT 1 FROM public.followup_settings s WHERE s.dealership_id=t.dealership_id AND s.paused)
 OR (SELECT status FROM public.followup_consents WHERE customer_id=c.id AND channel='phone' ORDER BY created_at DESC,id DESC LIMIT 1) IS DISTINCT FROM 'granted'
 THEN RAISE EXCEPTION 'Follow-up not authorized'; END IF;
 INSERT INTO public.sales_tasks(dealership_id,customer_id,assigned_to,kind,title,due_at,source,created_by,followup_touch_id)
 VALUES(t.dealership_id,c.id,c.assigned_to,'call',left('Dave follow-up: call '||c.first_name,200),now(),'dave',c.assigned_to,t.id)
 ON CONFLICT(followup_touch_id) WHERE followup_touch_id IS NOT NULL DO NOTHING RETURNING id INTO task_id;
 IF task_id IS NULL THEN SELECT id INTO task_id FROM public.sales_tasks WHERE followup_touch_id=t.id; END IF;
 UPDATE public.followup_touches SET status='sent',reason='call_task_created',claim_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE id=t.id;
 RETURN task_id;
END $$;
REVOKE ALL ON FUNCTION public.followup_claim(uuid,integer,integer), public.followup_finish(uuid,uuid,text,text,timestamptz), public.followup_call_task(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.followup_claim(uuid,integer,integer), public.followup_finish(uuid,uuid,text,text,timestamptz), public.followup_call_task(uuid,uuid) TO service_role;