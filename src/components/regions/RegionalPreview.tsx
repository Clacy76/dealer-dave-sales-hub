import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowRight, ArrowUpRight, MessageCircle, CarFront, Building2, Handshake } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { RegionSelector } from './RegionSelector';
import { EUROPE_COUNTRIES, UK_PROFILE, type RegionId } from '@/lib/region-profile';
import ukHero from '@/assets/uk-editorial-hero.jpg.asset.json';
import ukShopper from '@/assets/uk-editorial-shopper.jpg.asset.json';
import ukDealer from '@/assets/uk-editorial-dealer.jpg.asset.json';
import ukPartner from '@/assets/uk-editorial-partner.jpg.asset.json';
import silverLogo from '@/assets/dealeriq-silver-logo.png.asset.json';
import davePortrait from '@/assets/ai-portrait-dave.jpg';

const DAVE_DEMO = [
  { q: 'What could my part-exchange do for my deal?', a: 'A valuation, less any settlement balance still owed, gives your net equity. On the demo deal screen you can enter your own figures and see exactly how it changes the numbers.' },
  { q: 'What is the difference between HP and PCP?', a: 'With hire purchase you spread the amount financed and own the car after all contractual payments and fees. With PCP an optional final payment is left to the end: return the car, subject to mileage and condition, or pay it to keep the car.' },
  { q: 'Can I simply pay cash?', a: 'Of course. The demo deal screen shows the balance due once a deposit and part-exchange are applied, with no finance charges. No pressure. Take your time.' },
] as const;

export function UkHeader({ page = 'home' }: { page?: 'home' | 'deal' }) {
  return <header className="uk-editorial-header">
    <Link to="/uk" aria-label="DealerIQ UK home" className="uk-editorial-brand"><img src={silverLogo.url} alt="DealerIQ" width={1836} height={602} /><span>United Kingdom</span></Link>
    <nav className="uk-editorial-nav" aria-label="UK preview navigation">{page === 'home'
      ? <><a href="#uk-how-it-works">How it works</a><a href="#uk-dealers">For dealers</a><a href="#uk-partners">For partners</a></>
      : <><Link to="/uk">UK home</Link><a href="#uk-deal-compare">Compare</a><a href="#uk-deal-assumptions">Assumptions</a></>}</nav>
    <RegionSelector region="uk" />
  </header>;
}

