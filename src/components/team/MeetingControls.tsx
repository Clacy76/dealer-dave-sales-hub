import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Megaphone, MessageSquare, Send } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

export function MeetingControls({ dealershipId, manager, tower = false }: { dealershipId: string; manager: boolean; tower?: boolean }) {
 const [open, setOpen] = useState(false); const [location, setLocation] = useState('Sales Desk'); const [note, setNote] = useState('');
 const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [sent, setSent] = useState(false); const [request, setRequest] = useState('');
 const qc = useQueryClient();
 async function send() {
  setBusy(true); setError('');
  try { const { error: failure } = await supabase.rpc('staff_call_meeting', { _d: dealershipId, _location: location, _note: note, _request: request });
   if (failure) throw failure; setSent(true); setOpen(false); qc.invalidateQueries({ queryKey: ['alerts', dealershipId] }); qc.invalidateQueries({ queryKey: ['staff-inbox', dealershipId] });
  } catch (e) { setError(e instanceof Error ? e.message : (e as {message?:string}).message ?? 'Meeting alert could not be sent. Retry.'); } finally { setBusy(false); }
 }
 return <div className="mt-3 space-y-2">
  <div className="flex flex-wrap gap-2">
   {manager && <Button className={tower ? 'crm-desk-control' : ''} onClick={() => { setRequest(crypto.randomUUID()); setSent(false); setError(''); setOpen(true); }}><Megaphone className="size-4 shrink-0" />Call Sales Meeting</Button>}
   <Button asChild variant="outline" className={tower ? 'crm-desk-control' : ''}><Link to="/d/$dealershipId/internal-chat" params={{ dealershipId }}><MessageSquare className="size-4" />Internal Chat</Link></Button>
  </div>
  {sent && <p role="status" className="text-sm text-muted-foreground">Meeting alert sent to the active dealership team.</p>}
  <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}><DialogContent className="crm-paper-overlay max-w-sm"><DialogHeader><DialogTitle>Call Sales Meeting</DialogTitle><DialogDescription>{location === 'Internal Chat' ? 'The team will receive a private meeting chat link.' : 'The team will receive an in-app meeting alert.'}</DialogDescription></DialogHeader>
   <fieldset disabled={busy} className="space-y-3"><Label htmlFor="meeting-place">Location</Label><select id="meeting-place" className="h-11 w-full rounded-md border bg-background px-3 text-sm" value={location} onChange={e => {setLocation(e.target.value); setRequest(crypto.randomUUID());}}>{['Sales Desk','Conference Room','Internal Chat'].map(place => <option key={place}>{place}</option>)}</select>
    <Label htmlFor="meeting-note">Short note (optional)</Label><Input id="meeting-note" maxLength={240} value={note} onChange={e => {setNote(e.target.value); setRequest(crypto.randomUUID());}} />
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button className={tower ? 'crm-desk-control w-full' : 'w-full'} disabled={busy} onClick={send}><Send className="size-4" />{busy ? 'Sending…' : 'Send Meeting Alert'}</Button>
   </fieldset></DialogContent></Dialog>
 </div>;
}