/** Verified alias redirects to the existing Academy. Never carries CRM tokens or claims SSO. */
export const ACADEMY_LAUNCH_URL = "https://academy.dealeriq.co";
export function academyLaunch() {
  return {
    type: "open_academy" as const,
    label: "Open DealerIQ Academy",
    url: ACADEMY_LAUNCH_URL,
    progress: null,
    connected: false,
    message: "Sign in to DealerIQ Academy. Progress unavailable until connected; current enrollment, lesson, last completed lesson and certifications are not available in CRM.",
  };
}