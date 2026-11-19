import { useState } from 'react';
import { Car } from 'lucide-react';
import type { ShoppingVehicle } from '@/lib/dave/shopping';

/** Render only the scoped, approved signed photo returned by shoppingSearch. */
export function ShoppingVehiclePhoto({ vehicle }: { vehicle: ShoppingVehicle }) {
  return <Photo key={`${vehicle.token}:${vehicle.photo ?? ''}`} vehicle={vehicle} />;
}

function Photo({ vehicle }: { vehicle: ShoppingVehicle }) {
  const [failed, setFailed] = useState(false);
  return <div className="flex aspect-[16/10] items-center justify-center overflow-hidden bg-muted">
    {vehicle.photo && !failed
      ? <img src={vehicle.photo} alt={vehicle.title} className="h-full w-full object-contain" onError={() => setFailed(true)} />
      : <div className="text-center text-xs text-muted-foreground"><Car className="mx-auto mb-1 size-7" />Photo unavailable</div>}
  </div>;
}