import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../api/client';
import EventCard from './EventCard';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn() },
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
  seatsAvailable: 3,
  status: 'upcoming',
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Book button', () => {
  it('is enabled for an upcoming event with seats', () => {
    render(<EventCard event={sampleEvent()} />);
    expect(screen.getByRole('button', { name: 'Book' })).toBeEnabled();
  });

  it('is disabled when the event is sold out', () => {
    render(<EventCard event={sampleEvent({ seatsAvailable: 0 })} />);
    expect(screen.getByRole('button', { name: 'Book' })).toBeDisabled();
  });

  it('is disabled when the event has already started', () => {
    render(<EventCard event={sampleEvent({ date: '2020-01-01T10:00:00.000Z' })} />);
    expect(screen.getByRole('button', { name: 'Book' })).toBeDisabled();
  });

  it('is disabled for a cancelled event', () => {
    render(<EventCard event={sampleEvent({ status: 'cancelled' })} />);
    expect(screen.getByRole('button', { name: 'Book' })).toBeDisabled();
  });

  it('is disabled for a completed event', () => {
    render(<EventCard event={sampleEvent({ status: 'completed' })} />);
    expect(screen.getByRole('button', { name: 'Book' })).toBeDisabled();
  });
});

describe('card animation', () => {
  it('lifts the card slightly on hover with a smooth transition', () => {
    render(<EventCard event={sampleEvent()} />);
    const card = screen.getByRole('article');
    expect(card).toHaveClass('transition-transform', 'duration-300', 'hover:-translate-y-1');
  });
});

describe('ticket picker inside the card', () => {
  it('opens at the top of the card with a green "Choose tickets" heading', async () => {
    render(<EventCard event={sampleEvent()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Book' }));

    expect(screen.getByText('Choose tickets')).toBeInTheDocument();
    expect(screen.getByText('Choose tickets').closest('[data-testid="picker"]')).toHaveClass(
      'bg-green-50',
      'border-green-500'
    );
  });

  it('starts at 1 ticket', async () => {
    render(<EventCard event={sampleEvent()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Book' }));

    expect(screen.getByTestId('ticket-count')).toHaveTextContent('1');
  });

  it('+ increases the count and - decreases it', async () => {
    render(<EventCard event={sampleEvent({ seatsAvailable: 5 })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Book' }));

    await userEvent.click(screen.getByRole('button', { name: 'Increase tickets' }));
    await userEvent.click(screen.getByRole('button', { name: 'Increase tickets' }));
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('3');

    await userEvent.click(screen.getByRole('button', { name: 'Decrease tickets' }));
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('2');
  });

  it('- is disabled at 1 ticket, so the count never goes below 1', async () => {
    render(<EventCard event={sampleEvent()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Book' }));

    expect(screen.getByRole('button', { name: 'Decrease tickets' })).toBeDisabled();
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('1');
  });

  it('+ is disabled at the seats left, so the count never goes above it', async () => {
    render(<EventCard event={sampleEvent({ seatsAvailable: 3 })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Book' }));

    await userEvent.click(screen.getByRole('button', { name: 'Increase tickets' }));
    await userEvent.click(screen.getByRole('button', { name: 'Increase tickets' }));
    expect(screen.getByRole('button', { name: 'Increase tickets' })).toBeDisabled();
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('3');
  });

  it('closes when the close button at the top right is clicked', async () => {
    render(<EventCard event={sampleEvent()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Book' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close booking' }));

    expect(screen.queryByText('Choose tickets')).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe('confirming a booking', () => {
  it('sends the chosen number of tickets to the book endpoint', async () => {
    api.post.mockResolvedValue({ data: {} });
    render(<EventCard event={sampleEvent()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Book' }));
    await userEvent.click(screen.getByRole('button', { name: 'Increase tickets' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));

    expect(api.post).toHaveBeenCalledWith('/events/ev1/book', { tickets: 2 });
  });

  it('shows the booking result in a popup with a blue Back button', async () => {
    api.post.mockResolvedValue({ data: {} });
    render(<EventCard event={sampleEvent({ seatsAvailable: 12 })} />);

    await userEvent.click(screen.getByRole('button', { name: 'Book' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));

    const popup = await screen.findByRole('dialog');
    expect(within(popup).getByText('Booked 1 ticket')).toBeInTheDocument();
    expect(within(popup).getByRole('button', { name: 'Back' })).toHaveClass('bg-blue-600');
  });

  it('closes the popup when Back is clicked, and the seats left go down', async () => {
    api.post.mockResolvedValue({ data: {} });
    render(<EventCard event={sampleEvent({ seatsAvailable: 12 })} />);

    await userEvent.click(screen.getByRole('button', { name: 'Book' }));
    await userEvent.click(screen.getByRole('button', { name: 'Increase tickets' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Back' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('10 seats left')).toBeInTheDocument();
  });

  it('shows the server message when the booking is refused', async () => {
    api.post.mockRejectedValue({ response: { data: { message: 'Only 1 seat left' } } });
    render(<EventCard event={sampleEvent()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Book' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));

    expect(await screen.findByText('Only 1 seat left')).toBeInTheDocument();
    expect(screen.getByText('3 seats left')).toBeInTheDocument();
  });
});