import { useEffect, useRef, useState } from "react";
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
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(currentRole), [currentRole]);

  async function save() {
    if (draft === currentRole || busy || pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      if (!await onSave(draft)) setDraft(currentRole);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={`Role for ${email}`}
        value={draft}
        disabled={busy || saving}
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
        disabled={busy || saving || draft === currentRole}
        onClick={() => void save()}
      >
        {busy || saving ? "Saving…" : "Save role"}
      </Button>
    </div>
  );
}
