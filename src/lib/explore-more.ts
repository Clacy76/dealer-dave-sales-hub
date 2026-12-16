export type ExplorePartnerId = "tablesynq" | "harborshield" | "apex";
export type ExploreLanguage = "en" | "es";

/** Fixed public destinations only: never append shopper, garage, dealership or session data. */
export const EXPLORE_PARTNERS = [
  { id: "tablesynq", name: "TableSynq", href: "https://www.tablesynq.com" },
  { id: "harborshield", name: "HarborShield 360", href: "https://www.harborshield360.com" },
  { id: "apex", name: "Apex AI Solutions", href: "https://www.apexaisol.co" },
] as const;

export const EXPLORE_MORE_COPY = {
  en: {
    title: "Explore More",
    garageTitle: "Explore more",
    subtitle: "More from our family of brands",
    details: (name: string) => `${name} details`,
    close: (name: string) => `Close ${name} details`,
    visit: (name: string) => `Visit ${name}`,
    privacy: "Opens in a new tab. DealerIQ adds no shopper details to the link.",
    reminder: "Explore More is waiting below your saved cars in My Garage.",
    benefits: {
      tablesynq: "Find restaurants, events and nights out, then explore menus and drink ideas from your table.",
      harborshield: "Keep home records, warranties and trusted help together in one private homeowner hub—less searching, more living.",
      apex: "Build practical AI skills with self-paced lessons and real projects for everyday life or business.",
    },
  },
  es: {
    title: "Explora más",
    garageTitle: "Explora más",
    subtitle: "Más de nuestra familia de marcas",
    details: (name: string) => `Detalles de ${name}`,
    close: (name: string) => `Cerrar detalles de ${name}`,
    visit: (name: string) => `Visitar ${name}`,
    privacy: "Se abre en una pestaña nueva. DealerIQ no añade datos del comprador al enlace.",
    reminder: "Explora más te espera debajo de tus autos guardados en Mi garaje.",
    benefits: {
      tablesynq: "Encuentra restaurantes, eventos y salidas nocturnas, y explora menús e ideas de bebidas desde tu mesa.",
      harborshield: "Guarda los documentos, las garantías y la ayuda de confianza de tu hogar en un solo centro privado: menos búsquedas, más vida.",
      apex: "Desarrolla habilidades prácticas de IA con lecciones a tu ritmo y proyectos reales para la vida diaria o los negocios.",
    },
  },
} as const;

export const exploreLanguage = (language: string | undefined): ExploreLanguage => language?.toLowerCase().startsWith("es") ? "es" : "en";
