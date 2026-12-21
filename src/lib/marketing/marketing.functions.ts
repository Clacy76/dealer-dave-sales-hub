import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CHANNEL_IDS, CHANNELS, type Channel } from "./channels";
import { checkDraft, blocking, copyBlockReason, isOfferPost, postText, promoActive, type GuardFacts } from "./guard";

type Ctx = { supabase: any; userId: string };
const uuid = z.string().uuid();
const ChannelZ = z.enum(CHANNEL_IDS as [Channel, ...Channel[]]);

async function member(c: Ctx, d: string) {
  const { data } = await c.supabase.rpc("is_member", { _user_id: c.userId, _dealership_id: d });
  if (!data) throw new Error("Not a member of this dealership.");
}

async function guardFacts(c: Ctx, d: string, vehicleIds: string[], promotionId: string | null): Promise<GuardFacts> {
  const [{ data: vs }, { data: s }, { data: dealer }, { data: found }] = await Promise.all([
    vehicleIds.length ? c.supabase.from("vehicles").select("price, msrp").eq("dealership_id", d).in("id", vehicleIds) : { data: [] },
    c.supabase.from("marketing_settings").select("banned_phrases").eq("dealership_id", d).maybeSingle(),
    c.supabase.from("dealerships").select("phone").eq("id", d).single(),
    promotionId ? c.supabase.from("marketing_promotions").select("title, details, disclaimer, starts_on, ends_on").eq("id", promotionId).eq("dealership_id", d).eq("approved", true).maybeSingle() : { data: null },
  ]);
  // Re-read on every check: a promotion that expired, was switched off, reworded or belongs to another dealership stops counting.
  const promo = found && promoActive(found, new Date().toISOString().slice(0, 10)) ? { title: String(found.title ?? ""), details: String(found.details ?? ""), disclaimer: String(found.disclaimer ?? "") } : null;
  return {
    prices: (vs ?? []).flatMap((v: { price: number | null; msrp: number | null }) => [v.price, v.msrp].filter((x): x is number => x != null)),
    bannedPhrases: s?.banned_phrases ?? ["guaranteed approval", "everyone approved", "no credit check"],
    dealerPhone: dealer?.phone ?? null,
    promotionTexts: promo ? [promo.title, promo.details, promo.disclaimer].map((t: string) => t.replace(/\s/g, "")) : [],
    promotion: promo, promotionSelected: !!promotionId,
  };
}

const ProposalZ = z.object({
  channel: ChannelZ, title: z.string().max(200), body: z.string().min(1).max(20000), hashtags: z.array(z.string().max(60)).max(30),
  media_concept: z.string().max(2000), vehicle_ids: z.array(uuid).max(5), photo_ids: z.array(uuid).max(10), promotion_id: uuid.nullable(),
});
export type Proposal = z.infer<typeof ProposalZ> & { flags: ReturnType<typeof checkDraft> };

