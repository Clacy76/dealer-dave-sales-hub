import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DIRECTORY_PROVIDER, DirectorySearchSchema, safeBusinessWebsite } from "./directory";
import { salesRole, searchDirectory } from "./directory.server";

const OpenInput = z.object({
  placeId: z.string().trim().min(1).max(300),
  name: z.string().trim().min(1).max(200),
  address: z.string().trim().min(1).max(500),
  city: z.string().trim().max(120).nullable(),
  state: z.string().trim().max(80).nullable(),
  phone: z.string().trim().max(80).nullable(),
  website: z.string().trim().max(1000).nullable(),
  companyType: DirectorySearchSchema.shape.companyType,
});

/** One authenticated, explicit, bounded Places search; no polling, autocomplete or per-result detail calls. */
export const searchSalesDealerships = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => DirectorySearchSchema.parse(input))
  .handler(async ({ data, context }) => searchDirectory(data, context, {
    lovable: process.env["LOVABLE_API_KEY"],
    maps: process.env["GOOGLE_MAPS_API_KEY"],
  }));

/** The database atomically reopens an authorized match or creates a caller-owned lead. */
export const openSalesDirectoryLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => OpenInput.parse(input))
  .handler(async ({ data, context }) => {
    if (!await salesRole(context)) return { ok: false as const, error: "DealerIQ Sales access is required." };
    const website = data.website ? safeBusinessWebsite(data.website) : null;
    if (data.website && !website) return { ok: false as const, error: "The business website must use HTTP or HTTPS." };
    const { data: rows, error } = await context.supabase.rpc("diq_sales_open_directory_lead", {
      _store_name: data.name,
      _address_line: data.address,
      _city: data.city ?? "",
      _state: data.state ?? "",
      _phone: data.phone ?? "",
      _website: website ?? "",
      _source_provider: DIRECTORY_PROVIDER,
      _source_reference: data.placeId,
      _company_type: data.companyType,
    });
    if (error) return { ok: false as const, error: error.message };
    const row = rows?.[0];
    if (!row) return { ok: false as const, error: "The lead could not be opened. Refresh and try again." };
    return { ok: true as const, prospectId: row.prospect_id, alreadyExists: row.already_exists };
  });
