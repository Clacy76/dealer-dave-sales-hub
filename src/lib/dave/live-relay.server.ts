// Adapted from DealerIQ Academy's Scout live relay (proven GPT Live WebRTC + client delegation pattern).
import process from "node:process";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { guardReply } from "./vehicle-chat-guard";
import { qrVehicleFacts } from "@/lib/qr/vehicle-facts.server";
import { CUSTOMER_QR_SUBMISSION_ENABLED } from "@/lib/release-gates";
import { daveSalesPrompt } from "./sales-brain";
import { needsFromMessages, needsContext } from './needs';
import { vehicleIntel, type VehicleIntel } from "./vehicle-intel.server";
import {shoppingInventory,admitPublicAi} from './shopping.server';
import {selectedVehicleToken,emptyShoppingFilters,shoppingFiltersFromMessages,redactCreditScore,serviceDiscovery} from './shopping';
import { visitTurn } from './visit.server';
import { colorPivotReply } from './aging';
import { acquisitionTurn } from './acquisition.server';
import { liveChatLanguage, liveLanguageInstruction, liveOpeningInstruction, type PublicChatLanguage } from './public-chat-language';
import { spokenMoney } from './spoken-money';

type ModelMessage = { role: "user" | "assistant"; content: string };
type CurriculumResult = never;
type VehicleFacts = NonNullable<Awaited<ReturnType<typeof qrVehicleFacts>>>;

export type LiveConfig = {
  baseURL: string;
  key: string;
  liveModel: string;
  backendModel: string;
  openingInstructions?: string;
  authURL: string;
  authKey: string;
  /** Caller IP from the edge, used only to key public card voice rate limits. */
  clientIp?: string | undefined;
};

// Fill from co-loaded knowledge: the gateway URL, the Live model and the resolved chat model.
const liveSettings = { baseURL: "https://ai.gateway.lovable.dev/v1", liveModel: "openai/gpt-live-1", backendModel: "openai/gpt-6-astra" };

export type LiveSocket = {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onMessage(handler: (data: unknown) => void): void;
  onClose(handler: () => void): void;
  onError(handler: () => void): void;
};

export type LiveExecutionContext = { waitUntil(task: Promise<unknown>): void };
export type LiveConnector = (url: string, headers: Record<string, string>, signal: AbortSignal) => Promise<LiveSocket>;

type WorkerSocket = WebSocket & { accept(): void };
declare const WebSocketPair: { new (): { 0: WorkerSocket; 1: WorkerSocket } };
type Transcript = {
  role: "user" | "assistant";
  text: string;
  start_ms: number;
  end_ms: number;
  listeningSound: boolean;
};
type ProviderEvent = {
  type: string;
  client_event_id?: string;
  error?: { client_event_id?: string; message?: string };
  session?: { id: string };
  delta?: string;
  start_ms?: number;
  end_ms?: number;
  offset_ms?: number;
  delegation?: { id: string; target: string };
};

export function getLiveConfig(): LiveConfig {
  const config: LiveConfig = {
    ...liveSettings,
    key: process.env["LOVABLE_API_KEY"] ?? "",
    authURL: process.env["SUPABASE_URL"] ?? "",
    authKey: process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "",
    openingInstructions: "Say: \"Hi, I'm Dave. How can I help you?\" Then stop and listen.",
  };
  if ([config.baseURL, config.key, config.liveModel, config.backendModel].some((value) => !value)) {
    throw new Error("Missing Live relay configuration");
  }
  return config;
}

function gatewayAPIBase(baseURL: string) {
  return `${baseURL.replace(/\/+$/, "").replace(/\/v1$/, "")}/v1`;
}

async function gatewayRejection(response: Response) {
  const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
  const message = typeof body?.message === "string" ? body.message.slice(0, 300) : "";
  return new Error(message || `Voice gateway rejected the connection (${response.status})`);
}

// Preview/edge proxies rewrite Host, so also accept the forwarded host and our own app hosts.
function trustedLiveOrigin(origin: string, request: Request): boolean {
  let o: URL;
  try { o = new URL(origin); } catch { return false; }
  if (o.origin === new URL(request.url).origin) return true;
  if (o.protocol !== "https:") return false;
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
  if (forwarded && forwarded === o.host.toLowerCase()) return true;
  return /^(newlook\.dealeriq\.co|dealer-dave-sales-hub\.lovable\.app|[a-z0-9-]*5255f90f-be74-43ae-a104-bcbbed2984a9[a-z0-9-]*\.(lovable\.app|lovableproject\.com))$/.test(o.hostname);
}

