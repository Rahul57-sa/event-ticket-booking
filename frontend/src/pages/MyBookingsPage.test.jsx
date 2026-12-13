import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api from '../api/client';
import MyBookingsPage from './myBookingPage';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  TOKEN_KEY: 'ticketToken',
}));

const sampleBooking = (overrides = {}) => ({
  id: 'b1',
  tickets: 2,
  pricePerTicket: 500,
  totalPrice: 1000,
  bookedAt: '2027-01-01T10:00:00.000Z',
  status: 'confirmed',
  canCancel: true,
  event: {
    id: 'ev1',
    eventCode: 'ROCCON001',
    name: 'Rock Night',
    venue: 'Ahmedabad Arena',
    category: 'concert',
    date: '2027-01-15T18:30:00.000Z',
    status: 'upcoming',
  },
  ...overrides,
});

function renderPage() {
  render(
    <MemoryRouter>
      <MyBookingsPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('My Bookings page: list', () => {
  it('shows event name, code, tickets, prices, booking time and status', async () => {
    api.get.mockResolvedValue({ data: { bookings: [sampleBooking()] } });
    renderPage();

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(screen.getByText(/ROCCON001/)).toBeInTheDocument();
    expect(screen.getByText(/2 tickets/)).toBeInTheDocument();
    expect(screen.getByText(/₹500/)).toBeInTheDocument();
    expect(screen.getByText(/₹1000/)).toBeInTheDocument();
    expect(screen.getByText('confirmed')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/bookings/me');
  });

  it('shows a green badge for a confirmed booking and a red one for a cancelled booking', async () => {
    api.get.mockResolvedValue({
      data: {
        bookings: [
          sampleBooking({ id: 'b1', status: 'confirmed' }),
          sampleBooking({ id: 'b2', status: 'cancelled', canCancel: false }),
        ],
      },
    });
    renderPage();

    const badges = await screen.findAllByTestId('booking-status');
    expect(badges[0]).toHaveClass('bg-green-100', 'text-green-700');
    expect(badges[1]).toHaveClass('bg-red-100', 'text-red-700');
  });

  it('shows "No bookings yet" when the list is empty', async () => {
    api.get.mockResolvedValue({ data: { bookings: [] } });
    renderPage();

    expect(await screen.findByText('No bookings yet')).toBeInTheDocument();
  });
});

describe('My Bookings page: Cancel button', () => {
  it('shows Cancel when canCancel is true', async () => {
    api.get.mockResolvedValue({ data: { bookings: [sampleBooking({ canCancel: true })] } });
    renderPage();

    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('shows no Cancel button when canCancel is false', async () => {
    api.get.mockResolvedValue({ data: { bookings: [sampleBooking({ canCancel: false, status: 'cancelled' })] } });
    renderPage();

    await screen.findByText('Rock Night');
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('asks Yes or No inline before cancelling', async () => {
    api.get.mockResolvedValue({ data: { bookings: [sampleBooking()] } });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.getByText('Cancel this booking?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'No' })).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('does nothing when No is clicked', async () => {
    api.get.mockResolvedValue({ data: { bookings: [sampleBooking()] } });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'No' }));

    expect(api.post).not.toHaveBeenCalled();
    expect(screen.queryByText('Cancel this booking?')).not.toBeInTheDocument();
  });

  it('cancels the booking when Yes is clicked, and the status and button update', async () => {
    api.get.mockResolvedValue({ data: { bookings: [sampleBooking()] } });
    api.post.mockResolvedValue({ data: { booking: { status: 'cancelled' } } });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));

    expect(api.post).toHaveBeenCalledWith('/bookings/b1/cancel');
    expect(await screen.findByText('cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('shows the server message and keeps the status when cancelling is refused', async () => {
    api.get.mockResolvedValue({ data: { bookings: [sampleBooking()] } });
    api.post.mockRejectedValue({ response: { data: { message: 'This event has already started' } } });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));

    expect(await screen.findByText('This event has already started')).toBeInTheDocument();
    expect(screen.getByText('confirmed')).toBeInTheDocument();
  });
});