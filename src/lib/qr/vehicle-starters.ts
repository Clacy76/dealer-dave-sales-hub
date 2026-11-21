/** Vehicle-specific starter questions for the public QR chat. Only questions the existing grounded chat can answer; no facts asserted. */
export function vehicleStarters(title: string, lang: "en" | "es", hasPrice: boolean): string[] {
  const t = title.trim() || (lang === "es" ? "este vehículo" : "this vehicle");
  if (lang === "es") return [`¿Sigue disponible el ${t}?`, `¿Qué equipamiento tiene el ${t}?`, ...(hasPrice ? [`¿Qué incluye el precio publicado?`] : [`¿Cuál es el precio de este vehículo?`]), `Muéstrame vehículos similares aquí`, `Quiero programar una prueba de manejo`];
  return [`Is the ${t} still available?`, `What features does the ${t} have?`, ...(hasPrice ? [`What does the listed price include?`] : [`What's the price on this one?`]), `Show me similar vehicles here`, `I'd like to schedule a test drive`];
}