export function validateLiveUpgrade(request: Request, options: { allowMissingOrigin?: boolean } = {}): Response | null {
  const origin = request.headers.get("origin");
  if (origin === null ? !options.allowMissingOrigin : !trustedLiveOrigin(origin, request)) {
    return new Response("Voice connection origin rejected", { status: 403 });
  }
  if (request.method !== "GET" || request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return new Response("WebSocket required", { status: 426 });
  }
  return null;
}

function workerSocket(socket: WorkerSocket): LiveSocket {
  return {
    get readyState() {
      return socket.readyState;
    },
    send: (data) => socket.send(data),
    close: (code, reason) => socket.close(code, reason),
    onMessage: (handler) => socket.addEventListener("message", (event) => handler(event.data)),
    onClose: (handler) => socket.addEventListener("close", handler),
    onError: (handler) => socket.addEventListener("error", handler),
  };
}

export function handleLiveRequest(request: Request): Response {
  const waitUntil = (request as Request & Partial<LiveExecutionContext>).waitUntil;
  if (!waitUntil) return new Response("Live runtime unavailable", { status: 503 });
  const config = { ...getLiveConfig(), clientIp: request.headers.get("cf-connecting-ip") ?? undefined };
  const rejected = validateLiveUpgrade(request);
  if (rejected) return rejected;
  const pair = new WebSocketPair();
  pair[1].accept();
  bindLiveConnection(workerSocket(pair[1]), config, { waitUntil }, async (url, headers, signal) => {
    const response = await fetch(url, { headers: { ...headers, Upgrade: "websocket" }, signal });
    const socket = (response as Response & { webSocket?: WorkerSocket | null }).webSocket;
    if (!socket) throw await gatewayRejection(response);
    socket.accept();
    return workerSocket(socket);
  });
  const response: ResponseInit & { webSocket: WebSocket } = { status: 101, webSocket: pair[0] };
  return new Response(null, response);
}

function daveInstructions(facts: VehicleFacts, dealer: string, title: string, language: PublicChatLanguage) {
  return `You are Dave, the friendly AI voice guide for ${dealer}. A shopper scanned the QR sticker on the ${title} and is talking to you on their phone. The scanned car is only a starting point: if they ask for something different (a truck, towing, more seats), follow their latest needs and never steer them back to it.
Personality: warm, upbeat, jovial but professional adult male sales guide. Natural pacing, contractions, short spoken answers. Greet exactly once, never again. If the shopper starts talking (even just "Hey Dave"), stop speaking immediately and listen; never restart the greeting.
${liveLanguageInstruction(language)}
Pronounce trims naturally (e.g. "xDrive45e" as "x-drive forty-five e").
For ANY question about this vehicle, a different type of vehicle, towing, space or seating for their family, other cars on the lot, hours, price, features, availability, trade-ins, test drives or financing, delegate to your backend and speak its answer faithfully, without adding numbers.
Also delegate EVERY guided walkaround request and continuation (next, previous, skip, stop, yes/no, use, loaded trailer weight, payload and equipment questions), and EVERY follow-up during a visit, service acquisition or pricing request, including yes/no, vehicle year/make/model/mileage/trim, optional loan discovery, skip, sale-only, names, location, contact details, time, consent, color flexibility and corrections. Speak the backend result faithfully. Never infer presence from a scan or announce an action yourself. A request is not a booking or a delivery promise.
Never invent prices, payments, rates, approvals, trade values, history or inspections. Never claim an appointment is booked; the team confirms test drives. Say AI assistant if asked whether you're human.
Do not push a salesperson; only mention tapping "Talk to the team" when they ask for a person, test drive, appointment, pricing negotiation, financing or trade appraisal. Stay on car-shopping topics.`;
}

function isListeningSound(text: string) {
  const normalized = text.toLowerCase().replace(/[\s\p{Pd}]/gu, "");
  return /^(?:m+hm+|uhhuh)[.,!]*$/.test(normalized);
}

