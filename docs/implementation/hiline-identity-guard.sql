-- Reject ambiguous canonical identities rather than merge/recreate real records.
CREATE FUNCTION public.hiline_canonical_identity_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE canonical text; BEGIN
 IF NEW.dealership_id<>'18e41ad9-fe06-407b-9533-d02c7c1830b9'::uuid THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.dealership_id::text,0));
 canonical=nullif(regexp_replace(upper(NEW.vin),'\s','','g'),'');
 IF canonical IS NOT NULL AND EXISTS(SELECT 1 FROM public.vehicles v WHERE v.dealership_id=NEW.dealership_id AND v.id<>NEW.id AND regexp_replace(upper(v.vin),'\s','','g')=canonical) THEN RAISE EXCEPTION 'Duplicate canonical HiLine VIN; owner review required, no merge or token recreation'; END IF;
 IF TG_OP='INSERT' THEN NEW.vin=canonical; END IF;
 RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.hiline_canonical_identity_guard() FROM PUBLIC;
CREATE TRIGGER hiline_canonical_identity_guard BEFORE INSERT OR UPDATE OF vin ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.hiline_canonical_identity_guard();