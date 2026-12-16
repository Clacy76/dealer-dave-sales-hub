import { createFileRoute } from "@tanstack/react-router";
import { handleGarageExchange } from "@/lib/garage/export.server";

/** Same exchange as /api/garage/exchange, at the address that stays reachable if the published site is ever placed behind sign-in. */
export const Route = createFileRoute("/api/public/garage/exchange")({ server: { handlers: { POST: ({ request }) => handleGarageExchange(request), GET: ({ request }) => handleGarageExchange(request) } } });
