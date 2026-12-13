import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api from '../api/client';
import AdminPage from './AdminPage';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  TOKEN_KEY: 'ticketToken',
}));

const sampleEvent = (overrides = {}) => ({
  id: 'ev1',
  eventCode: 'ROCCON001',
  name: 'Rock Night',
  venue: 'Ahmedabad Arena',
  category: 'concert',
  date: '2027-01-15T18:30:00.000Z',
  price: 500,
  seatsAvailable: 100,
  status: 'upcoming',
  ...overrides,
});

function renderPage(events = [sampleEvent()]) {
  api.get.mockResolvedValue({ data: { events } });
  render(
    <MemoryRouter>
      <AdminPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('Admin page: event list', () => {
  it('lists the events with name and price', async () => {
    renderPage();

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(screen.getByText(/₹500/)).toBeInTheDocument();
  });
});

describe('Admin page: create event', () => {
  it('sends the new event to the server and shows a success message', async () => {
    renderPage();
    api.post.mockResolvedValue({ data: { event: sampleEvent() } });

    await userEvent.type(screen.getByLabelText('Name'), 'Rock Night');
    await userEvent.type(screen.getByLabelText('Venue'), 'Arena');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'concert');
    fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: '2027-01-15T18:30' } });
    await userEvent.type(screen.getByLabelText('Price'), '500');
    await userEvent.type(screen.getByLabelText('Seats'), '100');
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

    expect(api.post).toHaveBeenCalledWith(
      '/events',
      expect.objectContaining({
        name: 'Rock Night',
        venue: 'Arena',
        category: 'concert',
        price: 500,
        seatsAvailable: 100,
      })
    );
    expect(await screen.findByText('Event created')).toBeInTheDocument();
  });

  it('shows the server message when the event cannot be created', async () => {
    renderPage();
    api.post.mockRejectedValue({ response: { data: { message: 'Event code already exists' } } });

    await userEvent.type(screen.getByLabelText('Name'), 'Rock Night');
    await userEvent.type(screen.getByLabelText('Venue'), 'Arena');
    fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: '2027-01-15T18:30' } });
    await userEvent.type(screen.getByLabelText('Price'), '500');
    await userEvent.type(screen.getByLabelText('Seats'), '100');
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByText('Event code already exists')).toBeInTheDocument();
  });
});

describe('Admin page: change price section', () => {
  it('saves a new price for the chosen event', async () => {
    renderPage();
    api.put.mockResolvedValue({ data: { event: sampleEvent({ price: 750 }) } });
    await screen.findByText('Rock Night');

    await userEvent.selectOptions(screen.getByLabelText('Event for price'), 'ev1');
    await userEvent.type(screen.getByLabelText('New price'), '750');
    await userEvent.click(screen.getByRole('button', { name: 'Save price' }));

    expect(api.put).toHaveBeenCalledWith('/events/ev1', { price: 750 });
    expect(await screen.findByText('Price updated')).toBeInTheDocument();
  });

  it('refuses to save when no event is chosen', async () => {
    renderPage();
    await screen.findByText('Rock Night');

    await userEvent.type(screen.getByLabelText('New price'), '750');
    await userEvent.click(screen.getByRole('button', { name: 'Save price' }));

    expect(api.put).not.toHaveBeenCalled();
    expect(await screen.findByText('Choose an event first')).toBeInTheDocument();
  });
});

describe('Admin page: add seats section', () => {
  it('adds the typed seats to the chosen event', async () => {
    renderPage();
    api.post.mockResolvedValue({ data: { event: sampleEvent({ seatsAvailable: 120 }) } });
    await screen.findByText('Rock Night');

    await userEvent.selectOptions(screen.getByLabelText('Event for seats'), 'ev1');
    await userEvent.type(screen.getByLabelText('Seats to add'), '20');
    await userEvent.click(screen.getByRole('button', { name: 'Add seats' }));

    expect(api.post).toHaveBeenCalledWith('/events/ev1/add-seats', { seats: 20 });
    expect(await screen.findByText('Added 20 seats')).toBeInTheDocument();
  });

  it('shows the server message when seats cannot be added', async () => {
    renderPage();
    api.post.mockRejectedValue({
      response: { data: { message: 'Seats can only be added to upcoming events' } },
    });
    await screen.findByText('Rock Night');

    await userEvent.selectOptions(screen.getByLabelText('Event for seats'), 'ev1');
    await userEvent.type(screen.getByLabelText('Seats to add'), '20');
    await userEvent.click(screen.getByRole('button', { name: 'Add seats' }));

    expect(await screen.findByText('Seats can only be added to upcoming events')).toBeInTheDocument();
  });
});

describe('Admin page: cancel and delete an event', () => {
  it('cancels an event after confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    api.put.mockResolvedValue({ data: { event: sampleEvent({ status: 'cancelled' }) } });
    await screen.findByText('Rock Night');

    await userEvent.click(screen.getByRole('button', { name: 'Cancel event' }));

    expect(api.put).toHaveBeenCalledWith('/events/ev1', { status: 'cancelled' });
    expect(await screen.findByText('Event cancelled')).toBeInTheDocument();
  });

  it('deletes the event after confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    api.delete.mockResolvedValue({ data: {} });
    await screen.findByText('Rock Night');

    await userEvent.click(screen.getByRole('button', { name: 'Delete event' }));

    expect(api.delete).toHaveBeenCalledWith('/events/ev1');
    expect(await screen.findByText('Event deleted')).toBeInTheDocument();
  });

  describe('Admin page: greeting', () => {
    afterEach(() => localStorage.clear());
  
    it('greets the admin by name', async () => {
      localStorage.setItem('ticketUserName', 'Ann');
      renderPage();
  
      expect(await screen.findByText('Hi, Ann (Admin)')).toBeInTheDocument();
    });
  });
});