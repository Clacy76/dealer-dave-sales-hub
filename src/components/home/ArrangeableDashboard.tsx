import { Fragment, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowLeftRight, GripVertical, LayoutDashboard, Rows3, Columns3, RotateCcw, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { groupRuns, moveBlock, nudge, switchColumn, type BlockId, type ColumnId } from "@/lib/dashboard-layout";
import { useDashLayout } from "./useDashLayout";

const LABELS: Record<BlockId, string> = {
  assistant: "Assistant", "kpi-messages": "Messages", "kpi-followups": "Follow-ups", "kpi-appts": "Appointments",
  next: "Next action", spotlight: "Vehicle", activity: "Customer activity", quick: "Quick actions",
};

export function ArrangeableDashboard({ userId, blocks, scope = "c", labels = {} }: { userId: string; blocks: Partial<Record<BlockId, ReactNode>>; scope?: string; labels?: Partial<Record<BlockId, string>> }) {
  const { layout: full, update, reset, status } = useDashLayout(userId, scope);
  const layout = { ...full, side: full.side.filter((b) => blocks[b] != null), main: full.main.filter((b) => blocks[b] != null) };
  const label = (id: BlockId) => labels[id] ?? LABELS[id];
  const [editing, setEditing] = useState(false);
  const [dragging, setDragging] = useState<BlockId | null>(null);

  const drop = (col: ColumnId, index: number) => { if (dragging) update(moveBlock(layout, dragging, col, index)); setDragging(null); };

  const Controls = ({ id }: { id: BlockId }) => (
    <div className="mb-1 flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs font-semibold">
      <GripVertical className="size-4 text-muted-foreground" aria-hidden />
      <span className="flex-1">{label(id)}</span>
      <Button size="icon" variant="ghost" className="size-8" aria-label={`Move ${label(id)} up`} onClick={() => update(nudge(layout, id, -1))}><ArrowUp className="size-4" /></Button>
      <Button size="icon" variant="ghost" className="size-8" aria-label={`Move ${label(id)} down`} onClick={() => update(nudge(layout, id, 1))}><ArrowDown className="size-4" /></Button>
      <Button size="icon" variant="ghost" className="size-8" aria-label={`Move ${label(id)} to other column`} onClick={() => update(switchColumn(layout, id))}><ArrowLeftRight className="size-4" /></Button>
    </div>
  );

  const wrap = (id: BlockId, index: number, col: ColumnId, node: ReactNode) => !editing ? <div key={id}>{node}</div> : (
    <div key={id} draggable onDragStart={() => setDragging(id)} onDragEnd={() => setDragging(null)}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(col, index); }}
      className={cn("dash-block-editing p-1", dragging === id && "opacity-50")}>
      <Controls id={id} />
      <div className="pointer-events-none select-none">{node}</div>
    </div>
  );

  const renderCol = (col: ColumnId) => {
    let index = 0;
    return groupRuns(layout[col]).map((g) => {
      if (!Array.isArray(g)) return wrap(g, index++, col, blocks[g]);
      const start = index; index += g.length;
      if (editing) return <div key={g.join()} className="space-y-2">{g.map((k, i) => wrap(k, start + i, col, <div className="editorial-kpis kpis-stacked">{blocks[k]}</div>))}</div>;
      return <section key={g.join()} className={cn("editorial-kpis", (layout.stackKpis || col === "side") && "kpis-stacked")}>{g.map((k) => <Fragment key={k}>{blocks[k]}</Fragment>)}</section>;
    });
  };

  const column = (col: ColumnId) => (
    <div className="min-w-0 space-y-4" onDragOver={(e) => editing && e.preventDefault()} onDrop={(e) => { if (editing) { e.preventDefault(); drop(col, layout[col].length); } }}>
      {renderCol(col)}
      {editing && <div className="dash-drop-target grid place-items-center text-xs text-muted-foreground">Drop here</div>}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span role={status === "error" ? "alert" : "status"} className={cn("text-xs", status === "error" ? "text-destructive" : "text-muted-foreground")}>
          {status === "loading" ? "Loading saved layout…" : status === "saving" ? "Saving layout…" : status === "error" ? "Couldn't sync your layout. Try saving again." : "Layout saved to your account"}
        </span>
        {status === "error" && <Button size="sm" variant="outline" onClick={() => update(full)}>Retry save</Button>}
        {editing && <>
          <Button size="sm" variant="outline" onClick={() => update({ ...layout, stackKpis: !layout.stackKpis })}>
            {layout.stackKpis ? <Columns3 className="size-4" /> : <Rows3 className="size-4" />}{layout.stackKpis ? "Scoreboard in a row" : "Stack scoreboard"}
          </Button>
          <Button size="sm" variant="outline" onClick={reset}><RotateCcw className="size-4" />Reset</Button>
        </>}
        <Button size="sm" variant={editing ? "default" : "outline"} onClick={() => setEditing((e) => !e)}>
          {editing ? <Check className="size-4" /> : <LayoutDashboard className="size-4" />}{editing ? "Done" : "Arrange dashboard"}
        </Button>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        {column("side")}
        {column("main")}
      </div>
    </div>
  );
}
