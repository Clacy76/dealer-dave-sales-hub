/** Customer-stated visit facts only. QR scans never establish physical presence. */
export type VisitMessage = { role: string; body: string };
export type VisitRequest = { kind: 'on_lot' | 'appointment' | 'pricing'; name: string; location: string; email: string; phone: string; time: string; consent: true };
export type VisitPlan = { reply: string; request?: VisitRequest };
export function planVisit(messages: VisitMessage[], price: number | null): VisitPlan | null {
  let presence: 'on_lot' | 'remote' | null = null;
  let interested = false, accepted = false, declined = false, consent = false, pricingOnly = false;
  let name = '', location = '', email = '', phone = '', time = '';
  let previous = '', engaged = false;
  const prompt = /physically at the dealership|test drive it while|appointment request|ask the team to verify|desk pricing check|share these details|what name|where should the team find you|what date and time|email or phone number/i;
  for (const m of messages) {
    if (m.role !== 'customer' && m.role !== 'user') { previous = m.body; continue; }
    const t = m.body.trim();
    engaged = prompt.test(previous) && !/[?]\s*$/.test(t); // a fresh question is not an answer
    if (/\b(?:cancel|don'?t send|do not send|stop (?:the )?request|withdraw)\b/i.test(t)) { declined = true; accepted = false; consent = false; }
    if (/\b(test[ -]?drive|payments?|financ\w*|ready to buy|buy it|appointment|pricing check|check (?:the )?(?:price|savings)|ask (?:the )?team)\b/i.test(t)) { interested = true; engaged = true; }
    if (/ask the team to verify|desk pricing check/i.test(previous) && /^(yes|yeah|yep|please|sure|go ahead)\b/i.test(t)) { interested = true; pricingOnly = true; accepted = true; }
    if (/\btest[ -]?drive|appointment\b/i.test(t)) pricingOnly = false;
    if (/\b(not (?:there|at the dealership)|at home|off[ -]lot|remote|come in|visit tomorrow|planning (?:a |to )?visit|plan(?:ning)? to (?:come|stop)|coming (?:in|by)|on my way)\b/i.test(t)) presence = 'remote';
    else if (/\b(on (?:the )?lot|at (?:the )?dealership|here at|outside (?:by|near)|in (?:the )?(?:showroom|parking lot)|(?:i'?m|i am) here)\b/i.test(t)) presence = 'on_lot';
    else if (/physically at the dealership/i.test(previous) && /^(yes|yeah|yep|i am)\b/i.test(t)) presence = 'on_lot';
    else if (/physically at the dealership/i.test(previous) && /^(no|nope)\b/i.test(t)) presence = 'remote';
    if (/test drive it while|appointment request|ask the team to verify|desk pricing check|share these details/i.test(previous)) {
      if (/^(no|nope|not now|no thanks)\b/i.test(t)) { declined = true; accepted = false; consent = false; }
      else if (/^(yes|yeah|yep|please|sure|go ahead)\b/i.test(t)) { accepted = true; declined = false; if (/share these details/i.test(previous)) consent = true; }
    }
    const n = t.match(/\b(?:my name is|name:)\s*([^,.!;\n]{1,80})/i);
    if (n) name = n[1]?.trim() ?? '';
    else if (/what name/i.test(previous) && !/^(yes|no)\b/i.test(t)) name = t.slice(0,80);
    const l = t.match(/\b(?:location:|i(?:'m| am) (?:outside|standing|waiting))\s*([^.!;\n]{1,160})/i);
    if (l) location = l[1]?.trim() ?? '';
    else if (/where should the team find you/i.test(previous)) location = t.slice(0,160);
    email = t.match(/\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b/i)?.[0] ?? email;
    phone = t.match(/(?:\+?\d[\d ()-]{6,}\d)/)?.[0] ?? phone;
    if (/what date and time/i.test(previous) || /^(?:time:|tomorrow|today|next |\d{4}-\d{2}-\d{2})/i.test(t)) time = t.replace(/^time:\s*/i,'').slice(0,160);
    if (n || l || /@|\d{3}[ -.]?\d{4}/.test(t)) engaged = true; // volunteered details continue the flow
    previous = ''; // A question consumes only its immediate customer answer, not later contact details.
  }
  // Only take over a turn that raises visit interest or answers Dave's own visit question; other questions go to the AI.
  if (!interested || declined || (!engaged && !consent)) return null;
  const latest = messages[messages.length - 1];
  // Do not let remembered consent hijack later vehicle questions or auto-retry failed requests.
  if (consent && latest && /[?]|\b(?:tell me|what|how|show me)\b/i.test(latest.body)) return null;
  const prefix = price === null ? 'The team can verify the current price and payment options. ' : '';
  if (!presence && price === null && !accepted) return { reply: prefix + 'Would you like me to ask the team to verify the current price and payment options?' };
  if (!presence) return { reply: prefix + 'Are you physically at the dealership, or planning a visit?' };
  if (!accepted) return { reply: prefix + (presence === 'on_lot' ? "Would you like to test drive it while you're here?" : 'Would you like me to send an appointment request for a test drive?') };
  if (!name) return { reply: 'What name should I give the team?' };
  if (presence === 'on_lot' && !location) return { reply: 'Where should the team find you?' };
  if (presence === 'remote' && !pricingOnly && !time) return { reply: 'What date and time would you like to visit, in the dealership’s local time?' };
  if (presence === 'remote' && !email && !phone) return { reply: 'What email or phone number can the team use to confirm your visit?' };
  if (!consent) return { reply: pricingOnly ? 'May I share these details with the dealership team for a desk pricing check? Any savings need their confirmation.' : presence === 'on_lot' ? 'May I share these details with the dealership team to request the vehicle key and, if available, bottled water?' : 'May I share these details with the dealership team as a pending appointment request? They’ll need to confirm the time.' };
  return { reply: '', request: { kind: pricingOnly ? 'pricing' : presence === 'on_lot' ? 'on_lot' : 'appointment', name, location, email, phone, time, consent: true } };
}

export type VisitResult = { queued: boolean; duplicate?: boolean; blocked?: 'contact_contract' | 'selected_vehicle' | 'release_gate' };
export async function executeVisit(plan: VisitPlan, send: (request: VisitRequest) => Promise<VisitResult>): Promise<string> {
  if (!plan.request) return plan.reply;
  try {
    const result = await send(plan.request);
    if (result.blocked === 'contact_contract') return 'I couldn’t send that request: the current request service requires both email and phone. You don’t need to give me a phone number for on-lot help—please ask the desk directly. I can keep helping with the car.';
    if (result.blocked === 'selected_vehicle') return 'I couldn’t send a request for the selected vehicle safely. Please ask the desk about this car directly; I can keep helping here.';
    if (result.blocked === 'release_gate') return 'Team requests are unavailable right now; nothing was sent. Please ask the dealership team directly. I can keep helping with the car.';
    if (!result.queued) throw new Error('Not queued');
    if (result.duplicate) return 'Your request is already with the team; I haven’t sent another. The team still needs to confirm.';
    return plan.request.kind === 'on_lot' ? 'Your request for the key and, if available, bottled water has been sent to the team. They still need to confirm; I can keep helping meanwhile.' : plan.request.kind === 'pricing' ? 'Your desk pricing check has been sent to the team. Any price, payment or savings still needs their confirmation.' : 'Your appointment request has been sent to the team. It’s pending their confirmation, not a booking yet.';
  } catch { return 'I couldn’t send that request, so it isn’t confirmed. You can ask the dealership team directly; I can keep helping with the vehicle.'; }
}