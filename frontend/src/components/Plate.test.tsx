import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import satay from '../assets/dishes/satay.svg';
import { Plate } from './Plate';

describe('Plate (FR02)', () => {
  it('shows the initials when a stall has no picture', () => {
    const { container } = render(<Plate name="Kak Nor's Nasi Lemak" imageUrl={null} size="row" />);
    expect(container).toHaveTextContent('KN');
    expect(container.querySelector('img')).toBeNull();
  });

  it('shows a sample stall its shipped drawing, and an owner photo as given', () => {
    const sample = render(<Plate name="Pak Mat Satay" imageUrl="sample:satay" size="row" />);
    expect(sample.container.querySelector('img')).toHaveAttribute('src', satay);
    const photo = render(<Plate name="Pak Mat Satay" imageUrl="https://example.com/satay.jpg" size="row" />);
    expect(photo.container.querySelector('img')).toHaveAttribute('src', 'https://example.com/satay.jpg');
  });

  it('falls back to the initials when the picture is unknown or fails to load', () => {
    const unknown = render(<Plate name="Mamak Ali" imageUrl="sample:no-such-dish" size="row" />);
    expect(unknown.container).toHaveTextContent('MA');
    const broken = render(<Plate name="Mamak Ali" imageUrl="https://example.com/gone.jpg" size="row" />);
    fireEvent.error(broken.container.querySelector('img')!);
    expect(broken.container).toHaveTextContent('MA');
  });
});
