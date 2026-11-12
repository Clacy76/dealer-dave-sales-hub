-- PROPOSAL ONLY. Apply only to an isolated staging backend after review; never apply to the shared backend from this change.
-- Private bucket feed-quarantine (15 MiB, non-public) is provisioned separately through the storage tool.

CREATE TABLE public.feed_source_activation (
  source_id uuid PRIMARY KEY REFERENCES public.feed_sources(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('DealerSync','vAuto','CDK','Reynolds','Other')),
  provider_dealer_id text NOT NULL CHECK (char_length(provider_dealer_id) BETWEEN 1 AND 120),
  file_name text NOT NULL CHECK (file_name ~ '^[^/\\''\r\n]+\.([cC][sS][vV]|[xX][mM][lL])$'),
  format text NOT NULL DEFAULT 'csv' CHECK (format IN ('csv','xml')),
  headers jsonb NOT NULL,
  header_sha256 text NOT NULL CHECK (header_sha256 ~ '^[a-f0-9]{64}$'),
  mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  image_column text NOT NULL DEFAULT '',
  min_rows integer NOT NULL DEFAULT 1 CHECK (min_rows BETWEEN 1 AND 5000),
  max_missing_percent numeric NOT NULL DEFAULT 20 CHECK (max_missing_percent BETWEEN 0 AND 25),
  full_snapshot_confirmed boolean NOT NULL DEFAULT false,
  consent_confirmed boolean NOT NULL DEFAULT false,
  photos_authorized boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT false,
  reviewed_by uuid NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  activated_by uuid,
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.feed_source_activation TO authenticated;
GRANT ALL ON public.feed_source_activation TO service_role;
ALTER TABLE public.feed_source_activation ENABLE ROW LEVEL SECURITY;
CREATE POLICY feed_source_activation_owner_read ON public.feed_source_activation FOR SELECT TO authenticated
  USING (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner']::public.dealership_role[]));

CREATE TABLE public.feed_delivery_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.feed_sources(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  delivery_id text NOT NULL CHECK (delivery_id ~ '^[A-Za-z0-9_-]{8,128}$'),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  bytes integer NOT NULL CHECK (bytes BETWEEN 1 AND 15728640),
  object_path text NOT NULL,
  source_modified_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','stored','processing','held','imported')),
  received_at timestamptz NOT NULL DEFAULT now(),
  stored_at timestamptz,
  processing_started_at timestamptz,
  lease_token uuid,
  lease_expires_at timestamptz,
  retry_after timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  import_id uuid REFERENCES public.inventory_imports(id),
  review jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, delivery_id),
  UNIQUE (source_id, content_sha256)
);
GRANT SELECT ON public.feed_delivery_receipts TO authenticated;
GRANT ALL ON public.feed_delivery_receipts TO service_role;
ALTER TABLE public.feed_delivery_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY feed_delivery_receipts_owner_read ON public.feed_delivery_receipts FOR SELECT TO authenticated
  USING (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner']::public.dealership_role[]));
CREATE INDEX feed_delivery_receipts_owner_status ON public.feed_delivery_receipts(dealership_id, received_at DESC);
CREATE INDEX feed_delivery_receipts_retry ON public.feed_delivery_receipts(status, retry_after) WHERE status IN ('stored','processing');

CREATE FUNCTION public.save_feed_source_activation(
  _source_id uuid, _provider text, _provider_dealer_id text, _file_name text, _format text,
  _headers jsonb, _header_sha256 text, _mapping jsonb, _image_column text,
  _min_rows integer, _max_missing_percent numeric, _full_snapshot_confirmed boolean,
  _consent_confirmed boolean, _photos_authorized boolean
) RETURNS public.feed_source_activation
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.feed_sources; a public.feed_source_activation;
BEGIN
  SELECT * INTO s FROM public.feed_sources WHERE id=_source_id;
  IF s.id IS NULL OR NOT public.has_dealership_role(auth.uid(),s.dealership_id,ARRAY['owner']::public.dealership_role[]) THEN
    RAISE EXCEPTION 'Only the dealership owner can review feed mapping' USING ERRCODE='42501';
  END IF;
  IF s.transport<>'webhook_push' OR s.format NOT IN ('csv','xml') OR s.format<>_format THEN RAISE EXCEPTION 'A matching signed CSV or XML push source is required'; END IF;
  IF jsonb_typeof(_headers)<>'array' OR jsonb_array_length(_headers) NOT BETWEEN 4 AND 200 THEN RAISE EXCEPTION 'Invalid headers'; END IF;
  IF jsonb_typeof(_mapping)<>'object' OR _mapping='{}'::jsonb THEN RAISE EXCEPTION 'Mapping is required'; END IF;
  IF _header_sha256 !~ '^[a-f0-9]{64}$' OR _provider_dealer_id !~ '.{1,120}' THEN RAISE EXCEPTION 'Invalid activation review'; END IF;
  IF NOT _full_snapshot_confirmed OR NOT _consent_confirmed THEN RAISE EXCEPTION 'Full-snapshot and authorization confirmations are required'; END IF;
  UPDATE public.feed_sources SET mapping=_mapping,updated_at=now() WHERE id=_source_id;
  INSERT INTO public.feed_source_activation(source_id,dealership_id,provider,provider_dealer_id,file_name,format,headers,header_sha256,mapping,image_column,min_rows,max_missing_percent,full_snapshot_confirmed,consent_confirmed,photos_authorized,active,reviewed_by,reviewed_at)
  VALUES(_source_id,s.dealership_id,_provider,trim(_provider_dealer_id),_file_name,_format,_headers,lower(_header_sha256),_mapping,coalesce(_image_column,''),_min_rows,_max_missing_percent,true,true,coalesce(_photos_authorized,false),false,auth.uid(),now())
  ON CONFLICT(source_id) DO UPDATE SET provider=EXCLUDED.provider,provider_dealer_id=EXCLUDED.provider_dealer_id,file_name=EXCLUDED.file_name,format=EXCLUDED.format,
    headers=EXCLUDED.headers,header_sha256=EXCLUDED.header_sha256,mapping=EXCLUDED.mapping,image_column=EXCLUDED.image_column,
    min_rows=EXCLUDED.min_rows,max_missing_percent=EXCLUDED.max_missing_percent,full_snapshot_confirmed=true,consent_confirmed=true,
    photos_authorized=EXCLUDED.photos_authorized,active=false,reviewed_by=auth.uid(),reviewed_at=now(),activated_by=NULL,activated_at=NULL,updated_at=now()
  RETURNING * INTO a;
  INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
  VALUES(s.dealership_id,auth.uid(),'feed.mapping_reviewed','feed_source',s.id,jsonb_build_object('header_sha256',_header_sha256,'active',false));
  RETURN a;
END $$;
REVOKE ALL ON FUNCTION public.save_feed_source_activation(uuid,text,text,text,text,jsonb,text,jsonb,text,integer,numeric,boolean,boolean,boolean) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.save_feed_source_activation(uuid,text,text,text,text,jsonb,text,jsonb,text,integer,numeric,boolean,boolean,boolean) TO authenticated;

CREATE FUNCTION public.set_feed_source_activation_active(_source_id uuid,_active boolean,_actor_id uuid)
RETURNS public.feed_source_activation LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.feed_source_activation; s public.feed_sources;
BEGIN
  SELECT * INTO a FROM public.feed_source_activation WHERE source_id=_source_id;
  SELECT * INTO s FROM public.feed_sources WHERE id=_source_id;
  IF a.source_id IS NULL OR s.id IS NULL OR NOT public.has_dealership_role(_actor_id,s.dealership_id,ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Owner review required' USING ERRCODE='42501'; END IF;
  IF _active AND (s.status<>'active' OR s.approved_by IS NULL OR NOT a.full_snapshot_confirmed OR NOT a.consent_confirmed OR a.mapping='{}'::jsonb) THEN RAISE EXCEPTION 'Source and mapping are not ready'; END IF;
  UPDATE public.feed_source_activation SET active=_active,activated_by=CASE WHEN _active THEN _actor_id ELSE NULL END,
    activated_at=CASE WHEN _active THEN now() ELSE NULL END,updated_at=now() WHERE source_id=_source_id RETURNING * INTO a;
  INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
  VALUES(s.dealership_id,_actor_id,CASE WHEN _active THEN 'feed.staging_activated' ELSE 'feed.staging_deactivated' END,'feed_source',_source_id,'{}'::jsonb);
  RETURN a;
END $$;

CREATE FUNCTION public.reserve_feed_delivery(_source_id uuid,_delivery_id text,_content_sha256 text,_bytes integer,_object_path text,_source_modified_at timestamptz)
RETURNS public.feed_delivery_receipts LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.feed_sources; a public.feed_source_activation; r public.feed_delivery_receipts; recent integer;
BEGIN
  SELECT * INTO s FROM public.feed_sources WHERE id=_source_id;
  SELECT * INTO a FROM public.feed_source_activation WHERE source_id=_source_id AND active=true;
  IF s.id IS NULL OR a.source_id IS NULL OR s.status<>'active' OR s.transport<>'webhook_push' OR s.import_mode<>'snapshot' OR NOT a.full_snapshot_confirmed OR NOT a.consent_confirmed THEN
    RAISE EXCEPTION 'Feed is not active for staged full-snapshot delivery' USING ERRCODE='42501';
  END IF;
  IF _delivery_id !~ '^[A-Za-z0-9_-]{8,128}$' OR _content_sha256 !~ '^[a-f0-9]{64}$' OR _bytes NOT BETWEEN 1 AND 15728640 THEN RAISE EXCEPTION 'Invalid receipt'; END IF;
  IF s.format NOT IN ('csv','xml') OR s.format<>a.format THEN RAISE EXCEPTION 'Feed format mismatch'; END IF;
  IF _object_path<>s.dealership_id||'/'||s.id||'/'||_delivery_id||'/'||_content_sha256||'.'||a.format THEN RAISE EXCEPTION 'Invalid private object path'; END IF;
  SELECT * INTO r FROM public.feed_delivery_receipts WHERE source_id=_source_id AND (delivery_id=_delivery_id OR content_sha256=_content_sha256) ORDER BY received_at LIMIT 1;
  IF r.id IS NOT NULL THEN
    IF r.delivery_id=_delivery_id AND r.content_sha256<>_content_sha256 THEN RAISE EXCEPTION 'Delivery id was reused for different bytes' USING ERRCODE='23505'; END IF;
    RETURN r;
  END IF;
  SELECT count(*) INTO recent FROM public.feed_delivery_receipts WHERE source_id=_source_id AND received_at>now()-interval '1 hour';
  IF recent>=60 THEN RAISE EXCEPTION 'Delivery rate limit exceeded' USING ERRCODE='54000'; END IF;
  INSERT INTO public.feed_delivery_receipts(source_id,dealership_id,delivery_id,content_sha256,bytes,object_path,source_modified_at)
  VALUES(_source_id,s.dealership_id,_delivery_id,_content_sha256,_bytes,_object_path,_source_modified_at)
  ON CONFLICT DO NOTHING RETURNING * INTO r;
  IF r.id IS NULL THEN
    SELECT * INTO r FROM public.feed_delivery_receipts WHERE source_id=_source_id AND (delivery_id=_delivery_id OR content_sha256=_content_sha256) ORDER BY received_at LIMIT 1;
    IF r.delivery_id=_delivery_id AND r.content_sha256<>_content_sha256 THEN RAISE EXCEPTION 'Delivery id was reused for different bytes' USING ERRCODE='23505'; END IF;
  END IF;
  RETURN r;
END $$;

CREATE FUNCTION public.finalize_feed_delivery(_receipt_id uuid,_content_sha256 text,_bytes integer)
RETURNS public.feed_delivery_receipts LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.feed_delivery_receipts;
BEGIN
  UPDATE public.feed_delivery_receipts SET status='stored',stored_at=now(),updated_at=now(),last_error=NULL
  WHERE id=_receipt_id AND content_sha256=_content_sha256 AND bytes=_bytes AND status='reserved' RETURNING * INTO r;
  IF r.id IS NULL THEN SELECT * INTO r FROM public.feed_delivery_receipts WHERE id=_receipt_id AND content_sha256=_content_sha256 AND bytes=_bytes; END IF;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Receipt identity mismatch'; END IF;
  RETURN r;
END $$;

CREATE FUNCTION public.claim_feed_delivery(_receipt_id uuid)
RETURNS public.feed_delivery_receipts LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.feed_delivery_receipts;
BEGIN
  SELECT * INTO r FROM public.feed_delivery_receipts WHERE id=_receipt_id FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Receipt not found'; END IF;
  IF r.status IN ('held','imported') THEN RETURN r; END IF;
  IF r.status='processing' AND r.lease_expires_at>now() THEN r.lease_token:=NULL; RETURN r; END IF;
  IF r.status='stored' AND r.retry_after>now() THEN r.lease_token:=NULL; RETURN r; END IF;
  IF r.status NOT IN ('stored','processing') OR r.attempts>=5 THEN RAISE EXCEPTION 'Receipt is not retryable'; END IF;
  UPDATE public.feed_delivery_receipts SET status='processing',lease_token=gen_random_uuid(),lease_expires_at=now()+interval '5 minutes',
    processing_started_at=now(),attempts=attempts+1,updated_at=now() WHERE id=_receipt_id RETURNING * INTO r;
  RETURN r;
END $$;

CREATE FUNCTION public.hold_feed_delivery(_receipt_id uuid,_lease_token uuid,_reason text,_review jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE changed integer;
BEGIN
  UPDATE public.feed_delivery_receipts SET status='held',last_error=left(_reason,500),review=coalesce(_review,'{}'::jsonb),lease_token=NULL,lease_expires_at=NULL,retry_after=NULL,updated_at=now()
  WHERE id=_receipt_id AND lease_token=_lease_token AND lease_expires_at>now() AND status='processing';
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>1 THEN RAISE EXCEPTION 'Processing claim lost'; END IF;
END $$;

CREATE FUNCTION public.fail_feed_delivery(_receipt_id uuid,_lease_token uuid,_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.feed_delivery_receipts; changed integer;
BEGIN
  SELECT * INTO r FROM public.feed_delivery_receipts WHERE id=_receipt_id AND lease_token=_lease_token AND lease_expires_at>now() AND status='processing' FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Processing claim lost'; END IF;
  UPDATE public.feed_delivery_receipts SET status=CASE WHEN attempts>=5 THEN 'held' ELSE 'stored' END,
    retry_after=CASE WHEN attempts>=5 THEN NULL ELSE now()+(least(1440,15*power(2,greatest(attempts-1,0)))::text||' minutes')::interval END,
    last_error=left(_reason,500),lease_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE id=r.id;
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>1 THEN RAISE EXCEPTION 'Receipt failure was not recorded'; END IF;
END $$;

CREATE FUNCTION public.commit_staged_feed_delivery(_receipt_id uuid,_lease_token uuid,_rows jsonb,_errors jsonb,_total_rows integer,_review jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.feed_delivery_receipts; s public.feed_sources; a public.feed_source_activation; _import uuid;
BEGIN
  SELECT * INTO r FROM public.feed_delivery_receipts WHERE id=_receipt_id FOR UPDATE;
  IF r.id IS NULL OR r.status<>'processing' OR r.lease_token IS DISTINCT FROM _lease_token OR r.lease_expires_at<=now() THEN RAISE EXCEPTION 'Processing claim lost'; END IF;
  SELECT * INTO s FROM public.feed_sources WHERE id=r.source_id;
  SELECT * INTO a FROM public.feed_source_activation WHERE source_id=r.source_id AND active=true;
  IF s.id IS NULL OR a.source_id IS NULL OR s.status<>'active' OR s.approved_by IS NULL OR s.import_mode<>'snapshot' OR NOT a.full_snapshot_confirmed OR NOT a.consent_confirmed THEN RAISE EXCEPTION 'Feed activation is no longer valid'; END IF;
  IF NOT public.can_edit_inventory(s.approved_by,s.dealership_id) THEN RAISE EXCEPTION 'Approver no longer has inventory rights'; END IF;
  PERFORM set_config('request.jwt.claims',json_build_object('sub',s.approved_by,'role','authenticated')::text,true);
  PERFORM set_config('request.jwt.claim.sub',s.approved_by::text,true);
  _import:=public.commit_inventory_import(r.dealership_id,s.location_id,'Staged feed '||r.delivery_id,r.content_sha256,'snapshot',a.mapping,_rows,_errors,_total_rows);
  UPDATE public.feed_delivery_receipts SET status='imported',import_id=_import,review=coalesce(_review,'{}'::jsonb),lease_token=NULL,lease_expires_at=NULL,retry_after=NULL,last_error=NULL,updated_at=now() WHERE id=r.id;
  RETURN _import;
END $$;

REVOKE ALL ON FUNCTION public.set_feed_source_activation_active(uuid,boolean,uuid),public.reserve_feed_delivery(uuid,text,text,integer,text,timestamptz),public.finalize_feed_delivery(uuid,text,integer),public.claim_feed_delivery(uuid),public.hold_feed_delivery(uuid,uuid,text,jsonb),public.fail_feed_delivery(uuid,uuid,text),public.commit_staged_feed_delivery(uuid,uuid,jsonb,jsonb,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_feed_source_activation_active(uuid,boolean,uuid),public.reserve_feed_delivery(uuid,text,text,integer,text,timestamptz),public.finalize_feed_delivery(uuid,text,integer),public.claim_feed_delivery(uuid),public.hold_feed_delivery(uuid,uuid,text,jsonb),public.fail_feed_delivery(uuid,uuid,text),public.commit_staged_feed_delivery(uuid,uuid,jsonb,jsonb,integer,jsonb) TO service_role;

-- The existing commit_inventory_import RPC remains authoritative: permanent vehicle IDs are updated in place,
-- manual_overrides are respected, and absent vehicles may only receive missing_since for review. This proposal
-- contains no DELETE, archive, sold-status, lead, conversation, assignment, QR-token or vehicle-photo mutation.
