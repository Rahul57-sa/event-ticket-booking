import { useEffect, useState } from 'react';
import api from '../api/client';
import { getRole } from '../api/session';

const ADMIN_TABS = [
  { id: 'changes', label: 'Admin changes', url: '/history', key: 'entries' },
  { id: 'bookings', label: 'My bookings', url: '/bookings/me', key: 'bookings' },
];

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function errorText(err) {
  return err.response?.data?.message || 'Could not load history.';
}

function renderItem(item, isAdminChanges) {
  if (isAdminChanges) {
    return (
      <>
        <p className="font-semibold text-slate-800">{item.message || ''}</p>
        <p className="text-sm text-slate-600">{item.adminName || 'Admin'} · {formatDate(item.createdAt)}</p>
      </>
    );
  }
  const event = item.event || {};
  return (
    <>
      <p className="font-semibold text-slate-800">{event.name || 'Deleted event'}</p>
      <p className="text-sm text-slate-600">
        {item.tickets} tickets · Total ₹{item.totalPrice} · {formatDate(item.bookedAt)} · {item.status}
      </p>
    </>
  );
}

export default function HistoryPage() {
  const isAdmin = getRole() === 'admin';
  const [tabId, setTabId] = useState('changes');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const source = isAdmin
    ? ADMIN_TABS.find((tab) => tab.id === tabId) || ADMIN_TABS[0]
    : { id: 'bookings', url: '/bookings/me', key: 'bookings' };

  useEffect(() => {
    let ignore = false;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get(source.url);
        const list = data?.[source.key];
        if (!ignore) setItems(Array.isArray(list) ? list.filter(Boolean) : []);
      } catch (err) {
        if (!ignore) {
          setItems([]);
          setError(errorText(err));
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, [source.url, source.key]);

  return (
    <main className="min-h-screen bg-slate-100 p-6 space-y-6">
      <h1 className="text-3xl font-bold text-slate-800">
        {isAdmin ? 'History' : 'My booking history'}
      </h1>

      {isAdmin && (
        <div className="flex gap-2">
          {ADMIN_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={tab.id === tabId}
              onClick={() => setTabId(tab.id)}
              className={`rounded px-4 py-2 font-semibold ${
                tab.id === tabId ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 shadow'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {error && <p role="alert" className="text-red-600">{error}</p>}
      {loading && <p className="text-slate-600">Loading...</p>}
      {!loading && !error && items.length === 0 && (
        <p className="text-slate-600">Nothing here yet</p>
      )}

      <ul className="space-y-3">
        {!loading &&
          items.map((item, index) => (
            <li key={item.id || index} className="bg-white rounded-xl shadow p-4">
              {renderItem(item, isAdmin && tabId === 'changes')}
            </li>
          ))}
      </ul>
    </main>
  );
}