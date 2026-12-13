import { useEffect, useState } from 'react';
import api from '../api/client';
import { getName } from '../api/session';
import EventCard from '../components/EventCard';
import SearchBar from '../components/SearchBar';

export default function HomePage() {
  const name = getName();
  const [events, setEvents] = useState([]);
  const [filters, setFilters] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;

    async function loadEvents() {
      setLoading(true);
      setError('');
      try {
        const response = await api.get('/events/search', { params: filters });
        if (!ignore) setEvents(response.data.events);
      } catch (err) {
        if (!ignore) setError(err.response?.data?.message || 'Could not load events.');
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadEvents();
    return () => {
      ignore = true;
    };
  }, [filters]);

  return (
    <main className="min-h-screen bg-slate-100 p-6 space-y-6">
      <h1 className="text-3xl font-bold text-slate-800">
        {name ? `Welcome, ${name}` : 'Welcome'}
      </h1>

      <SearchBar onSearch={setFilters} />

      {error && <p role="alert" className="text-red-600">{error}</p>}
      {loading && <p className="text-slate-600">Loading events...</p>}

      {!loading && !error && events.length === 0 && (
        <p className="text-slate-600">No upcoming events</p>
      )}

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {events.map((event) => (
          <EventCard key={event.id} event={event} />
        ))}
      </div>
    </main>
  );
}