export const marketingChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ dealershipId: uuid, message: z.string().min(1).max(2000), vehicleIds: z.array(uuid).max(3), channels: z.array(ChannelZ).min(1).max(6), promotionId: uuid.nullable() }).parse(i))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const sb = c.supabase; const d = data.dealershipId;
    await member(c, d);
    const [{ data: vehicles }, { data: photos }, { data: dealer }, { data: profile }, { data: card }, { data: settings }, { data: promos }, { data: history }] = await Promise.all([
      data.vehicleIds.length ? sb.from("vehicles").select("id, year, make, model, trim_level, price, msrp, mileage, exterior_color, interior_color, body_style, drivetrain, engine, transmission, fuel_type, condition, status, stock_number, specs_verified, description").eq("dealership_id", d).in("id", data.vehicleIds) : { data: [] },
      data.vehicleIds.length ? sb.from("vehicle_photos").select("id, vehicle_id, caption, position").eq("dealership_id", d).eq("approved", true).in("vehicle_id", data.vehicleIds).order("position").limit(20) : { data: [] },
      sb.from("dealerships").select("name, phone, website, timezone").eq("id", d).single(),
      sb.from("profiles").select("full_name, title, phone").eq("id", c.userId).maybeSingle(),
      sb.from("business_cards").select("display_name, title, phone, token").eq("dealership_id", d).eq("user_id", c.userId).maybeSingle(),
      sb.from("marketing_settings").select("brand_guidelines, banned_phrases, allowed_channels").eq("dealership_id", d).maybeSingle(),
      sb.from("marketing_promotions").select("id, title, details, disclaimer, starts_on, ends_on").eq("dealership_id", d).eq("approved", true),
      sb.from("marketing_chat_messages").select("role, body").eq("dealership_id", d).eq("user_id", c.userId).order("created_at", { ascending: false }).limit(6),
    ]);
    const allowed: string[] = settings?.allowed_channels ?? CHANNEL_IDS;
    const channels = data.channels.filter((ch) => allowed.includes(ch));
    if (!channels.length) throw new Error("None of those channels are allowed by your dealership.");
    const today = new Date().toISOString().slice(0, 10);
    const activePromos = (promos ?? []).filter((p: { starts_on: string | null; ends_on: string | null }) => promoActive(p, today));
    const promo = data.promotionId ? activePromos.find((p: { id: string }) => p.id === data.promotionId) ?? null : null;
    if (data.promotionId && !promo) throw new Error("That promotion isn't approved or active.");
    const unavailable = (vehicles ?? []).filter((v: { status: string }) => v.status !== "available");
    const { readGamePlanContext } = await import('@/lib/game-plan/context.server');
    const daily_game_plan = await readGamePlanContext(sb, d);
    const facts = {
      daily_game_plan,
      dealership: dealer, salesperson: { name: card?.display_name ?? profile?.full_name ?? null, title: card?.title ?? profile?.title ?? null, phone: card?.phone ?? null },
      brand_guidelines: settings?.brand_guidelines || null, banned_phrases: settings?.banned_phrases ?? [],
      vehicles: (vehicles ?? []).map((v: { specs_verified?: boolean }) => ({ ...v, note: v.specs_verified ? "specs verified" : "specs NOT verified: mention only year/make/model/trim/color/mileage/price" })),
      approved_photos: (photos ?? []).filter((p: { caption: string | null }) => !/^SYNTHETIC SAMPLE/i.test(p.caption ?? "")).map((p: { id: string; vehicle_id: string; caption: string | null }) => ({ id: p.id, vehicle_id: p.vehicle_id, caption: p.caption })),
      promotion: promo, requested_channels: channels.map((ch) => ({ id: ch, ...CHANNELS[ch] })),
    };
    const { getAgentProvider } = await import("@/lib/agents/workforce.server");
    const { MARKETING_SYSTEM } = await import("./prompt.server");
    const past = [...(history ?? [])].reverse().map((m: { role: string; body: string }) => `${m.role === "user" ? "Salesperson" : "Agent"}: ${m.body.slice(0, 600)}`).join("\n");
    let raw: { reply?: unknown; drafts?: unknown };
    try {
      raw = JSON.parse(await getAgentProvider().complete({ task: "draft", system: MARKETING_SYSTEM, input: `FACTS:\n${JSON.stringify(facts)}\n\nRecent chat:\n${past || "(none)"}\n\nSalesperson: ${data.message}` }));
    } catch (e) {
      const { friendlyAiError } = await import("@/lib/agents/personas.server");
      throw new Error(friendlyAiError(String((e as Error)?.message ?? e)));
    }
    const vIds = new Set((vehicles ?? []).map((v: { id: string }) => v.id));
    const pIds = new Set(facts.approved_photos.map((p: { id: string }) => p.id));
    const gf = await guardFacts(c, d, [...vIds] as string[], promo?.id ?? null);
    const proposals: Proposal[] = (Array.isArray(raw.drafts) ? raw.drafts : []).slice(0, 6).flatMap((x: { hashtags?: unknown; vehicle_ids?: unknown; photo_ids?: unknown; promotion_id?: unknown; title?: unknown; media_concept?: unknown }) => {
      const parsed = ProposalZ.safeParse({ ...x, hashtags: Array.isArray(x.hashtags) ? x.hashtags.map((h) => String(h).replace(/^#?/, "#").replace(/\s/g, "")).slice(0, 30) : [],
        vehicle_ids: Array.isArray(x.vehicle_ids) ? x.vehicle_ids.filter((i) => vIds.has(i as string)) : [], photo_ids: Array.isArray(x.photo_ids) ? x.photo_ids.filter((i) => pIds.has(i as string)) : [],
        promotion_id: promo && x.promotion_id === promo.id ? promo.id : null, title: String(x.title ?? "").slice(0, 200), media_concept: String(x.media_concept ?? "").slice(0, 2000) });
      if (!parsed.success || !channels.includes(parsed.data.channel)) return [];
      return [{ ...parsed.data, flags: checkDraft(postText(parsed.data), parsed.data.channel, parsed.data.promotion_id ? gf : { ...gf, promotion: null, promotionSelected: false }) }];
    });
    const reply = String(raw.reply ?? "").slice(0, 3000) || (proposals.length ? "Here are your drafts." : "I couldn't produce a useful answer — try rephrasing.");
    const notes = [unavailable.length ? `Heads up: ${unavailable.length} selected vehicle(s) aren't marked available — I didn't promise availability.` : "", (vehicles?.length && !facts.approved_photos.length) ? "No approved photos for these vehicles, so drafts have no images attached. Ask a manager to approve photos." : ""].filter(Boolean);
    const agentBody = [reply, ...notes].join("\n\n");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r1 = await supabaseAdmin.from("marketing_chat_messages").insert({ dealership_id: d, user_id: c.userId, role: "user", body: data.message, proposals: [] });
    const r2 = r1.error ? r1 : await supabaseAdmin.from("marketing_chat_messages").insert({ dealership_id: d, user_id: c.userId, role: "agent", body: agentBody, proposals: JSON.parse(JSON.stringify(proposals)) });
    const chatErr = r2.error;
    if (chatErr) { console.error("marketing chat save failed", chatErr); throw new Error("Couldn't save the conversation. Please try again."); }
    await sb.from("audit_events").insert({ dealership_id: d, actor_id: c.userId, action: "marketing.ai_chat", entity: "marketing_chat", details: { channels, vehicles: [...vIds], proposals: proposals.length, flagged: proposals.filter((p) => blocking(p.flags)).length } });
    return { reply: agentBody, proposals };
  });

