import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS, type DealershipRole } from "@/lib/modules";

export function TeamRoleEditor({
  email,
  currentRole,
  options,
  busy,
  onSave,
}: {
  email: string;
  currentRole: DealershipRole;
  options: DealershipRole[];
  busy: boolean;
  onSave: (role: DealershipRole) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<DealershipRole>(currentRole);
  useEffect(() => setDraft(currentRole), [currentRole]);

  async function save() {
    if (draft === currentRole) return;
    if (!await onSave(draft)) setDraft(currentRole);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={`Role for ${email}`}
        value={draft}
        disabled={busy}
        onChange={event => setDraft(event.target.value as DealershipRole)}
        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
      >
        {options.map(role => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
      </select>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={`Save role for ${email}`}
        disabled={busy || draft === currentRole}
        onClick={() => void save()}
      >
        {busy ? "Saving…" : "Save role"}
      </Button>
    </div>
  );
}
