import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, MessageCircle, CarFront, Building2, Handshake } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { RegionSelector } from './RegionSelector';
import { EUROPE_COUNTRIES, UK_PROFILE, type RegionId } from '@/lib/region-profile';
import forecourt from '@/assets/uk-london-forecourt.jpg.asset.json';

const PATHWAYS = [
  { title: 'Ask for D.A.V.E.', icon: MessageCircle, description: 'A calmer way to explore your next car, with plain-English answers.', detail: 'Preview only. UK D.A.V.E. conversations are coming soon. No chat or personal details are collected here.' },
  { title: 'Shop Vehicles', icon: CarFront, description: 'Compare the details that matter, from mileage to your next part-exchange.', detail: 'Preview only. UK vehicle search and comparisons are coming soon. There is no UK inventory on this page.' },
  { title: 'For Dealers', icon: Building2, description: 'From the forecourt to a frictionless purchase. A more connected customer journey.', detail: 'Preview only. UK dealer participation and test drive enquiries are future capabilities. No UK dealerships are enrolled through this page.' },
  { title: 'For Partners', icon: Handshake, description: 'An introduction to a future network, built around informed choices.', detail: 'Preview only. UK partner participation is coming soon. No partner enrolment or consumer data capture is available.' },
] as const;

function RegionalHeader({ region }: { region: RegionId }) {
  return <header className="regional-header"><Link to={region === 'uk' ? '/uk' : '/europe'} aria-label="DealerIQ regional home"><BrandLogo className="h-6 sm:h-8" /></Link><nav aria-label="Public region navigation"><RegionSelector region={region} /></nav></header>;
}

export function UkPreview() {
  const [active, setActive] = useState<string | null>(null);
  return <div className="regional-preview" lang={UK_PROFILE.locale}>
    <a className="regional-skip" href="#uk-main">Skip to content</a>
    <RegionalHeader region="uk" />
    <main id="uk-main">
      <section className="regional-intro"><div><p className="regional-eyebrow">United Kingdom / Phase 1 preview</p><h1>Your next car.<br /><span>A clearer way forward.</span></h1></div><div className="regional-intro-note"><p>Less friction. More confidence.<br />From your first question to the forecourt.</p><p className="regional-muted">Meet the future of DealerIQ in the UK, powered by D.A.V.E. (Dealership Automotive Virtual Expert).</p></div></section>
      <figure className="regional-forecourt"><img src={forecourt.url} width={1800} height={1200} fetchPriority="high" alt="Evening view of a real automotive forecourt in Chingford, London, photographed in 2020" /><div className="regional-photo-caption"><span>Built for the next conversation.</span><span>Illustrative UK forecourt · not a DealerIQ partner</span></div></figure>
      <section className="regional-pathways" aria-label="UK preview pathways">{PATHWAYS.map((path, index) => <article key={path.title}><div className="regional-path-number"><span>0{index + 1}</span><path.icon aria-hidden="true" size={21} /></div><h2>{path.title}</h2><p>{path.description}</p><button type="button" aria-expanded={active === path.title} aria-controls={`path-${index}`} onClick={() => setActive(active === path.title ? null : path.title)}>Explore preview <ArrowUpRight aria-hidden="true" size={17} /></button><span className="regional-coming">Preview / coming soon</span>{active === path.title && <p id={`path-${index}`} role="status" className="regional-path-detail">{path.detail}</p>}</article>)}</section>
      <section className="regional-bottom"><div><p className="regional-eyebrow">Made for the UK journey</p><h2>Ask. Compare.<br />Take your time.</h2></div><div><p>Future capabilities include comparing vehicles, exploring a part-exchange and making test drive enquiries. A frictionless purchase starts with clearer information, not pressure.</p><ul className="regional-specs"><li>GBP · en-GB</li><li>UK postcode</li><li>Registration plate</li><li>Miles</li></ul><p className="regional-muted">Sample editorial content only. No live UK inventory, partnerships, finance offers, lending, credit approval or enquiries. This preview does not collect customer information.</p></div></section>
    </main>
    <footer className="regional-footer"><p>DealerIQ UK · Preview only</p><p>Photo: <a href="https://commons.wikimedia.org/wiki/File:Peugeot_dealership,_Chingford,_Waltham_Forest,_London_1.jpg" target="_blank" rel="noopener noreferrer">Acabashi / Wikimedia Commons</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> · resized; displayed crop. Photograph is not current stock or an offer. No endorsement implied.</p></footer>
  </div>;
}

export function EuropePreview() {
  const [country, setCountry] = useState<string | null>(null);
  const selected = EUROPE_COUNTRIES.find(entry => entry.id === country);
  return <div className="regional-preview regional-europe" lang="en"><a className="regional-skip" href="#europe-main">Skip to content</a><RegionalHeader region="europe" /><main id="europe-main"><section className="regional-intro"><div><p className="regional-eyebrow">Europe / Coming soon</p><h1>Different countries.<br /><span>One clearer journey.</span></h1></div><div className="regional-intro-note"><p>Choose a country to explore its planned regional settings.</p><p className="regional-muted">Every country below is not yet live. This is a language-ready preview, not a market launch.</p></div></section><section className="regional-country-list" aria-label="European country previews">{EUROPE_COUNTRIES.map(entry => <button key={entry.id} type="button" aria-pressed={country === entry.id} onClick={() => setCountry(entry.id)}><span>{entry.name}</span><span>{entry.currency} / {entry.distance} / {entry.locale}</span><span>Coming soon <ArrowUpRight aria-hidden="true" size={18} /></span></button>)}</section><div className="regional-country-status" role="status">{selected ? `${selected.name} is not yet live. Planned settings: ${selected.currency}, ${selected.distance}, ${selected.locale}. Language support is planned; no inventory, enrolment, enquiries or transactions are available.` : 'All listed countries are coming soon. Select a country for preview information only.'}</div></main><footer className="regional-footer"><p>DealerIQ Europe · Preview only</p><p>No active European markets or partnerships are implied. No customer details are collected.</p></footer></div>;
}
