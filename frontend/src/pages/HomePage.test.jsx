import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api from '../api/client';
import HomePage from './HomePage';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  TOKEN_KEY: 'ticketToken',
}));

const sampleEvent = (overrides = {}) => ({
  id: '1',
  eventCode: 'ROCCON001',
  name: 'Rock Night',
  venue: 'Ahmedabad Arena',
  category: 'concert',
  date: '2027-01-15T18:30:00.000Z',
  price: 500,
  seatsAvailable: 12,
  status: 'upcoming',
  ...overrides,
});

function renderHome() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>
  );
}

beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { events: [] } });
  });

describe('Home page: event cards', () => {
  it('shows name, venue, price and seats left for each event', async () => {
    api.get.mockResolvedValue({ data: { events: [sampleEvent()] } });
    renderHome();

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(screen.getByText('Ahmedabad Arena')).toBeInTheDocument();
    expect(screen.getByText('₹500')).toBeInTheDocument();
    expect(screen.getByText('12 seats left')).toBeInTheDocument();
  });

  it('shows "Sold out" when an event has 0 seats', async () => {
    api.get.mockResolvedValue({ data: { events: [sampleEvent({ seatsAvailable: 0 })] } });
    renderHome();

    expect(await screen.findByText('Sold out')).toBeInTheDocument();
  });

  it('shows "No upcoming events" when the list is empty', async () => {
    api.get.mockResolvedValue({ data: { events: [] } });
    renderHome();

    expect(await screen.findByText('No upcoming events')).toBeInTheDocument();
  });

  it('shows the backend message when loading fails', async () => {
    api.get.mockRejectedValue({ response: { data: { message: 'Server is down' } } });
    renderHome();

    expect(await screen.findByText('Server is down')).toBeInTheDocument();
  });
});

describe('Home page: status badge at top left of each card', () => {
  it('shows a green badge for an upcoming event', async () => {
    api.get.mockResolvedValue({ data: { events: [sampleEvent({ status: 'upcoming' })] } });
    renderHome();

    const badge = await screen.findByTestId('status-badge');
    expect(badge).toHaveTextContent('Upcoming');
    expect(badge).toHaveClass('bg-green-100', 'border-green-500', 'text-green-700');
  });

  it('shows a red badge for a cancelled event', async () => {
    api.get.mockResolvedValue({ data: { events: [sampleEvent({ status: 'cancelled' })] } });
    renderHome();

    const badge = await screen.findByTestId('status-badge');
    expect(badge).toHaveTextContent('Cancelled');
    expect(badge).toHaveClass('bg-red-100', 'border-red-500', 'text-red-700');
  });

  it('shows a gray badge for a completed event', async () => {
    api.get.mockResolvedValue({ data: { events: [sampleEvent({ status: 'completed' })] } });
    renderHome();

    const badge = await screen.findByTestId('status-badge');
    expect(badge).toHaveTextContent('Completed');
    expect(badge).toHaveClass('bg-gray-200', 'border-gray-500', 'text-gray-700');
  });
});

describe('Home page: search and filter boxes at the top', () => {
  it('shows the search and filter boxes', async () => {
    api.get.mockResolvedValue({ data: { events: [] } });
    renderHome();

    expect(screen.getByLabelText('Search by name')).toBeInTheDocument();
    expect(screen.getByLabelText('Venue')).toBeInTheDocument();
    expect(screen.getByLabelText('Category')).toBeInTheDocument();
    expect(screen.getByLabelText('Min price')).toBeInTheDocument();
    expect(screen.getByLabelText('Max price')).toBeInTheDocument();
    expect(screen.getByLabelText('From date')).toBeInTheDocument();
    expect(screen.getByLabelText('To date')).toBeInTheDocument();
  });

  it('asks the search endpoint for matching events when a box is typed in', async () => {
    api.get.mockResolvedValue({ data: { events: [] } });
    renderHome();
    await userEvent.type(screen.getByLabelText('Search by name'), 'rock');

    await waitFor(() =>
      expect(api.get).toHaveBeenLastCalledWith(
        '/events/search',
        expect.objectContaining({ params: expect.objectContaining({ name: 'rock' }) })
      )
    );
  });

  describe('Home page: clear button', () => {
    it('empties every search box and reloads all events', async () => {
      api.get.mockResolvedValue({ data: { events: [] } });
      renderHome();
      await userEvent.type(screen.getByLabelText('Search by name'), 'rock');
      await userEvent.type(screen.getByLabelText('Min price'), '100');
  
      await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  
      expect(screen.getByLabelText('Search by name')).toHaveValue('');
      expect(screen.getByLabelText('Min price')).toHaveValue(null);
      await waitFor(() => {
        expect(api.get.mock.calls.at(-1)[1].params).toEqual({});
      });
    });
  });


  it('does not send empty boxes to the server', async () => {
    api.get.mockResolvedValue({ data: { events: [] } });
    renderHome();
    await userEvent.type(screen.getByLabelText('Search by name'), 'rock');
    await userEvent.clear(screen.getByLabelText('Search by name'));

    await waitFor(() => {
      const lastParams = api.get.mock.calls.at(-1)[1].params;
      expect(lastParams).not.toHaveProperty('name');
    });
  });
  describe('Home page: greeting', () => {
    afterEach(() => localStorage.clear());
  
    it('greets the user by name instead of the Upcoming events heading', async () => {
      localStorage.setItem('ticketUserName', 'Ann');
      api.get.mockResolvedValue({ data: { events: [] } });
      renderHome();
  
      expect(await screen.findByText('Welcome, Ann')).toBeInTheDocument();
      expect(screen.queryByText('Upcoming events')).not.toBeInTheDocument();
    });
  });
});