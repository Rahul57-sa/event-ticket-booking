import { useState } from 'react';
import api from '../api/client';

const STATUS_STYLES = {
  upcoming: {
    label: 'Upcoming',
    badge: 'bg-green-100 border-green-500 text-green-700',
    dot: 'bg-green-500',
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-red-100 border-red-500 text-red-700',
    dot: 'bg-red-500',
  },
  completed: {
    label: 'Completed',
    badge: 'bg-gray-200 border-gray-500 text-gray-700',
    dot: 'bg-gray-500',
  },
};

export default function EventCard({ event }) {
  const [seats, setSeats] = useState(event.seatsAvailable);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tickets, setTickets] = useState(1);
  const [pickerError, setPickerError] = useState('');
  const [booked, setBooked] = useState('');

  const style = STATUS_STYLES[event.status] || STATUS_STYLES.upcoming;
  const hasStarted = new Date(event.date) <= new Date();
  const canBook = seats > 0 && !hasStarted && event.status === 'upcoming';
  const date = new Date(event.date).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  function openPicker() {
    setPickerError('');
    setTickets(1);
    setPickerOpen(true);
  }

  function closePicker() {
    setPickerOpen(false);
    setPickerError('');
  }

  function changeTickets(delta) {
    setTickets((current) => Math.min(seats, Math.max(1, current + delta)));
  }

  async function confirmBooking() {
    setPickerError('');
    const count = tickets;
    try {
      await api.post(`/events/${event.id}/book`, { tickets: count });
      setSeats((current) => current - count);
      setBooked(`Booked ${count} ${count === 1 ? 'ticket' : 'tickets'}`);
      setPickerOpen(false);
    } catch (err) {
      setPickerError(err.response?.data?.message || 'Could not book. Try again.');
    }
  }

  return (
    <article className="relative bg-white rounded-xl shadow p-5 pt-14 flex flex-col gap-2 transition-transform duration-300 hover:-translate-y-1 hover:shadow-lg">
      <span
        data-testid="status-badge"
        className={`absolute top-3 left-3 flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${style.badge}`}
      >
        <span className={`h-2 w-2 rounded-full ${style.dot}`} />
        {style.label}
      </span>

      {pickerOpen && (
        <div
          data-testid="picker"
          className="rounded-lg border border-green-500 bg-green-50 p-4 space-y-3 animate-[fadeIn_0.3s_ease-out]"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-green-700">Choose tickets</h3>
            <button
              type="button"
              aria-label="Close booking"
              onClick={closePicker}
              className="text-slate-600 hover:text-slate-900 px-2"
            >
              ✕
            </button>
          </div>

          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              aria-label="Decrease tickets"
              onClick={() => changeTickets(-1)}
              disabled={tickets <= 1}
              className="h-10 w-10 rounded-full bg-white border border-green-600 text-xl font-bold text-green-700 hover:bg-green-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              −
            </button>
            <span
              data-testid="ticket-count"
              className="min-w-[3rem] text-center text-2xl font-bold text-slate-800"
            >
              {tickets}
            </span>
            <button
              type="button"
              aria-label="Increase tickets"
              onClick={() => changeTickets(1)}
              disabled={tickets >= seats}
              className="h-10 w-10 rounded-full bg-white border border-green-600 text-xl font-bold text-green-700 hover:bg-green-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              +
            </button>
          </div>

          {pickerError && <p role="alert" className="text-sm text-red-600">{pickerError}</p>}
          <button
            type="button"
            onClick={confirmBooking}
            className="w-full rounded bg-green-600 py-2 font-semibold text-white hover:bg-green-700"
          >
            Confirm booking
          </button>
        </div>
      )}

      <h2 className="text-lg font-bold text-slate-800">{event.name}</h2>
      <p className="text-sm text-slate-600">{event.venue}</p>
      <p className="text-sm text-slate-600">{date}</p>

      <div className="mt-auto flex items-center justify-between pt-3">
        <span className="text-xl font-bold text-blue-700">₹{event.price}</span>
        {seats > 0 ? (
          <span className="text-sm text-slate-700">{seats} seats left</span>
        ) : (
          <span className="text-sm font-semibold text-red-600">Sold out</span>
        )}
      </div>

      <button
        type="button"
        onClick={openPicker}
        disabled={!canBook}
        className="rounded bg-blue-600 py-2 font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed"
      >
        Book
      </button>

      {booked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Booking confirmed"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl text-center space-y-4 animate-[fadeIn_0.3s_ease-out]">
            <p className="text-lg font-semibold text-slate-800">{booked}</p>
            <button
              type="button"
              onClick={() => setBooked('')}
              className=" w-full rounded bg-blue-600 py-2 font-semibold text-white hover:bg-blue-700 "
            >
              Back
            </button>
          </div>
        </div>
      )}
    </article>
  );
}