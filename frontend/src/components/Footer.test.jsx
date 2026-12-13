import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import Footer from './Footer';

describe('Footer', () => {
  it('shows the site name and the copyright line', () => {
    render(<Footer />);

    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getAllByText(/Event Ticket Booking/)).toHaveLength(2);
    expect(screen.getByText(/© 2027/)).toBeInTheDocument();
  });
});