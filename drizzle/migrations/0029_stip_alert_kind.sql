ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_kind_check CHECK (kind IN ('qr_scan','dave_started','lead','customer_message','handoff','handoff_escalation','appointment','followup_overdue','deal_approval','manager_task','stip_upload'));
CREATE OR REPLACE FUNCTION public.stip_portal_record(_token text, _stip uuid, _path text, _mime text, _size integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l stip_links; s deal_stips; d deals; st stip_settings; _left integer; _users uuid[];
BEGIN
  PERFORM stip_portal_check(_token, _stip);
  SELECT * INTO l FROM stip_links WHERE token_hash = encode(digest(_token,'sha256'),'hex') FOR UPDATE;
  SELECT * INTO s FROM deal_stips WHERE id=_stip;
  SELECT * INTO d FROM deals WHERE id=l.deal_id;
  SELECT * INTO st FROM stip_settings WHERE dealership_id=l.dealership_id;
  UPDATE deal_stips SET status='uploaded', file_path=_path, file_mime=_mime, file_size=_size, scan_status='not_scanned',
    uploaded_at=now(), reject_reason=NULL, updated_at=now(), file_deleted_at=NULL,
    retention_until = now() + make_interval(days => coalesce(st.retention_days,365)) WHERE id=_stip;
  SELECT count(*) INTO _left FROM deal_stips WHERE deal_id=l.deal_id AND status IN ('missing','requested','rejected','expired');
  UPDATE stip_links SET uploads=uploads+1, completed_at = CASE WHEN _left=0 THEN now() END WHERE id=l.id;
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (l.dealership_id, NULL, 'stips.customer_uploaded', 'deal_stips', _stip, jsonb_build_object('deal_id',l.deal_id,'kind',s.kind,'size',_size,'remaining',_left));
  _users := array(SELECT DISTINCT u FROM unnest(array_append(alert_managers(l.dealership_id), d.created_by)) u WHERE u IS NOT NULL);
  PERFORM alert_send(l.dealership_id, _users, 'stip_upload', CASE WHEN _left=0 THEN 'high' ELSE 'normal' END,
    CASE WHEN _left=0 THEN 'All requested stips uploaded' ELSE 'Stip uploaded' END,
    CASE WHEN _left=0 THEN 'A deal is ready for F&I review.' ELSE 'A requested document was uploaded for review.' END,
    '/d/'||l.dealership_id||'/deals/'||l.deal_id, 'deals', l.deal_id, 'stip:'||_stip||':'||extract(epoch from now())::bigint);
  RETURN CASE WHEN _left=0 THEN 'complete' ELSE 'uploaded' END;
END $$;
REVOKE ALL ON FUNCTION public.stip_portal_record(text,uuid,text,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stip_portal_record(text,uuid,text,text,integer) TO service_role;