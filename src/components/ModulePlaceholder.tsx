import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/WorkspaceShell";
import type { ModuleInfo } from "@/lib/modules";

/** Honest placeholder for modules that are not built yet. Never implies the feature works. */
export function ModulePlaceholder({ module }: { module: ModuleInfo }) {
  return (
    <>
      <PageHeader title={module.label} description={module.summary} />
      <div className="rounded-lg border border-dashed bg-card p-10 text-center">
        <Badge variant="secondary">{module.status}</Badge>
        <p className="mt-3 font-semibold">Scheduled for Phase {module.phase}</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          This area isn't operational yet. It will be enabled once its workflow is built and demonstrated.
        </p>
      </div>
    </>
  );
}
