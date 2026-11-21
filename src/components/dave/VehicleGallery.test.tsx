import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VehicleGallery } from './VehicleGallery';
describe('VehicleGallery', () => {
  it('shows an honest fallback and no image when there are no approved photos', () => {
    render(<VehicleGallery title="Car" photos={[]} />);
    expect(screen.getByTestId('gallery-fallback')).toBeTruthy(); expect(screen.queryByRole('img')).toBeNull();
  });
  it('shows a single photo without carousel controls', () => {
    render(<VehicleGallery title="Car" photos={['https://x.test/a']} />);
    expect(screen.queryByLabelText('Next photo')).toBeNull();
  });
  it('switches photos via next, thumbnails and swipe, using only supplied photos', () => {
    render(<VehicleGallery title="Car" photos={['https://x.test/a', 'https://x.test/b', 'https://x.test/c']} />);
    const main = () => screen.getByAltText(/photo \d of 3/).getAttribute('src');
    expect(main()).toBe('https://x.test/a');
    fireEvent.click(screen.getByLabelText('Next photo')); expect(main()).toBe('https://x.test/b');
    fireEvent.click(screen.getByLabelText('Show photo 3 of 3')); expect(main()).toBe('https://x.test/c');
    const region = screen.getByRole('region');
    fireEvent.touchStart(region, { touches: [{ clientX: 200 }] }); fireEvent.touchEnd(region, { changedTouches: [{ clientX: 100 }] });
    expect(main()).toBe('https://x.test/a');
  });
  it('drops a failed photo instead of substituting another image', () => {
    render(<VehicleGallery title="Car" photos={['https://x.test/a']} />);
    fireEvent.error(screen.getByRole('img')); expect(screen.getByTestId('gallery-fallback')).toBeTruthy();
  });
});
