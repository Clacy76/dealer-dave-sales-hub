// Browser-only Google map with app-owned HTML area bubbles. Imported lazily; never runs during SSR.
import { useEffect, useRef, useState } from "react";

export type Bubble = { key: string; lat: number; lng: number; label: string; count: number; tone: "overdue" | "appt" | "sold" | "lead"; pulse: boolean };

declare global { interface Window { google?: any; __diqMapsReady?: () => void; gm_authFailure?: () => void } } // eslint-disable-line @typescript-eslint/no-explicit-any
let loader: Promise<void> | null = null;
function loadMaps(): Promise<void> {
  if (window.google?.maps?.Map) return Promise.resolve();
  if (loader) return loader;
  const key = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] as string | undefined;
  const channel = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID"] as string | undefined;
  if (!key) return Promise.reject(new Error("Map key is not configured"));
  loader = new Promise<void>((resolve, reject) => {
    window.__diqMapsReady = () => resolve();
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${key}&loading=async&callback=__diqMapsReady&channel=${channel ?? ""}&language=${document.documentElement.lang || "en"}`;
    s.async = true; s.onerror = () => { loader = null; reject(new Error("Map failed to load")); };
    document.head.appendChild(s);
  });
  return loader;
}

const DARK = [
  { elementType: "geometry", stylers: [{ color: "#1d2330" }] }, { elementType: "labels.text.fill", stylers: [{ color: "#9aa6b8" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1d2330" }] }, { featureType: "road", elementType: "geometry", stylers: [{ color: "#2b3445" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#111827" }] }, { featureType: "poi", stylers: [{ visibility: "off" }] },
];
const LIGHT = [{ featureType: "poi", stylers: [{ visibility: "off" }] }, { featureType: "transit", stylers: [{ visibility: "off" }] }];

export default function GoogleAreaMap({ bubbles, onSelect, onZoom, selected, className }: { bubbles: Bubble[]; onSelect: (key: string) => void; onZoom: (z: number) => void; selected: string | null; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const overlays = useRef<any[]>([]); // eslint-disable-line @typescript-eslint/no-explicit-any
  const fitted = useRef(false);
  const cb = useRef({ onSelect, onZoom }); cb.current = { onSelect, onZoom };
  const [err, setErr] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    // Google calls this when the key is not allowed on this web address (e.g. local previews).
    window.gm_authFailure = () => { if (alive) setErr("this web address isn't authorized for the map key"); };
    loadMaps().then(() => {
      if (!alive || !el.current) return;
      const g = window.google.maps;
      const dark = document.documentElement.dataset["theme"] === "dark";
      map.current = new g.Map(el.current, { center: { lat: 39.5, lng: -98.35 }, zoom: 4, clickableIcons: false, disableDefaultUI: true, zoomControl: true, gestureHandling: "cooperative", styles: dark ? DARK : LIGHT, maxZoom: 13 });
      map.current.addListener("zoom_changed", () => cb.current.onZoom(map.current.getZoom()));
      const obs = new MutationObserver(() => map.current?.setOptions({ styles: document.documentElement.dataset["theme"] === "dark" ? DARK : LIGHT }));
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      setReady(true);
      return () => obs.disconnect();
    }).catch((e: Error) => setErr(e.message));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const g = window.google.maps;
    overlays.current.forEach((o) => o.setMap(null)); overlays.current = [];
    class AreaBubble extends g.OverlayView {
      div: HTMLButtonElement | null = null;
      b: Bubble;
      constructor(b: Bubble) { super(); this.b = b; }
      onAdd() {
        const d = document.createElement("button");
        d.type = "button"; d.className = `diq-bubble diq-${this.b.tone}${this.b.key === selected ? " diq-selected" : ""}`;
        d.setAttribute("aria-label", `${this.b.label}: ${this.b.count} lead${this.b.count === 1 ? "" : "s"}`);
        const size = Math.min(56, 26 + Math.sqrt(this.b.count) * 6);
        d.style.width = d.style.height = `${size}px`;
        d.innerHTML = `${this.b.pulse ? '<span class="diq-ring" aria-hidden="true"></span>' : ""}<span>${this.b.count}</span>`;
        d.addEventListener("click", (e) => { e.stopPropagation(); cb.current.onSelect(this.b.key); });
        this.div = d; (this as any).getPanes().overlayMouseTarget.appendChild(d);
      }
      draw() { const p = (this as any).getProjection().fromLatLngToDivPixel(new g.LatLng(this.b.lat, this.b.lng)); if (p && this.div) { this.div.style.left = `${p.x}px`; this.div.style.top = `${p.y}px`; } }
      onRemove() { this.div?.remove(); this.div = null; }
    }
    for (const b of bubbles) { const o = new AreaBubble(b); (o as any).setMap(map.current); overlays.current.push(o); }
    if (!fitted.current && bubbles.length) {
      const bounds = new g.LatLngBounds(); bubbles.forEach((b) => bounds.extend({ lat: b.lat, lng: b.lng }));
      map.current.fitBounds(bounds, 48); if (bubbles.length === 1) map.current.setZoom(10); fitted.current = true;
    }
  }, [ready, bubbles, selected]);

  if (err) return <div className={`grid place-items-center rounded-xl border border-dashed bg-muted/40 p-6 text-center text-sm text-muted-foreground ${className ?? ""}`}>Map unavailable: {err}. The area list below still works.</div>;
  return <div ref={el} role="application" aria-label="Customer opportunity map by area" className={`rounded-xl bg-muted ${className ?? ""}`} />;
}
