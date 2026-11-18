import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import {HILINE_WEBSITE_ORIGIN} from "./lib/dave/website-embed";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

const websiteEmbedHeaders = createMiddleware().server(async ({ next, request }) => {
  const result = await next();
  if (new URL(request.url).pathname === '/embed/hiline') {
    result.response.headers.set('Content-Security-Policy', `frame-ancestors ${HILINE_WEBSITE_ORIGIN}`);
    result.response.headers.set('Referrer-Policy', 'no-referrer');
    result.response.headers.set('Cache-Control', 'no-store');
    result.response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return result;
});

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware, csrfMiddleware, websiteEmbedHeaders],
}));
