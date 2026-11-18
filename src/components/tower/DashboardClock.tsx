import { useEffect, useState } from 'react';

export function DashboardClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <time aria-label="Current date and time" dateTime={now?.toISOString()} className="dashboard-clock min-w-0 break-words text-base font-semibold text-foreground">{now ? `${now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · ${now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : '\u00a0'}</time>;
}