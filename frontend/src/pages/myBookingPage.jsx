import { useEffect, useState } from 'react';
import api from '../api/client';

const STATUS_STYLES = {
  confirmed: 'bg-green-100 border-green-500 text-green-700',
  cancelled: 'bg-red-100 border-red-500 text-red-700',
};

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function errorText(err) {
  return err.response?.data?.message || 'Something went wrong. Try again.';
}

function BookingCard({ booking, onCancelled }) {
  const [askingConfirm, setAskingConfirm] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(booking.status);
  const [canCancel, setCanCancel] = useState(booking.canCancel);

  const event = booking.event || {};

  async function confirmCancel() {
    setError('');
    try {
      const { data } = await api.post(`/bookings/${booking.id}/cancel`);
      setStatus(data?.booking?.status || 'cancelled');
      setCanCancel(false);
      setAskingConfirm(false);
      onCancelled?.();
    } catch (err) {
      setError(errorText(err));
      setAskingConfirm(false);
    }
  }

  return (
    <article className="bg-white rounded-xl shadow p-5 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-800">{event.name || 'Deleted event'}</h2>
        <span
          data-testid="booking-status"
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_STYLES[status] || ''}`}
        >
          {status}
        </span>
      </div>

      <p className="text-sm text-slate-600">
        {event.eventCode} · {event.venue} · {formatDate(event.date)}
      </p>
      <p className="text-sm text-slate-600">
        {booking.tickets} tickets · ₹{booking.pricePerTicket} each · Total ₹{booking.totalPrice}
      </p>
      <p className="text-sm text-slate-600">Booked on {formatDate(booking.bookedAt)}</p>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {canCancel && !askingConfirm && (
        <button
          type="button"
          onClick={() => setAskingConfirm(true)}
          className="rounded bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
        >
          Cancel
        </button>
      )}

      {canCancel && askingConfirm && (
        <div className="rounded border border-red-300 bg-red-50 p-3 space-y-2">
          <p className="text-sm font-semibold text-slate-800">Cancel this booking?</p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={confirmCancel}
              className="rounded bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => setAskingConfirm(false)}
              className="rounded bg-slate-300 px-4 py-2 font-semibold text-slate-800 hover:bg-slate-400"
            >
              No
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const { data } = await api.get('/bookings/me');
        if (!ignore) setBookings(Array.isArray(data?.bookings) ? data.bookings : []);
      } catch (err) {
        if (!ignore) setError(errorText(err));
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-100 p-6 space-y-6">
      <h1 className="text-3xl font-bold text-slate-800">My Bookings</h1>

      {error && <p role="alert" className="text-red-600">{error}</p>}
      {loading && <p className="text-slate-600">Loading...</p>}
      {!loading && !error && bookings.length === 0 && (
        <p className="text-slate-600">No bookings yet</p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {bookings.map((booking) => (
          <BookingCard key={booking.id} booking={booking} />
        ))}
      </div>
    </main>
  );
}