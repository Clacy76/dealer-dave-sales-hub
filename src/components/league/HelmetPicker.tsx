import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { useSaveHelmet } from "@/lib/league/locker";
import { GRILLS, LOGO_MAX_PX, SHELLS, jerseys, logoProblem, type HelmetPicks, type Sport } from "@/lib/league/rules";
import { Helmet } from "./Football";
import { CollapsibleSection } from "./CollapsibleSection";

/**
 * Redraws the chosen picture as a small PNG with any empty see-through border cut off, so the logo itself — not
 * blank space around it — is what gets centred on the helmet. Redrawing also drops anything hidden in the file.
 */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const full = document.createElement("canvas");
  const fit = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  full.width = Math.max(1, Math.round(bitmap.width * fit)); full.height = Math.max(1, Math.round(bitmap.height * fit));
  const fctx = full.getContext("2d", { willReadFrequently: true });
  if (!fctx) throw new Error("Could not read that picture");
  fctx.drawImage(bitmap, 0, 0, full.width, full.height);
  let box = { x: 0, y: 0, w: full.width, h: full.height };
  try {
    const px = fctx.getImageData(0, 0, full.width, full.height).data;
    let x0 = full.width, y0 = full.height, x1 = -1, y1 = -1;
    for (let y = 0; y < full.height; y++) for (let x = 0; x < full.width; x++) if ((px[(y * full.width + x) * 4 + 3] ?? 0) > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 >= x0 && y1 >= y0) box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  } catch { /* keep the whole picture */ }
  const scale = Math.min(1, LOGO_MAX_PX / Math.max(box.w, box.h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(box.w * scale)); canvas.height = Math.max(1, Math.round(box.h * scale));
  canvas.getContext("2d")?.drawImage(full, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("Could not read that picture"))), "image/png"));
}

/**
 * The signed-in person's own helmet: color, face-mask (grill) color and an optional logo. Choices are a draft
 * until Save is pressed; only then does the helmet in the game change. Looks only; it never touches a score.
 */
export function HelmetPicker({ dealershipId, userId, picks, sport = "football" }: { dealershipId: string; userId: string; picks: HelmetPicks; sport?: Sport }) {
  const save = useSaveHelmet(dealershipId);
  const [saved] = jerseys(userId, null, picks);
  const [draft, setDraft] = useState<{ shell: string; grill: string } | null>(null);
  const [logo, setLogo] = useState<{ file: Blob; url: string } | "remove" | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (logo && logo !== "remove") URL.revokeObjectURL(logo.url); }, [logo]);

  const shell = draft?.shell ?? saved.shell.key, grill = draft?.grill ?? saved.grill.key;
  const shownLogo = logo === "remove" ? undefined : logo ? logo.url : saved.logo;
  const [base] = jerseys(userId, null, { [userId]: { shell, grill } });
  const { logo: _dropped, ...plain } = base;
  const team = shownLogo ? { ...plain, logo: shownLogo } : plain;
  const changed = !saved.picked || shell !== saved.shell.key || grill !== saved.grill.key || logo !== null;
  const pick = (next: { shell: string; grill: string }) => { setDraft(next); setState("idle"); };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    const problem = logoProblem(file);
    if (problem) { toast.error(problem); return; }
    try { const small = await shrink(file); setLogo({ file: small, url: URL.createObjectURL(small) }); setState("idle"); }
    catch { toast.error("That picture couldn't be read. Try a PNG or JPG."); }
  };
  const onSave = async () => {
    setState("saving");
    try {
      await save(userId, { shell, grill }, logo === null ? undefined : logo === "remove" ? "remove" : { file: logo.file });
      setDraft(null); setLogo(null); setState("saved");
    } catch { setState("idle"); toast.error("Couldn't save your helmet. Try again."); }
  };

  return (
    <CollapsibleSection id="my-helmet-panel" title="My Helmet" label="My helmet" className="league-helmet" bodyClassName="league-helmet-body">
      <div className="league-helmet-art"><Helmet team={team} sport={sport} /></div>
      <div className="league-helmet-pick">
        <p>{saved.picked ? "Pick your colors and logo, then press Save. Your helmet shows on your game for you, your opponent and your managers." : "This color was assigned automatically. Pick your own, then press Save."}</p>
        <fieldset>
          <legend>Helmet color</legend>
          <div className="league-swatches">{SHELLS.map((c) => (
            <label key={c.key} title={c.name}><input type="radio" name="league-shell" checked={shell === c.key} onChange={() => pick({ shell: c.key, grill })} />
              <span style={{ backgroundColor: c.key === "white" ? "#f3f4f6" : c.color }} aria-hidden /><b>{c.name}</b></label>))}</div>
        </fieldset>
        <fieldset>
          <legend>Grill color{sport === "baseball" ? " (Football helmet)" : ""}</legend>
          <div className="league-swatches">{GRILLS.map((c) => (
            <label key={c.key} title={c.name}><input type="radio" name="league-grill" checked={grill === c.key} onChange={() => pick({ shell, grill: c.key })} />
              <span style={{ backgroundColor: c.color }} aria-hidden /><b>{c.name}</b></label>))}</div>
        </fieldset>
        <fieldset>
          <legend>Logo</legend>
          <div className="league-logo-row">
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Logo picture" className="sr-only" onChange={onFile} />
            <button type="button" className="league-btn ghost" onClick={() => input.current?.click()}>{shownLogo ? "Change logo" : "Add a logo"}</button>
            {shownLogo && <button type="button" className="league-btn ghost" onClick={() => { setLogo(saved.logo ? "remove" : null); setState("idle"); }}>Remove logo</button>}
            <small>PNG, JPG or WebP. A picture with a clear background looks best. Only use a logo you have the right to use.</small>
          </div>
        </fieldset>
        <div className="league-helmet-save">
          <button type="button" className="league-btn" onClick={onSave} disabled={!changed || state === "saving"}>{state === "saving" ? "Saving…" : "Save helmet"}</button>
          <span role="status">{state === "saved" ? "Saved. Your helmet is on your game." : changed ? "Not saved yet." : ""}</span>
        </div>
      </div>
    </CollapsibleSection>
  );
}