export const saveMarketingDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ dealershipId: uuid, postId: uuid.nullable(), scope: z.enum(["personal", "official"]), aiGenerated: z.boolean(), draft: ProposalZ }).parse(i))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; const p = data.draft;
    await member(c, d);
    if (p.vehicle_ids.length) {
      const { data: vs } = await c.supabase.from("vehicles").select("id").eq("dealership_id", d).in("id", p.vehicle_ids);
      if ((vs ?? []).length !== p.vehicle_ids.length) throw new Error("A vehicle isn't in this dealership's inventory.");
    }
    if (p.photo_ids.length) {
      const { data: ph } = await c.supabase.from("vehicle_photos").select("id").eq("dealership_id", d).eq("approved", true).in("id", p.photo_ids);
      if ((ph ?? []).length !== p.photo_ids.length) throw new Error("Only approved photos from this dealership can be attached.");
    }
    const flags = checkDraft(postText(p), p.channel, await guardFacts(c, d, p.vehicle_ids, p.promotion_id));
    const row = { title: p.title, body: p.body, hashtags: p.hashtags, media_concept: p.media_concept, vehicle_ids: p.vehicle_ids, photo_ids: p.photo_ids, promotion_id: p.promotion_id, channel: p.channel, scope: data.scope, guard_flags: flags as never };
    if (data.postId) {
      const { data: r, error } = await c.supabase.from("marketing_posts").update(row).eq("id", data.postId).eq("dealership_id", d).select("id").maybeSingle();
      if (error) throw new Error(error.message);
      if (!r) throw new Error("Only your own drafts or posts with changes requested can be edited.");
      return { id: r.id, flags };
    }
    const { data: r, error } = await c.supabase.from("marketing_posts").insert({ ...row, dealership_id: d, author_id: c.userId, ai_generated: data.aiGenerated }).select("id").single();
    if (error) throw new Error(error.message);
    return { id: r.id, flags };
  });

export const transitionMarketingPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ postId: uuid, action: z.enum(["submit", "approve", "reject", "schedule", "mark_published", "mark_failed", "reopen"]), reason: z.string().max(500).optional(), when: z.string().datetime({ offset: true }).optional(), url: z.string().url().max(500).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const c = context as Ctx;
    const verb = { submit: "submitting", approve: "approving", schedule: "scheduling", mark_published: "marking it published" } as const;
    if (data.action === "submit" || data.action === "approve" || data.action === "schedule" || data.action === "mark_published") {
      const { data: p } = await c.supabase.from("marketing_posts").select("dealership_id, title, body, hashtags, channel, vehicle_ids, promotion_id").eq("id", data.postId).maybeSingle();
      if (!p) throw new Error("Post not found.");
      const flags = checkDraft(postText(p), p.channel, await guardFacts(c, p.dealership_id, p.vehicle_ids, p.promotion_id));
      if (blocking(flags)) throw new Error(`Fix before ${verb[data.action]}: ${flags.filter((f) => f.block).map((f) => f.message).join(" ")}`);
      if (data.action === "approve" && isOfferPost(postText(p), p.promotion_id)) {
        const { data: mgr } = await c.supabase.rpc("is_dealer_manager", { _u: c.userId, _d: p.dealership_id });
        if (!mgr) throw new Error("This post makes an offer, so a manager has to approve it. Offer posts can't be self-approved.");
      }
    }
    const { data: status, error } = await c.supabase.rpc("marketing_transition", { _post: data.postId, _action: data.action, _reason: data.reason ?? null, _when: data.when ?? null, _url: data.url ?? null });
    if (error) throw new Error(error.message);
    return { status: status as string };
  });

/** Re-checks a saved post right before its text is copied or downloaded for posting. Read-only. */
export const checkMarketingCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ postId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const c = context as Ctx;
    const { data: p } = await c.supabase.from("marketing_posts").select("dealership_id, status, title, body, hashtags, channel, vehicle_ids, promotion_id").eq("id", data.postId).maybeSingle();
    if (!p) throw new Error("Post not found.");
    const text = postText(p);
    const offer = isOfferPost(text, p.promotion_id);
    const flags = offer ? checkDraft(text, p.channel, await guardFacts(c, p.dealership_id, p.vehicle_ids, p.promotion_id)) : [];
    return { reason: copyBlockReason({ status: p.status, offer, flags }) };
  });
