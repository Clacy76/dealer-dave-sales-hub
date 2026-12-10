import { z } from "zod";
import { NON_OWNER_LEVEL_ROLES } from "./roles";

export const DIRECT_ONBOARDING_ROLES = NON_OWNER_LEVEL_ROLES;

export const directOnboardingSchema = z.object({
  dealershipId: z.string().uuid(),
  fullName: z.string().trim().min(1, "Full name is required").max(120),
  email: z.string().trim().email("Enter a valid work email").max(254).transform(email => email.toLowerCase()),
  role: z.enum(DIRECT_ONBOARDING_ROLES),
  identityVerified: z.boolean().refine(value => value, "Verify the person and their work email first"),
});

export type DirectOnboardingInput = z.infer<typeof directOnboardingSchema>;
