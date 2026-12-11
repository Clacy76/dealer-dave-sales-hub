-- Additive card synchronization. No existing memberships, credentials or card identities change.
CREATE OR REPLACE FUNCTION public.ensure_member_profile_card(_dealer uuid, _user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.dealership_is_active(_dealer) OR NOT EXISTS(
   SELECT 1 FROM public.memberships WHERE dealership_id=_dealer AND user_id=_user AND active AND removed_at IS NULL
 ) THEN RETURN; END IF;
 INSERT INTO public.business_cards(dealership_id,user_id,display_name,title,phone,email)
 SELECT _dealer,id,left(coalesce(nullif(btrim(full_name),''),nullif(split_part(email,'@',1),''),'Salesperson'),80),left(title,80),left(phone,40),left(email,200)
 FROM public.profiles WHERE id=_user
 ON CONFLICT(dealership_id,user_id) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.ensure_member_profile_card(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.membership_prepare_profile_card()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.active AND NEW.removed_at IS NULL THEN
   PERFORM public.ensure_member_profile_card(NEW.dealership_id,NEW.user_id);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.membership_prepare_profile_card() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER membership_prepare_profile_card AFTER INSERT OR UPDATE OF active,role ON public.memberships
FOR EACH ROW EXECUTE FUNCTION public.membership_prepare_profile_card();

CREATE OR REPLACE FUNCTION public.profile_sync_business_cards()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d uuid;
BEGIN
 FOR d IN SELECT DISTINCT dealership_id FROM public.memberships WHERE user_id=NEW.id AND active AND removed_at IS NULL LOOP
   PERFORM public.ensure_member_profile_card(d,NEW.id);
   IF public.dealership_is_active(d) THEN
     UPDATE public.business_cards SET
       display_name=left(coalesce(nullif(btrim(NEW.full_name),''),nullif(split_part(NEW.email,'@',1),''),'Salesperson'),80),
       title=left(NEW.title,80),phone=left(NEW.phone,40),email=left(NEW.email,200)
     WHERE dealership_id=d AND user_id=NEW.id;
   END IF;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.profile_sync_business_cards() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER profile_sync_business_cards AFTER INSERT OR UPDATE OF full_name,title,phone,email ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.profile_sync_business_cards();

CREATE OR REPLACE FUNCTION public.prepare_dealership_profile_cards(_dealer uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.dealership_is_active(_dealer) OR NOT public.is_dealer_manager(auth.uid(),_dealer) THEN
   RAISE EXCEPTION 'Active dealership Owner or Admin access required';
 END IF;
 FOR u IN SELECT DISTINCT user_id FROM public.memberships WHERE dealership_id=_dealer AND active AND removed_at IS NULL LOOP
   PERFORM public.ensure_member_profile_card(_dealer,u);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.prepare_dealership_profile_cards(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.prepare_dealership_profile_cards(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_my_profile_and_card(_dealer uuid,_name text,_title text,_phone text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.dealership_is_active(_dealer) OR NOT public.is_member(auth.uid(),_dealer) THEN
   RAISE EXCEPTION 'Active dealership membership required';
 END IF;
 IF length(coalesce(_name,''))>80 OR length(coalesce(_title,''))>80 OR length(coalesce(_phone,''))>40 THEN
   RAISE EXCEPTION 'Check the profile field lengths';
 END IF;
 UPDATE public.profiles SET full_name=nullif(btrim(_name),''),title=nullif(btrim(_title),''),phone=nullif(btrim(_phone),'') WHERE id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
 IF public.is_dealer_manager(auth.uid(),_dealer) THEN PERFORM public.prepare_dealership_profile_cards(_dealer); END IF;
END $$;
REVOKE ALL ON FUNCTION public.save_my_profile_and_card(uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_my_profile_and_card(uuid,text,text,text) TO authenticated;