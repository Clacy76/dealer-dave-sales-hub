import { beforeEach, describe, expect, it, vi } from 'vitest';
import { acceptedContactMapping, reengagementNotification, SHOPPER_REENGAGEMENT_READY, type AcceptedHandoff, type CanonicalContact, type ShopperEngagement, type VerifiedContactMapping } from './shopper-reengagement';
import { prepareAcceptedHandoffMapping, prepareShopperReengagement, type AtomicReengagementStore } from './shopper-reengagement.server';
const dealer='18e41ad9-fe06-407b-9533-d02c7c1830b9',other='9a8a1f4c-9214-4462-a0f4-74ce194f03f6';
const one='11111111-1111-4111-8111-111111111111',two='22222222-2222-4222-8222-222222222222';
const handoff: AcceptedHandoff={dealerId:dealer,sessionDealerId:dealer,customerDealerId:dealer,conversationDealerId:dealer,shopperUserId:'verified-a',verifiedIdentity:true,customerId:'contact-a',conversationId:one,status:'claimed',contactConsent:true,canonicalAssignee:'rep-a',conversationAssignee:'rep-a',assigneeActive:true};
const contact:CanonicalContact={dealerId:dealer,customerId:'contact-a',assignedTo:'rep-a',assigneeActive:true,consentPreserved:true,conversationId:one,conversationDealerId:dealer};
const event:ShopperEngagement={dealerId:dealer,shopperUserId:'verified-a',verifiedIdentity:true,sessionId:one,kind:'vehicle',source:'vehicle_qr',episodeId:'backend-episode-1',trigger:'shopper_turn',turnPersisted:true,sessionCustomerId:'contact-a',reviewDisclosureAccepted:true};
const mapping:VerifiedContactMapping={dealerId:dealer,shopperUserId:'verified-a',customerId:'contact-a'};
let saved:VerifiedContactMapping|null,claims:Set<string>,activeEvent:ShopperEngagement,current:CanonicalContact;
const notify=vi.fn(),save=vi.fn();
/** Explicit test-only transactional fixture: never used in production or offered as durable storage. */
const store:AtomicReengagementStore={transaction:async operation=>{
  const beforeClaims=new Set(claims),beforeMapping=saved;
  try{return await operation({
    acceptedHandoff:async()=>({handoff,mapping:saved}),saveMapping:async value=>{saved=value;save(value);},
    engagedSession:async()=>({event:activeEvent,mapping:saved,contact:current}),
    claimEngagement:async key=>{if(claims.has(key))return false;claims.add(key);return true;},
    alertAssigned:notify,
  });}catch(error){claims=beforeClaims;saved=beforeMapping;throw error;}
}};
beforeEach(()=>{vi.clearAllMocks();saved=null;claims=new Set();activeEvent={...event};current={...contact};notify.mockResolvedValue(undefined);});
describe('accepted handoff verified contact mapping preparation',()=>{
  it('reuses the canonical same-dealer verified-account/contact mapping without copying an assignee',async()=>{
    expect(await prepareAcceptedHandoffMapping(store)).toEqual(mapping);expect(save).toHaveBeenCalledOnce();
    expect(await prepareAcceptedHandoffMapping(store)).toEqual(mapping);expect(save).toHaveBeenCalledOnce();expect(saved).not.toHaveProperty('assignedTo');
  });
  it('requires accepted handoff and affirmative existing contact consent',()=>{
    expect(()=>acceptedContactMapping({...handoff,status:'requested'},null)).toThrow('Accepted');
    expect(()=>acceptedContactMapping({...handoff,contactConsent:false},null)).toThrow('consented');
  });
  it('never maps unverified names/email and refuses conflicting historical contact mapping',()=>{
    expect(()=>acceptedContactMapping({...handoff,verifiedIdentity:false},null)).toThrow('Verified');
    expect(()=>acceptedContactMapping(handoff,{...mapping,customerId:'old-contact'})).toThrow('conflicts');
  });
  it.each(['sessionDealerId','customerDealerId','conversationDealerId'] as const)('denies cross-dealer %s',field=>{
    expect(()=>acceptedContactMapping({...handoff,[field]:other},null)).toThrow('Same dealership');
  });
  it('fails closed when legacy handoff/contact assignment diverges or assignee is inactive',()=>{
    expect(()=>acceptedContactMapping({...handoff,canonicalAssignee:'former-rep'},null)).toThrow('reconciled');
    expect(()=>acceptedContactMapping({...handoff,assigneeActive:false},null)).toThrow('reconciled');
  });
});
describe('two-session reassignment-aware engagement and mocked in-app notifications',()=>{
  it('alerts only current rep once in session one, reassigns then alerts only new rep once in session two',async()=>{
    await prepareAcceptedHandoffMapping(store);
    expect(await prepareShopperReengagement(store)).toMatchObject({notified:true,recipient:'rep-a'});
    expect(await prepareShopperReengagement(store)).toEqual({notified:false,reason:'already_notified'});
    current={...contact,assignedTo:'rep-b'};
    expect(await prepareShopperReengagement(store)).toEqual({notified:false,reason:'already_notified'});
    activeEvent={...event,sessionId:two,kind:'website',source:'dealer_website',episodeId:'backend-episode-2'};
    expect(await prepareShopperReengagement(store)).toMatchObject({notified:true,recipient:'rep-b'});
    expect(await prepareShopperReengagement(store)).toEqual({notified:false,reason:'already_notified'});
    expect(notify).toHaveBeenCalledTimes(2);
    expect(notify.mock.calls.map(args=>(args[0] as {userId:string}).userId)).toEqual(['rep-a','rep-b']);
    expect(notify.mock.calls[1]?.[0]).toMatchObject({kind:'customer_message',priority:'normal',entityId:one,link:`/d/${dealer}/conversations?shopperSession=${two}&sessionKind=website`});
    expect(saved).toEqual(mapping);expect(current.conversationId).toBe(one);expect(save).toHaveBeenCalledOnce();
  });
  it('supports a backend-issued resumed episode in the same session, not new per-message keys',async()=>{
    saved=mapping;await prepareShopperReengagement(store);await prepareShopperReengagement(store);
    activeEvent={...event,episodeId:'backend-resume-2'};await prepareShopperReengagement(store);await prepareShopperReengagement(store);
    expect(notify).toHaveBeenCalledTimes(2);expect(claims.size).toBe(2);
  });
  it.each(['page_open','assistant_turn'] as const)('never triggers on %s',async trigger=>{
    saved=mapping;activeEvent={...event,trigger};expect(await prepareShopperReengagement(store)).toMatchObject({notified:false});expect(notify).not.toHaveBeenCalled();expect(claims.size).toBe(0);
  });
  it('never alerts an unfinished/unpersisted shopper turn',async()=>{
    saved=mapping;activeEvent={...event,turnPersisted:false};await prepareShopperReengagement(store);expect(notify).not.toHaveBeenCalled();
  });
  it.each(['vehicle_qr','showroom_qr','dealer_website'] as const)('uses connected %s regardless of location and without a browser recipient',source=>{
    const plan=reengagementNotification({...event,source,kind:source==='vehicle_qr'?'vehicle':'website'},mapping,contact);
    expect(plan).toMatchObject({notify:true,userId:'rep-a'});expect(plan).not.toHaveProperty('email');expect(plan).not.toHaveProperty('push');
  });
  it('does not pretend the personal consumer app is connected',()=>{
    expect(reengagementNotification({...event,kind:'consumer',source:'consumer_app'},mapping,contact)).toMatchObject({notify:false,reason:'consumer_not_connected'});expect(SHOPPER_REENGAGEMENT_READY).toBe(false);
  });
  it('does not alert unassigned or inactive reps, missing consent or unverified identity',async()=>{
    saved=mapping;
    for(const value of [{...contact,assignedTo:null},{...contact,assigneeActive:false},{...contact,consentPreserved:false}]){current=value;await prepareShopperReengagement(store);}
    current=contact;activeEvent={...event,verifiedIdentity:false};await prepareShopperReengagement(store);
    activeEvent={...event,reviewDisclosureAccepted:false};await prepareShopperReengagement(store);expect(notify).not.toHaveBeenCalled();expect(claims.size).toBe(0);
  });
  it('denies token/contact substitution and other-dealer shopper mappings',()=>{
    for(const value of [{...event,dealerId:other},{...event,shopperUserId:'other-shopper'},{...event,sessionCustomerId:'other-contact'}])expect(reengagementNotification(value,mapping,contact).notify).toBe(false);
    expect(reengagementNotification(event,{...mapping,dealerId:other},contact).notify).toBe(false);
    expect(reengagementNotification(event,mapping,{...contact,conversationDealerId:other}).notify).toBe(false);
  });
  it('rolls back the claim if transactional notification insertion fails and retries the same key',async()=>{
    saved=mapping;notify.mockRejectedValueOnce(new Error('notification insert failed'));
    await expect(prepareShopperReengagement(store)).rejects.toThrow('insert failed');expect(claims.size).toBe(0);
    expect(await prepareShopperReengagement(store)).toMatchObject({notified:true});expect(claims.size).toBe(1);
    expect(notify.mock.calls[0]?.[0]).toEqual(notify.mock.calls[1]?.[0]);
  });
});