import { Link } from '@tanstack/react-router';
import { Globe2, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { REGION_LINKS, type RegionId } from '@/lib/region-profile';

export function RegionSelector({ region = 'us' }: { region?: RegionId }) {
  const label = region === 'us' ? 'US' : region === 'uk' ? 'UK' : 'Europe';
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant="outline" className="min-h-11 shrink-0" aria-label={`Choose region, current region ${label}`}><Globe2 aria-hidden="true" className="size-4" />{label}<ChevronDown aria-hidden="true" className="size-4" /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" aria-label="Regions">
      {REGION_LINKS.map(item => <DropdownMenuItem key={item.id} asChild><Link to={item.to} aria-current={item.id === region ? 'page' : undefined}>{item.name}</Link></DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}
