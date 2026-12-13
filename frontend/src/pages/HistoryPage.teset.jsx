import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api from '../api/client';
import { getRole } from '../api/session';
import HistoryPage from './HistoryPage';

vi.mock('../api/client', () => ({
  default: { get: vi.fn() },
  TOKEN_KEY: 'ticketToken',
}));
vi.mock('../api/session', () => ({ getRole: vi.fn() }));

const sampleBooking = (overrides = {}) => ({
  id: 'b1',
  tickets: 2,
  totalPrice: 1000,
  bookedAt: '2027-01-01T10:00:00.000Z',
  status: 'confirmed',
  event: { id: 'ev1', eventCode: 'ROCCON001', name: 'Rock Night' },
  ...overrides,
});

function renderHistory() {
  render(
    <MemoryRouter>
      <HistoryPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('History page: normal user', () => {
  it('shows the user their own booking history', async () => {
    getRole.mockReturnValue('user');
    api.get.mockResolvedValue({ data: { bookings: [sampleBooking()] } });
    renderHistory();

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/bookings/me');
  });

  it('shows no admin tabs', async () => {
    getRole.mockReturnValue('user');
    api.get.mockResolvedValue({ data: { bookings: [] } });
    renderHistory();

    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All bookings' })).not.toBeInTheDocument();
  });
});

describe('History page: admin', () => {
  it('shows the admin changes first', async () => {
    getRole.mockReturnValue('admin');
    api.get.mockResolvedValue({
      data: {
        entries: [
          {
            id: 'h1',
            adminName: 'Admin',
            message: 'Changed price of ROCCON001 to 750',
            createdAt: '2027-01-01T10:00:00.000Z',
          },
        ],
      },
    });
    renderHistory();

    expect(await screen.findByText('Changed price of ROCCON001 to 750')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/history');
  });

  it('switches to all bookings when the All bookings tab is clicked', async () => {
    getRole.mockReturnValue('admin');
    api.get.mockImplementation((url) =>
      Promise.resolve({
        data: url === '/history'
          ? { entries: [] }
          : { bookings: [{ ...sampleBooking(), userName: 'Ann' }] },
      })
    );
    renderHistory();
    await screen.findByText('Nothing here yet');

    await userEvent.click(screen.getByRole('button', { name: 'All bookings' }));

    expect(await screen.findByText(/Ann/)).toBeInTheDocument();
    expect(api.get).toHaveBeenLastCalledWith('/bookings');
  });
});