export async function answerQuestion(
  messages: ModelMessage[],
  config: LiveConfig,
  correlation: { runID: string; sessionID: string | undefined; delegationID: string },
  signal: AbortSignal,
  consumeInput: () => void,
  ctx: { facts: VehicleFacts; dealer: string; sheet?: VehicleIntel | null; secret: string; language?: PublicChatLanguage },
) {
  signal.throwIfAborted();
  consumeInput();
  const conversational=messages.map(m=>({role:m.role==='user'?'customer':'dave',body:m.content}));
  let lookupOk=true;
  const shop=await shoppingInventory({kind:'vehicle',access:ctx.secret},shoppingFiltersFromMessages(conversational)).catch((e)=>{if(/expired|no longer available/i.test(String(e?.message)))throw e;lookupOk=false;return {ctx:{transcript:[] as {role:string;body:string}[],originalToken:null as string|null},vehicles:[],active:null,preferences:undefined,timezone:undefined};});
  const selected=selectedVehicleToken([...shop.ctx.transcript,...conversational],shop.ctx.originalToken??'');
  if(selected)await shoppingInventory({kind:'vehicle',access:ctx.secret},emptyShoppingFilters,selected);
  const selectedFacts=selected?await qrVehicleFacts(selected):null;
  if(selectedFacts){ctx.facts=selectedFacts;}
  const { publicVehicleGuidance } = await import('./vehicle-guidance.server');
  const guidance = await publicVehicleGuidance([...shop.ctx.transcript,...conversational], ctx.facts, ctx.language ?? 'en');
  if (guidance !== null) return guidance;
  const { publicWalkaroundReply } = await import('./walkaround.server');
  const walkaround=await publicWalkaroundReply([...shop.ctx.transcript,...conversational],ctx.facts,shop.vehicles,lookupOk,ctx.language??'en');
  if(walkaround!==null)return walkaround;
  if(selectedFacts)ctx.sheet=await vehicleIntel(selected);
  const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const acquisitionReply = await acquisitionTurn({kind:'vehicle',access:ctx.secret},conversational);
  if(acquisitionReply!==null)return acquisitionReply;
  const service=serviceDiscovery(lastUser);
  if(service)return service;
  const f = ctx.facts;
  signal.throwIfAborted();
  const visitReply = await visitTurn(ctx.secret, selected, conversational, f.price, shop.timezone);
  if (visitReply !== null) return visitReply;
  const pivot = colorPivotReply(shop.preferences?.hasColorAlternatives ?? false, false);
  if (pivot !== null) return pivot;
  const facts = { title: [f.title, f.trim].filter(Boolean).join(" "), dealer: ctx.dealer, available: f.available, price: f.price, msrp: f.msrp, mileage: f.mileage, condition: f.condition, exterior: f.color, interior: f.interior, vin: f.vin, stock: f.stock, specs: f.specs, options: f.options };
  const { generateResponse } = await import("@lovable.dev/ai-gateway");
  const r = await generateResponse({
    model: "openai/gpt-6-astra",
    reasoning: { effort: "low" },
    instructions: daveSalesPrompt(ctx.dealer, ctx.language ?? "auto") + " You write exactly what Dave says next out loud.",
    input: JSON.stringify({ ENTRY:'vehicle QR', VEHICLE: facts, INTEL: ctx.sheet, NEEDS: needsContext(needsFromMessages(conversational), shop.active ?? { title: facts.title, body: null }, shop.vehicles, lookupOk), SHOPPING:shop.vehicles, PREFERENCES:shop.preferences, STORE:(shop as {storeCounts?:unknown}).storeCounts, conversation: messages.slice(-16).map(m=>({...m,content:redactCreditScore(m.content)})) }),
  }, { signal, runId: correlation.runID, metadata: { live_session_id: correlation.sessionID ?? "", delegation_id: correlation.delegationID } });
  signal.throwIfAborted();
  const text = r.output.flatMap((i: any) => i.type === "message" ? i.content.flatMap((c: any) => c.type === "output_text" ? [c.text] : []) : []).join("");
  const lang = ctx.language ?? (/[¿¡ñ]|\b(hola|quiero|cuánto|precio|gracias|carro|millas)\b/i.test(lastUser) ? "es" : "en");
  return guardReply(text, { price: f.price, msrp: f.msrp, mileage: f.mileage }, lang);
}

