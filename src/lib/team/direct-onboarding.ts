import { z } from "zod";

export const DIRECT_ONBOARDING_ROLES = ["consultant", "inventory_staff", "sales_manager"] as const;

export const directOnboardingSchema = z.object({
  dealershipId: z.string().uuid(),
  fullName: z.string().trim().min(1, "Full name is required").max(120),
  email: z.string().trim().email("Enter a valid work email").max(254).transform(email => email.toLowerCase()),
  role: z.enum(DIRECT_ONBOARDING_ROLES),
  temporaryPassword: z.string().min(12, "Use at least 12 characters for the one-time password").max(72),
  identityVerified: z.boolean().refine(value => value, "Verify the person and their work email first"),
});

export type DirectOnboardingInput = z.infer<typeof directOnboardingSchema>;
