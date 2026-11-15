-- Inactive owner mapping metadata only. No ingestion/activation/receipt/storage functions.
CREATE TABLE IF NOT EXISTS public.feed_source_activation (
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
DROP POLICY IF EXISTS feed_source_activation_owner_read ON public.feed_source_activation;
CREATE POLICY feed_source_activation_owner_read ON public.feed_source_activation FOR SELECT TO authenticated
  USING (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner']::public.dealership_role[]));

CREATE OR REPLACE FUNCTION public.save_feed_source_activation(
  _source_id uuid, _provider text, _provider_dealer_id text, _file_name text, _format text,
  _headers jsonb, _header_sha256 text, _mapping jsonb, _image_column text,
  _min_rows integer, _max_missing_percent numeric, _full_snapshot_confirmed boolean,
  _consent_confirmed boolean, _photos_authorized boolean
) RETURNS public.feed_source_activation
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s public.feed_sources; a public.feed_source_activation;
BEGIN
  SELECT * INTO s FROM public.feed_sources WHERE id=_source_id FOR UPDATE;
  IF s.id IS NULL OR NOT public.has_dealership_role(auth.uid(),s.dealership_id,ARRAY['owner']::public.dealership_role[]) THEN
    RAISE EXCEPTION 'Only the dealership owner can review feed mapping' USING ERRCODE='42501';
  END IF;
  IF s.transport<>'webhook_push' OR s.format NOT IN ('csv','xml') OR s.format<>_format THEN RAISE EXCEPTION 'A matching signed CSV or XML push source is required'; END IF;
  IF jsonb_typeof(_headers)<>'array' OR jsonb_array_length(_headers) NOT BETWEEN 4 AND 200 THEN RAISE EXCEPTION 'Invalid headers'; END IF;
  IF jsonb_typeof(_mapping)<>'object' OR _mapping='{}'::jsonb THEN RAISE EXCEPTION 'Mapping is required'; END IF;
  IF _header_sha256 !~ '^[a-f0-9]{64}$' OR _provider_dealer_id !~ '.{1,120}' THEN RAISE EXCEPTION 'Invalid activation review'; END IF;
  IF NOT _full_snapshot_confirmed OR NOT _consent_confirmed THEN RAISE EXCEPTION 'Full-snapshot and authorization confirmations are required'; END IF;
  IF s.import_mode <> 'snapshot' OR s.status NOT IN ('draft','pending_approval','paused','error') THEN RAISE EXCEPTION 'Only inactive snapshot sources can save this review'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(_headers) h WHERE jsonb_typeof(h)<>'string' OR length(trim(h #>> '{}')) NOT BETWEEN 1 AND 200)
     OR (SELECT count(DISTINCT value) FROM jsonb_array_elements_text(_headers))<>jsonb_array_length(_headers) THEN RAISE EXCEPTION 'Invalid or duplicate headers'; END IF;
  IF NOT (_mapping ? 'vin' OR _mapping ? 'stock_number') OR NOT (_mapping ?& ARRAY['year','make','model']) THEN RAISE EXCEPTION 'Required mapping missing'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each_text(_mapping) e WHERE NOT (_headers ? e.value)) THEN RAISE EXCEPTION 'Mapped column missing'; END IF;
  IF coalesce(_image_column,'')<>'' AND NOT (_headers ? _image_column) THEN RAISE EXCEPTION 'Photo column missing'; END IF;
  IF _full_snapshot_confirmed IS DISTINCT FROM true OR _consent_confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Explicit confirmations required'; END IF;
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


NOTIFY pgrst, 'reload schema';
