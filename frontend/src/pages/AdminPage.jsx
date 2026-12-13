import { useCallback, useEffect, useState } from 'react';
import api from '../api/client';

const EMPTY_FORM = { name: '', venue: '', category: 'concert', dateTime: '', price: '', seats: '' };
const inputClass = 'mt-1 w-full rounded border border-slate-300 px-3 py-2 bg-white';
const buttonClass = ' rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700';
const sectionClass = 'bg-white rounded-xl shadow p-5 space-y-4';
import { getName } from '../api/session';

function errorText(err) {
  return err.response?.data?.message || 'Something went wrong. Try again.';
}

function EventSelect({ id, label, events, value, onChange }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">{label}</label>
      <select id={id} aria-label={label} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose an event</option>
        {events.map((event) => (
          <option key={event.id} value={event.id}>
            {event.name} ({event.eventCode})
          </option>
        ))}
      </select>
    </div>
  );
}

function PriceSection({ events, onDone, onError }) {
  const [eventId, setEventId] = useState('');
  const [price, setPrice] = useState('');

  async function savePrice(e) {
    e.preventDefault();
    if (!eventId) {
      onError('Choose an event first');
      return;
    }
    try {
      await api.put(`/events/${eventId}`, { price: Number(price) });
      setPrice('');
      onDone('Price updated');
    } catch (err) {
      onError(errorText(err));
    }
  }

  return (
    <section className={sectionClass}>
      <h2 className="text-xl font-bold text-slate-800">Change price</h2>
      <form onSubmit={savePrice} className="grid gap-4 md:grid-cols-3 items-end">
        <EventSelect id="price-event" label="Event for price" events={events} value={eventId} onChange={setEventId} />
        <div>
          <label htmlFor="new-price" className="block text-sm font-medium text-slate-700">New price</label>
          <input id="new-price" type="number" min="0" className={inputClass} value={price}
            onChange={(e) => setPrice(e.target.value)} />
        </div>
        <button type="submit" className={buttonClass}>Save price</button>
      </form>
    </section>
  );
}

function SeatsSection({ events, onDone, onError }) {
  const [eventId, setEventId] = useState('');
  const [seats, setSeats] = useState('');

  async function addSeats(e) {
    e.preventDefault();
    if (!eventId) {
      onError('Choose an event first');
      return;
    }
    try {
      await api.post(`/events/${eventId}/add-seats`, { seats: Number(seats) });
      onDone(`Added ${seats} seats`);
      setSeats('');
    } catch (err) {
      onError(errorText(err));
    }
  }

  return (
    <section className={sectionClass}>
      <h2 className="text-xl font-bold text-slate-800">Add seats</h2>
      <form onSubmit={addSeats} className="grid gap-4 md:grid-cols-3 items-end">
        <EventSelect id="seats-event" label="Event for seats" events={events} value={eventId} onChange={setEventId} />
        <div>
          <label htmlFor="seats-to-add" className="block text-sm font-medium text-slate-700">Seats to add</label>
          <input id="seats-to-add" type="number" min="1" className={inputClass} value={seats}
            onChange={(e) => setSeats(e.target.value)} />
        </div>
        <button type="submit" className={buttonClass}>Add seats</button>
      </form>
    </section>
  );
}

function AdminEventRow({ event, onDone, onError }) {
  async function cancelEvent() {
    if (!window.confirm('Cancel this event?')) return;
    try {
      await api.put(`/events/${event.id}`, { status: 'cancelled' });
      onDone('Event cancelled');
    } catch (err) {
      onError(errorText(err));
    }
  }

  async function deleteEvent() {
    if (!window.confirm('Delete this event?')) return;
    try {
      await api.delete(`/events/${event.id}`);
      onDone('Event deleted');
    } catch (err) {
      onError(errorText(err));
    }
  }

  const date = new Date(event.date).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <article className="bg-white rounded-xl shadow p-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div>
        <h3 className="text-lg font-bold text-slate-800">{event.name}</h3>
        <p className="text-sm text-slate-600">{event.eventCode} · {event.venue} · {date}</p>
        <p className="text-sm text-slate-600">₹{event.price} · {event.seatsAvailable} seats left · {event.status}</p>
      </div>
      <div className="flex gap-3">
        <button type="button" onClick={cancelEvent}
          className="rounded bg-amber-500 px-4 py-2 font-semibold text-white hover:bg-amber-600">
          Cancel event
        </button>
        <button type="button" onClick={deleteEvent}
          className=" rounded bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700">
          Delete event
        </button>
      </div>
    </article>
  );
}

