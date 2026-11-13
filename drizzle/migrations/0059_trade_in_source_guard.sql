CREATE OR REPLACE FUNCTION public.trade_in_source_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.source <> OLD.source OR NEW.captured_by IS DISTINCT FROM OLD.captured_by THEN RAISE EXCEPTION 'Trade-in source cannot change'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trade_in_source_guard ON public.trade_in_submissions;
CREATE TRIGGER trade_in_source_guard BEFORE UPDATE ON public.trade_in_submissions FOR EACH ROW EXECUTE FUNCTION public.trade_in_source_guard();