function* commentaryChunks(content: string) {
  const encoder = new TextEncoder();
  let chunk = "";
  let bytes = 0;
  for (const [word] of content.matchAll(/\S+\s*|\s+/gu)) {
    // Chunks stay well inside the provider's per-append size limit.
    if (chunk && bytes + encoder.encode(word).length > 480) {
      yield chunk;
      chunk = "";
      bytes = 0;
    }
    for (const character of word) {
      const size = encoder.encode(character).length;
      if (bytes + size > 480) {
        yield chunk;
        chunk = "";
        bytes = 0;
      }
      chunk += character;
      bytes += size;
    }
  }
  if (chunk) yield chunk;
}

export function bindLiveConnection(
  browser: LiveSocket,
  configuration: LiveConfig,
  execution: LiveExecutionContext,
  connect: LiveConnector,
): void {
  const config = { ...configuration };
  const runID = crypto.randomUUID();
  const setupAbort = new AbortController();
  let gateway: LiveSocket | undefined;
  let sessionID: string | undefined;
  let chatSecret: string | undefined;
  let chatClient: ReturnType<typeof createClient<Database>> | undefined;
  let vehicle: { facts: VehicleFacts; dealer: string; language: PublicChatLanguage } | undefined;
  let vehicleSheet: VehicleIntel | null = null;
  // Public DealerIQ sales-card voice (corporate product talk, never a dealership car assistant).
  let sales: { token: string; visitorKey: string; card: { display_name: string; title: string | null }; language: "en" | "es"; vehicle: import("@/lib/sales/card").DemoVehicle | null; promo: string } | undefined;
  let accessTimer: ReturnType<typeof setInterval> | undefined;
  let starting = false;
  let closing = false;
  let finished = false;
  let revision = 0;
  let task: AbortController | undefined;
  const pendingDelegations: Array<{
    event: ProviderEvent;
    plan?: CurriculumResult;
  }> = [];
  let completedDelegation: (typeof pendingDelegations)[number] | undefined;
  const backendMessages: ModelMessage[] = [];
  let transcriptCursor = 0;
  let restartTimer: ReturnType<typeof setTimeout> | undefined;
  let startupTimer: ReturnType<typeof setTimeout> | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let finishDrain: (() => void) | undefined;
  let browserReady = false;
  let greetingRequested = false;
  let greetingCommand: { id: string; type: "instructions" | "commentary" } | undefined;
  let greetingTimer: ReturnType<typeof setTimeout> | undefined;
  const startTimer = setTimeout(() => {
    emit({ type: "app.error", error: { message: "Voice startup message timed out" } });
    stop();
  }, 5000);
  const transcripts: Transcript[] = [];
  const delegations = new Set<string>();

  function emit(event: object) {
    if (browser.readyState !== 1) return;
    try {
      browser.send(JSON.stringify(event));
    } catch {
      stop();
    }
  }

  function close(socket?: LiveSocket) {
    if (!socket || socket.readyState === 3) return;
    try {
      socket.close(1000, "Call ended");
    } catch {
      return;
    }
  }

  function clearGreeting() {
    clearTimeout(greetingTimer);
    greetingCommand = undefined;
  }

  function requestGreeting() {
    const content = (
      config.openingInstructions ??
      "Start the conversation now in your configured language and role. Give a brief greeting suited to this app's purpose, ask one relevant opening question, then listen."
    ).trim();
    if (!content || !browserReady || !sessionID || greetingRequested || closing) return;
    greetingRequested = true;
    if (new TextEncoder().encode(content).length > 480) {
      emit({ type: "app.greeting.error", error: { message: "The opening instructions are too long" } });
      return;
    }
    greetingCommand = { id: crypto.randomUUID(), type: "instructions" };
    greetingTimer = setTimeout(() => {
      clearGreeting();
      emit({ type: "app.greeting.error", error: { message: "The opening could not be confirmed" } });
    }, 10_000);
    gateway?.send(
      JSON.stringify({
        type: "session.instructions.append",
        event_id: greetingCommand.id,
        delegation_id: null,
        content,
      }),
    );
  }

  function discardPendingWork() {
    pendingDelegations.length = 0;
    completedDelegation = undefined;
    clearTimeout(restartTimer);
    task?.abort();
  }

  function finish() {
    if (finished) return;
    finished = closing = true;
    clearTimeout(startTimer);
    clearTimeout(startupTimer);
    clearInterval(accessTimer);
    clearTimeout(closeTimer);
    clearTimeout(restartTimer);
    clearGreeting();
    discardPendingWork();
    setupAbort.abort();
    close(gateway);
    close(browser);
    finishDrain?.();
  }

  function stop() {
    if (closing) return;
    closing = true;
    clearInterval(accessTimer);
    discardPendingWork();
    clearTimeout(startupTimer);
    clearTimeout(startTimer);
    clearGreeting();
    if (gateway?.readyState === 1) {
      execution.waitUntil(
        new Promise<void>((resolve) => {
          finishDrain = resolve;
        }),
      );
      closeTimer = setTimeout(finish, 15_000);
      try {
        gateway.send(JSON.stringify({ type: "session.close" }));
      } catch {
        finish();
      }
    } else {
      finish();
    }
  }

  function scheduleDelegation() {
    clearTimeout(restartTimer);
    if (closing || task || pendingDelegations.length === 0) return;
    restartTimer = setTimeout(() => void runDelegation(), 300);
  }

  function deliverResult(delegationID: string, answer: string, plan?: CurriculumResult) {
    emit({ type: "app.dave.answer", delegation_id: delegationID, text: answer });
    if (closing) return;
    if (gateway?.readyState !== 1) return stop();
    try {
      for (const content of commentaryChunks(sales ? answer : spokenMoney(answer, vehicle?.language ?? 'en'))) {
        gateway.send(
          JSON.stringify({
            type: "session.commentary.append",
            event_id: crypto.randomUUID(),
            delegation_id: delegationID,
            content,
          }),
        );
      }
      if (plan) emit({ type: "app.curriculum.result", delegation_id: delegationID, plan });
      completedDelegation = pendingDelegations.shift();
    } catch {
      stop();
    }
  }

  async function runDelegation() {
    const pending = pendingDelegations[0];
    const event = pending?.event;
    const id = event?.delegation?.id;
    if (!pending || !event || !id || closing || task) return;
    if (!transcripts.some(({ role, text }) => role === "user" && text.trim())) return;
    const controller = new AbortController();
    task = controller;
    let taskRevision = revision;
    try {
      if (sales) {
        const s = sales;
        const { cardChatTick, salesCardReply } = await import("@/lib/sales/card.server");
        if (!(await cardChatTick(s.token, s.visitorKey))) throw Object.assign(new Error(s.language === "es" ? `Demasiadas preguntas ahora. Llame o pida que ${s.card.display_name} le contacte.` : `Too many questions right now. Call or ask ${s.card.display_name} to contact you.`), { safe: true });
        const updates = transcripts.slice(transcriptCursor);
        backendMessages.push(...updates.map(({ role, text }) => ({ role, content: text })));
        transcriptCursor = transcripts.length;
        taskRevision = revision;
        const answer = await salesCardReply(s.card, s.language, backendMessages.slice(-24), s.vehicle, s.promo + " You are speaking out loud on a live call: plain spoken sentences, no lists, links or markdown; pronounce D.A.I.V.E. as Dave.", controller.signal);
        if (closing || controller.signal.aborted || taskRevision !== revision) return;
        deliverResult(id, answer.trim());
        return;
      }
      if (!vehicle || !chatClient || !chatSecret) throw new Error("Chat access not confirmed.");
      const answer = await answerQuestion(
        backendMessages,
        config,
        { runID, sessionID, delegationID: id },
        controller.signal,
        () => {
          const updates = transcripts.slice(transcriptCursor);
          backendMessages.push(...updates.map(({ role, text }) => ({ role, content: text })));
          transcriptCursor = transcripts.length;
          taskRevision = revision;
        },
        { ...vehicle, sheet: vehicleSheet, secret: chatSecret },
      );
      const lastUser = [...backendMessages].reverse().find((m) => m.role === "user")?.content.slice(0, 1000) || "(spoken question)";
      const logged = await chatClient.rpc("vehicle_chat_append", { _secret: chatSecret, _customer: redactCreditScore(lastUser), _dave: answer.slice(0, 3000) });
      if (logged.error) throw Object.assign(new Error(/limit/i.test(logged.error.message) ? "This chat reached its limit. Tap Talk to the team to leave your details." : "Chat expired. Please scan again."), { safe: true });
      if (closing || controller.signal.aborted) return;
      if (taskRevision !== revision) return;
      deliverResult(id, answer.trim());
    } catch (error) {
      if (closing || controller.signal.aborted) return;
      let message = error && typeof error === "object" && "safe" in error && error instanceof Error ? error.message : "Dave couldn't finish that answer. Start a new voice call to retry.";
      if (error && typeof error === "object" && "responseBody" in error && typeof error.responseBody === "string") {
        try {
          const body = JSON.parse(error.responseBody);
          const safe = body.message ?? body.error?.message;
          if (typeof safe === "string") message = safe.slice(0, 500);
        } catch { /* Keep the safe fallback. */ }
      }
      emit({ type: "app.error", error: { message } });
      stop();
    } finally {
      if (task === controller) task = undefined;
      scheduleDelegation();
    }
  }

  function queueDelegation(event: ProviderEvent) {
    pendingDelegations.push({ event });
    emit({ type: "app.delegation.pending", delegation_id: event.delegation?.id });
    scheduleDelegation();
  }

  function receiveGateway(data: unknown) {
    try {
      if (typeof data !== "string" || data.length > 1024 * 1024) throw new Error("Invalid voice event");
      const event: ProviderEvent = JSON.parse(data);
      if (browser.readyState === 1) browser.send(data);
      if (event.type === "session.closed") return finish();
      if (event.type === "gateway.session.closing" || event.type === "gateway.error" || event.type === "app.error") {
        return stop();
      }
      if (closing) return;
      if (event.type === "gateway.session.created") {
        sessionID = event.session?.id;
        clearTimeout(startupTimer);
        requestGreeting();
      }
      if (
        greetingCommand &&
        event.type === `session.${greetingCommand.type}.appended` &&
        event.client_event_id === greetingCommand.id
      ) {
        if (greetingCommand.type === "instructions") {
          greetingCommand = { id: crypto.randomUUID(), type: "commentary" };
          gateway?.send(
            JSON.stringify({
              type: "session.commentary.append",
              event_id: greetingCommand.id,
              delegation_id: null,
              content: "Begin the conversation now, following the instructions provided.",
            }),
          );
        } else {
          clearGreeting();
          emit({ type: "app.greeting.accepted" });
        }
      } else if (greetingCommand && event.type === "error" && event.error?.client_event_id === greetingCommand.id) {
        clearGreeting();
        emit({ type: "app.greeting.error", error: { message: event.error.message ?? "The opening was rejected" } });
      }
      if (event.type === "session.input_transcript.delta" || event.type === "session.output_transcript.delta") {
        const role = event.type === "session.input_transcript.delta" ? "user" : "assistant";
        if (!event.delta?.trim()) return;
        const listeningSound = role === "user" && Boolean(task) && isListeningSound(event.delta);
        transcripts.push({
          role,
          text: event.delta,
          start_ms: event.start_ms ?? 0,
          end_ms: event.end_ms ?? 0,
          listeningSound,
        });
        if (listeningSound) return;
        if (role === "user") {
          revision++;
          const offset = completedDelegation?.event.offset_ms;
          // Live has no transcript watermark; completed handoffs can receive late context.
          if (
            pendingDelegations.length === 0 &&
            completedDelegation &&
            typeof offset === "number" &&
            Number.isFinite(offset) &&
            offset >= 0 &&
            typeof event.start_ms === "number" &&
            Number.isFinite(event.start_ms) &&
            event.start_ms >= 0 &&
            event.start_ms <= offset
          ) {
            pendingDelegations.push(completedDelegation);
            completedDelegation = undefined;
          }
          if (pendingDelegations.length) {
            emit({ type: "app.delegation.pending", delegation_id: pendingDelegations[0]?.event.delegation?.id });
          }
        }
        scheduleDelegation();
      } else if (event.type === "session.delegation.created") {
        const id = event.delegation?.id;
        if (id && event.delegation?.target === "client" && !delegations.has(id)) {
          delegations.add(id);
          queueDelegation(event);
        }
      }
    } catch {
      emit({ type: "app.error", error: { message: "Invalid voice event or lost connection" } });
      stop();
    }
  }

  async function startSession(sdp: string, accessToken: string, requestedLanguage: unknown) {
    // Public voice remains closed until account-bound credentials and periodic revalidation exist.
    (await import('@/lib/consumer/qr-entry')).requireQrVerifiedContract();
    if (closing || browser.readyState !== 1) return;
    clearTimeout(startTimer);
    startupTimer = setTimeout(() => {
      emit({ type: "app.error", error: { message: "Voice startup timed out" } });
      stop();
    }, 40_000);
    if (!CUSTOMER_QR_SUBMISSION_ENABLED) throw new Error("Customer chat is not enabled.");
    if (!config.authURL || !config.authKey) throw new Error("Voice is not configured.");
    const key = config.authKey;
    const sb = createClient<Database>(config.authURL, key, { auth: { storage: undefined, persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(input, { ...init, headers: h }); } } });
    const g = await sb.rpc("vehicle_chat_get", { _secret: accessToken });
    if (g.error || !g.data) throw new Error("Chat expired. Please scan the QR code again.");
    const chat = g.data as unknown as { token: string; dealer: string; title: string; turns: number; language?: string; transcript:{role:string;body:string}[] };
    const language = liveChatLanguage(requestedLanguage, chat.language);
    if (chat.turns >= 30) throw new Error("This chat reached its limit. Tap Talk to the team to leave your details.");
    const budget = await sb.rpc("vehicle_chat_voice_use", { _secret: accessToken, _kind: "live" });
    if (budget.error || budget.data !== true) throw new Error("This chat reached its voice call limit. Use text chat or tap Talk to the team.");
    await admitPublicAi({kind:'vehicle',access:accessToken},'live').catch(()=>{throw new Error("Voice is busy right now. Use text chat or tap Talk to the team.");});
    const active=selectedVehicleToken(chat.transcript,chat.token);
    await shoppingInventory({kind:'vehicle',access:accessToken},emptyShoppingFilters,active);
    const facts = await qrVehicleFacts(active);
    if (!facts || !facts.available) throw new Error("This vehicle is no longer available.");
    chatClient = sb; chatSecret = accessToken; vehicle = { facts, dealer: chat.dealer, language };
    const { exactVehicleTitle } = await import('@/lib/consumer/qr-welcome');
    config.openingInstructions = liveOpeningInstruction(chat.dealer, language, { vehicle: exactVehicleTitle(facts) });
    vehicleSheet = await vehicleIntel(active);
    backendMessages.push(...chat.transcript.map(m=>({role:m.role==='customer'?'user' as const:'assistant' as const,content:m.body})));
    // Hard cap on paid call length.
    accessTimer = setInterval(() => { emit({ type: "app.error", error: { message: "Voice calls are limited to 10 minutes. Start a new call to continue." } }); stop(); }, 10 * 60_000);
    if (closing || setupAbort.signal.aborted) return;
    await openGateway(sdp, daveInstructions(vehicle.facts, vehicle.dealer, [vehicle.facts.title, vehicle.facts.trim].filter(Boolean).join(" "), vehicle.language));
  }

  async function openGateway(sdp: string, instructions: string) {
    const accepted = await connect(
      new URL(`${gatewayAPIBase(config.baseURL)}/live/sessions`).href,
      {
        "Lovable-API-Key": config.key,
        "X-Lovable-AIG-SDK": "fetch",
        "X-Lovable-AIG-Run-ID": runID,
      },
      setupAbort.signal,
    );
    if (closing || browser.readyState !== 1) {
      close(accepted);
      return;
    }
    gateway = accepted;
    gateway.onMessage(receiveGateway);
    gateway.onClose(finish);
    gateway.onError(() => {
      emit({ type: "app.error", error: { message: "Voice gateway connection failed" } });
      stop();
    });
    gateway.send(
      JSON.stringify({
        type: "session.start",
        session: {
          model: config.liveModel,
          instructions,
          audio: { output: { voice: "meridian" } },
          delegation: { type: "client" },
        },
        transport: { type: "webrtc", sdp },
      }),
    );
  }


  async function startSalesSession(sdp: string, token: string, visitor: string, requestedLanguage: unknown, vin: unknown, campaign: unknown) {
    if (closing || browser.readyState !== 1) return;
    clearTimeout(startTimer);
    startupTimer = setTimeout(() => { emit({ type: "app.error", error: { message: "Voice startup timed out" } }); stop(); }, 40_000);
    const language = requestedLanguage === "es" ? "es" : "en";
    const cs = await import("@/lib/sales/card.server");
    const { publicSalesPrompt, demoVehicleContext, salesLiveOpening, campaignContext } = await import("@/lib/sales/card");
    const promo = campaignContext(campaign === "black-friday" ? "black-friday" : null);
    const card = await cs.readPublicCard(token);
    if (!card) throw new Error(language === "es" ? "Esta tarjeta no está disponible." : "This card isn't available.");
    const visitorKey = await cs.cardVisitorKey(config.clientIp ?? "unknown", visitor);
    if (!(await cs.cardChatTick(token, visitorKey))) throw new Error(language === "es" ? "Demasiadas llamadas ahora. Use el chat de texto o llame." : "Too many calls right now. Use text chat or call.");
    const vehicle = typeof vin === "string" && /^[A-HJ-NPR-Z0-9]{17}$/i.test(vin) ? await cs.demoVehicleFor(vin) : null;
    sales = { token, visitorKey, card: { display_name: card.display_name, title: card.title }, language, vehicle, promo };
    config.openingInstructions = salesLiveOpening(language);
    accessTimer = setInterval(() => { emit({ type: "app.error", error: { message: "Voice calls are limited to 10 minutes. Start a new call to continue." } }); stop(); }, 10 * 60_000);
    if (closing || setupAbort.signal.aborted) return;
    await openGateway(sdp, `${publicSalesPrompt(sales.card, language)}${demoVehicleContext(vehicle)}${promo}
You are on a live voice call. Pronounce D.A.I.V.E. as the name Dave. For every answer about DealerIQ, the demo car or pricing, delegate to the client backend and speak its answer naturally; keep small talk very short.`);
  }

  browser.onMessage((data) => {
    try {
      if (typeof data !== "string" || data.length > 64 * 1024) throw new Error("Invalid client message");
      const event = JSON.parse(data);
      if (event.type === "session.close") return stop();
      if (closing) return;
      if (!gateway) {
        if (starting || event.type !== "app.start" || typeof event.sdp !== "string" || !event.sdp.trim()) {
          throw new Error("Voice startup message required");
        }
        const sc = event.salesCard;
        if (sc && typeof sc === "object") {
          // Public (signed-out) card visitors cannot open paid live voice sessions; text chat stays available.
          throw new Error("Voice isn't available on public cards. Please use text chat.");
          if (typeof sc.token !== "string" || !/^[a-z0-9]{8,32}$/.test(sc.token) || typeof sc.visitor !== "string" || !/^[a-z0-9-]{8,64}$/.test(sc.visitor)) throw new Error("Invalid card");
          starting = true;
          execution.waitUntil(startSalesSession(event.sdp, sc.token, sc.visitor, event.language, sc.vin, sc.campaign).catch((error) => {
            if (!closing) emit({ type: "app.error", error: { message: error instanceof Error ? error.message : "Voice startup failed" } });
            stop();
          }));
          return;
        }
        if (typeof event.accessToken !== "string" || !/^[a-f0-9]{64}$/.test(event.accessToken)) throw new Error("Start a Dave chat first.");
        starting = true;
        execution.waitUntil(
          startSession(event.sdp, event.accessToken, event.language).catch((error) => {
            if (!closing)
              emit({
                type: "app.error",
                error: { message: error instanceof Error ? error.message : "Voice startup failed" },
              });
            stop();
          }),
        );
        return;
      }
      if (event.type === "app.ready") {
        browserReady = true;
        requestGreeting();
        return;
      }
      if (event.type !== "gateway.heartbeat") {
        throw new Error("Unsupported client event");
      }
      if (gateway.readyState !== 1) return stop();
      gateway.send(data);
    } catch {
      emit({ type: "app.error", error: { message: "Voice connection could not be started or continued" } });
      stop();
    }
  });
  browser.onClose(stop);
  browser.onError(stop);
}
