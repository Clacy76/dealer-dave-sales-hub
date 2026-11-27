import {createFileRoute} from '@tanstack/react-router';
import {RequireTwoStep} from '@/components/security/RequireTwoStep';
import {WorkspaceShell,PageHeader} from '@/components/WorkspaceShell';
import {ADMIN_NAV} from '@/lib/admin/admin-access';
import {BASE_PREVIEW_NAV,INDEPENDENT_BASE_BRAND,BASE_ASSIGNMENT_ENABLED} from '@/lib/packages/packages';
export const Route=createFileRoute('/_authenticated/super-admin_/independent-base')({head:()=>({meta:[{title:'Independent Base preview — Corporate'},{name:'robots',content:'noindex'}]}),component:Page});
function Page(){
  const b=INDEPENDENT_BASE_BRAND;
  return <RequireTwoStep><WorkspaceShell title="DealerIQ Corporate" subtitle="Super administrator" nav={ADMIN_NAV}>
    <PageHeader title="Independent Base — package preview" description="Not production. Internal working label only; final brand, logo and price not chosen."/>
    <div className="space-y-6">
      <div role="status" className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 text-sm">PREVIEW ONLY — no dealership is on this package. Assigning it is locked {BASE_ASSIGNMENT_ENABLED?'':'until premium features are blocked on the server'}. Every current dealership keeps full premium behavior.</div>
      <section className="rounded-xl border bg-card p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Brand template</h2>
        <div className="mt-3 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-lg bg-muted text-lg font-bold" aria-label="Logo placeholder">{b.logoUrl?<img src={b.logoUrl} alt="" className="h-12 w-12 rounded-lg object-contain"/>:'IB'}</div>
          <div><div className="font-semibold">{b.name}</div><div className="text-xs text-muted-foreground">Working label · Modern look only · no theme switcher</div></div>
        </div>
      </section>
      <section className="rounded-xl border bg-card p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Navigation in this package</h2>
        <nav aria-label="Independent Base navigation" className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {BASE_PREVIEW_NAV.map(n=><div key={n.feature} className="rounded-lg border bg-background px-4 py-3 text-sm font-medium">{n.label}</div>)}
        </nav>
      </section>
      <section className="rounded-xl border bg-card p-5 text-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Not included</h2>
        <p className="mt-2 text-muted-foreground">Sales Desk / whiteboard / workbench themes, theme switcher, D.A.I.V.E. vehicle QR chat, virtual walkarounds, Take Dave With You, voice AI, website AI, autonomous follow-up, AI deal penciling/contracting, service AI, auction AI and advanced premium modules.</p>
      </section>
    </div>
  </WorkspaceShell></RequireTwoStep>;
}
