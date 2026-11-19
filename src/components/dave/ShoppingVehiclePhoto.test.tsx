import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ShoppingVehiclePhoto } from './ShoppingVehiclePhoto';
import type { ShoppingVehicle } from '@/lib/dave/shopping';

const vehicle: ShoppingVehicle = { token: '1234567890abcdef', title: 'Vehicle A', vin: null, stock: null, price: null, mileage: null, seats: null, body: null, lastSeen: null, photo: 'https://example.test/approved-a' };
describe('approved shopping photo lifecycle', () => {
  it('uses the selected vehicle photo without substituting another image', () => {
    const { rerender } = render(<ShoppingVehiclePhoto vehicle={vehicle}/>);
    expect(screen.getByRole('img').getAttribute('src')).toBe('https://example.test/approved-a');
    rerender(<ShoppingVehiclePhoto vehicle={{...vehicle, token: 'abcdef1234567890', photo: 'https://example.test/approved-b'}}/>);
    expect(screen.getByRole('img').getAttribute('src')).toBe('https://example.test/approved-b');
  });
  it('does not retain or replace a missing selected-vehicle photo', () => {
    const { rerender } = render(<ShoppingVehiclePhoto vehicle={vehicle}/>);
    rerender(<ShoppingVehiclePhoto vehicle={{...vehicle, token: 'abcdef1234567890', photo: null}}/>);
    expect(screen.queryByRole('img')).toBeNull();
  });
  it('removes failed images and allows a refreshed signed link to load', () => {
    const { rerender } = render(<ShoppingVehiclePhoto vehicle={vehicle}/>);
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByRole('img')).toBeNull();
    rerender(<ShoppingVehiclePhoto vehicle={{...vehicle, photo: 'https://example.test/refreshed-a'}}/>);
    expect(screen.getByRole('img').getAttribute('src')).toBe('https://example.test/refreshed-a');
  });
});