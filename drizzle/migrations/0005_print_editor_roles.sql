ALTER POLICY templates_insert ON public.print_template_versions WITH CHECK(public.has_dealership_role(auth.uid(),dealership_id,ARRAY['owner','sales_manager']::public.dealership_role[]) AND created_by=auth.uid());
CREATE FUNCTION public.print_asset_template_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF NEW.config->>'font' NOT IN ('Barlow','Archivo','Arial') OR (NEW.config->>'fontSize')::numeric NOT BETWEEN 8 AND 36 THEN RAISE EXCEPTION 'Unsupported print font'; END IF;
 IF (NEW.config ? 'logo' AND NEW.config->>'logo' IS NOT NULL AND NEW.config->>'logo' !~ '^data:image/(png|jpeg);base64,') OR (NEW.config ? 'photo' AND NEW.config->>'photo' IS NOT NULL AND NEW.config->>'photo' !~ '^data:image/(png|jpeg);base64,') THEN RAISE EXCEPTION 'Print images must be approved uploaded PNG/JPEG'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER print_asset_template_guard BEFORE INSERT ON public.print_template_versions FOR EACH ROW EXECUTE FUNCTION public.print_asset_template_guard();