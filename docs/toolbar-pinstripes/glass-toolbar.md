# Matching translucent toolbar

Updated `src/styles.css` only for the upper toolbar: 88% palette tint, restrained light reflection, standard 10px backdrop blur/saturation, existing readable white labels/text shadow. Curved edges, sidebar and dashboard imagery remain intact. Reduced-transparency and unsupported-backdrop-filter preferences use the opaque brand color; no animation or vendor-prefixed duplicate declarations.

Verified signed-in QA dashboard green/blue Day/Night at 1334×855 and mobile 390×844. Scrolled toolbar remains at viewport top with computed translucent background and standard backdrop filter; Colors control opens. No captured page errors or mobile horizontal overflow. Ten appearance preference tests pass, preview build OK.

Screenshots in `glass-screenshots/`. No publication, backend changes or other-project edits.