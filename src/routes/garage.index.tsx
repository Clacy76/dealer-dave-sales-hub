import { createFileRoute, redirect } from "@tanstack/react-router";

/** /garage is the short address partners link to; the customer garage itself lives at /my-garage with its usual sign-in. */
export const Route = createFileRoute("/garage/")({ beforeLoad: () => { throw redirect({ to: "/my-garage", replace: true }); } });
