import { createFileRoute } from "@tanstack/react-router";
import { handleGarageExchange } from "@/lib/garage/export.server";

/** HarborShield 360's server exchanges a shopper-approved one-time code and its PKCE verifier for the chosen vehicles. No session is read. */
export const Route = createFileRoute("/api/garage/exchange")({ server: { handlers: { POST: ({ request }) => handleGarageExchange(request), GET: ({ request }) => handleGarageExchange(request) } } });