export default function AdminPage() {
  const name = getName();
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadEvents = useCallback(async () => {
    try {
      const { data } = await api.get('/events');
      setEvents(data.events);
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  function showMessage(text) {
    setError('');
    setMessage(text);
    loadEvents();
  }

  function showError(text) {
    setMessage('');
    setError(text);
  }

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function createEvent(e) {
    e.preventDefault();
    try {
      await api.post('/events', {
        name: form.name,
        venue: form.venue,
        category: form.category,
        date: new Date(form.dateTime).toISOString(),
        price: Number(form.price),
        seatsAvailable: Number(form.seats),
      });
      setForm(EMPTY_FORM);
      showMessage('Event created');
    } catch (err) {
      showError(errorText(err));
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 p-6 space-y-8">
      <h1 className="text-3xl font-bold text-slate-800">
        {name ? `Hi, ${name} (Admin)` : 'Admin'}
      </h1>
      {message && (
        <p role="status" className="rounded border border-green-500 bg-green-50 p-3 text-green-700">{message}</p>
      )}
      {error && (
        <p role="alert" className="rounded border border-red-500 bg-red-50 p-3 text-red-700">{error}</p>
      )}

      <form onSubmit={createEvent} className={`${sectionClass} grid gap-4 md:grid-cols-2`}>
        <h2 className="md:col-span-2 text-xl font-bold text-slate-800">New event</h2>
        <div>
          <label htmlFor="new-name" className="block text-sm font-medium text-slate-700">Name</label>
          <input id="new-name" className={inputClass} value={form.name}
            onChange={(e) => setField('name', e.target.value)} />
        </div>
        <div>
          <label htmlFor="new-venue" className="block text-sm font-medium text-slate-700">Venue</label>
          <input id="new-venue" className={inputClass} value={form.venue}
            onChange={(e) => setField('venue', e.target.value)} />
        </div>
        <div>
          <label htmlFor="new-category" className="block text-sm font-medium text-slate-700">Category</label>
          <select id="new-category" className={inputClass} value={form.category}
            onChange={(e) => setField('category', e.target.value)}>
            <option value="concert">Concert</option>
            <option value="conference">Conference</option>
            <option value="sports">Sports</option>
            <option value="theatre">Theatre</option>
          </select>
        </div>
        <div>
          <label htmlFor="new-datetime" className="block text-sm font-medium text-slate-700">Date and time</label>
          <input id="new-datetime" type="datetime-local" className={inputClass} value={form.dateTime}
            onChange={(e) => setField('dateTime', e.target.value)} />
        </div>
        <div>
        <label htmlFor="new-price-create" className="block text-sm font-medium text-slate-700">Price</label>          <input id="new-price-create" type="number" min="0" className={inputClass} value={form.price}
            onChange={(e) => setField('price', e.target.value)} />
        </div>
        <div>
          <label htmlFor="new-seats" className="block text-sm font-medium text-slate-700">Seats</label>
          <input id="new-seats" type="number" min="1" className={inputClass} value={form.seats}
            onChange={(e) => setField('seats', e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <button type="submit" className={buttonClass}>Create event</button>
        </div>
      </form>

      <PriceSection events={events} onDone={showMessage} onError={showError} />
      <SeatsSection events={events} onDone={showMessage} onError={showError} />

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-800">Events</h2>
        {events.length === 0 && <p className="text-slate-600">No events yet</p>}
        {events.map((event) => (
          <AdminEventRow key={event.id} event={event} onDone={showMessage} onError={showError} />
        ))}
      </section>
    </main>
  );
}