function DaveConcierge() {
  const [picked, setPicked] = useState(0);
  const turn = DAVE_DEMO[picked] ?? DAVE_DEMO[0];
  return <section className="uk-dave" aria-labelledby="uk-dave-title">
    <div className="uk-dave-intro"><img src={davePortrait} width={256} height={256} loading="lazy" alt="D.A.V.E., the DealerIQ assistant" /><div><p className="uk-dave-label">Demo · not a live chat</p><h2 id="uk-dave-title">Meet D.A.V.E.</h2><p>Dealership Automotive Virtual Expert. Your concierge from first question to final figures.</p></div></div>
    <div className="uk-dave-chat"><p className="uk-dave-note">Scripted sample conversation. Choose a sample question; nothing is sent or stored.</p>
      <div className="uk-dave-questions" role="group" aria-label="Sample questions for the D.A.V.E. demo">{DAVE_DEMO.map((item, index) => <button key={item.q} type="button" aria-pressed={picked === index} onClick={() => setPicked(index)}>{item.q}</button>)}</div>
      <div className="uk-dave-thread" aria-live="polite"><p className="uk-dave-you"><span>Sample question</span>{turn.q}</p><p className="uk-dave-reply"><span>D.A.V.E. · sample answer</span>{turn.a}</p></div>
    </div>
    <div className="uk-dave-cta"><Link to="/uk/deal" className="uk-editorial-silver">Open the UK deal screen<ArrowRight aria-hidden="true" size={24} /></Link><small>Demo deal screen · cash, HP, PCP and PCH explained · illustrative only</small></div>
  </section>;
}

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
  const previewButton = (index: number, label: string, className = 'uk-editorial-link') => {
    const path = PATHWAYS[index]!;
    return <button type="button" className={className} aria-label={`${path.title} preview`} aria-expanded={active === path.title} aria-controls={`uk-path-${index}`} onClick={() => setActive(active === path.title ? null : path.title)}>{label}<ArrowRight aria-hidden="true" size={24} /></button>;
  };
  const detail = (index: number) => {
    const path = PATHWAYS[index]!;
    return active === path.title ? <p id={`uk-path-${index}`} role="status" className="uk-editorial-detail">{path.detail}</p> : null;
  };
  return <div className="regional-preview uk-editorial" lang={UK_PROFILE.locale}>
    <a className="regional-skip" href="#uk-main">Skip to content</a>
    <UkHeader />
    <main id="uk-main">
      <section className="uk-editorial-hero" aria-labelledby="uk-headline">
        <img className="uk-editorial-hero-photo" src={ukHero.url} width={886} height={477} fetchPriority="high" alt="Illustrative British street scene with a dark car outside a warmly lit brick showroom" />
        <div className="uk-editorial-hero-copy"><p className="uk-editorial-badge">UK PREVIEW</p><h1 id="uk-headline">Your Car.<br />Your Terms.</h1><h2 className="uk-editorial-subhead">Meet D.A.V.E. Your personal car-buying assistant.</h2><p className="uk-editorial-subcopy">Compare cars. Explore part-exchange. No pressure.</p><div className="uk-editorial-actions">{previewButton(0, 'Ask for D.A.V.E.', 'uk-editorial-silver')}{previewButton(1, 'Explore vehicles')}</div>{detail(0)}{detail(1)}</div>
      </section>
      <DaveConcierge />
      <section id="uk-how-it-works" className="uk-editorial-spreads" aria-label="UK preview pathways">
        <article className="uk-editorial-shopping"><img src={ukShopper.url} width={441} height={413} loading="lazy" alt="Illustrative shopper exploring cars on her phone on a British street" /><div className="uk-editorial-story"><h2>Shop Vehicles</h2><p>A clearer, smarter way to find the right car for you, with part-exchange options built in.</p>{previewButton(1, 'Explore vehicles')}<small>Preview / coming soon</small></div></article>
        <div className="uk-editorial-business">
          <article id="uk-dealers"><img src={ukDealer.url} width={384} height={185} loading="lazy" alt="Illustrative brick forecourt and showroom at dusk, not a DealerIQ partner" /><div className="uk-editorial-story"><h2>For Dealers</h2><p>Tools to attract buyers, manage part-exchange interest and move stock with confidence.</p>{previewButton(2, 'For dealers')}<small>Preview / coming soon</small>{detail(2)}</div></article>
          <article id="uk-partners"><img src={ukPartner.url} width={384} height={188} loading="lazy" alt="Illustrative car keys, notebook and coffee on a wooden table" /><div className="uk-editorial-story"><h2>For Partners</h2><p>Work with DealerIQ to bring a smarter car-buying experience to more UK drivers.</p>{previewButton(3, 'For partners')}<small>Preview / coming soon</small>{detail(3)}</div></article>
        </div>
      </section>
      <section className="uk-editorial-disclosure" aria-label="UK preview limitations"><p><strong>Preview / coming soon.</strong> Future capabilities include a frictionless purchase, vehicle comparisons, part-exchange and test drive enquiries. No pressure. Take your time.</p><p>Sample editorial content only. No live UK inventory, actual partnerships, finance or lender offers, lending, credit approval or enquiries. This preview does not collect customer information. All photographs are supplied concept imagery, not current listings or participating dealerships.</p><ul className="uk-editorial-specs"><li>GBP · en-GB</li><li>UK postcode</li><li>Registration plate</li><li>Miles</li></ul></section>
    </main>
    <footer className="uk-editorial-footer">DealerIQ UK · Preview only · No UK market activation</footer>
  </div>;
}

export function EuropePreview() {
  const [country, setCountry] = useState<string | null>(null);
  const selected = EUROPE_COUNTRIES.find(entry => entry.id === country);
  return <div className="regional-preview regional-europe" lang="en"><a className="regional-skip" href="#europe-main">Skip to content</a><RegionalHeader region="europe" /><main id="europe-main"><section className="regional-intro"><div><p className="regional-eyebrow">Europe / Coming soon</p><h1>Different countries.<br /><span>One clearer journey.</span></h1></div><div className="regional-intro-note"><p>Choose a country to explore its planned regional settings.</p><p className="regional-muted">Every country below is not yet live. This is a language-ready preview, not a market launch.</p></div></section><section className="regional-country-list" aria-label="European country previews">{EUROPE_COUNTRIES.map(entry => <button key={entry.id} type="button" aria-pressed={country === entry.id} onClick={() => setCountry(entry.id)}><span>{entry.name}</span><span>{entry.currency} / {entry.distance} / {entry.locale}</span><span>Coming soon <ArrowUpRight aria-hidden="true" size={18} /></span></button>)}</section><div className="regional-country-status" role="status">{selected ? `${selected.name} is not yet live. Planned settings: ${selected.currency}, ${selected.distance}, ${selected.locale}. Language support is planned; no inventory, enrolment, enquiries or transactions are available.` : 'All listed countries are coming soon. Select a country for preview information only.'}</div></main><footer className="regional-footer"><p>DealerIQ Europe · Preview only</p><p>No active European markets or partnerships are implied. No customer details are collected.</p></footer></div>;
}
