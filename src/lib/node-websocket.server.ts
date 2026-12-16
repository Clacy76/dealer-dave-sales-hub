// Supabase realtime expects global WebSocket. Node 20 does not provide one; Node 22+ does.
// Load this only from server entry / server modules — never from client bundles.
import WS from "ws";

if (typeof globalThis.WebSocket === "undefined") {
  (globalThis as typeof globalThis & { WebSocket: typeof WebSocket }).WebSocket =
    WS as unknown as typeof WebSocket;
}
