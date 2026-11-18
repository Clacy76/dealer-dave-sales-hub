import { queryOptions } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type StaffPerson = { user_id: string; name: string; manager: boolean };
export type StaffThread = { id: string; created_by: string; title: string; kind: 'direct' | 'meeting'; location: string | null; note: string; created_at: string; unread: number; people: { id: string; name: string }[] };
export type StaffMessage = { id: string; seq: number; sender_id: string; body: string; created_at: string };
export const staffInbox = (dealer: string) => queryOptions({
 queryKey: ['staff-inbox', dealer], refetchInterval: 10000,
 queryFn: async () => { const { data, error } = await supabase.rpc('staff_inbox', { _d: dealer }); if (error) throw error; return data as unknown as StaffThread[]; },
});
export const staffDirectory = (dealer: string) => queryOptions({ queryKey: ['staff-directory', dealer], queryFn: async () => {
 const { data, error } = await supabase.rpc('staff_directory', { _d: dealer }); if (error) throw error; return data as StaffPerson[];
}});
export const staffMessages = (thread: string) => queryOptions({ queryKey: ['staff-messages', thread], refetchInterval: 10000, queryFn: async () => {
 const { data, error } = await supabase.from('staff_messages').select('id,seq,sender_id,body,created_at').eq('thread_id', thread).order('seq', { ascending: false }).limit(100);
 if (error) throw error; return (data as StaffMessage[]).reverse();
}});