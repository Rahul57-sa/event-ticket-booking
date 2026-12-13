import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const { data } = await api.post('/auth/reset-password', { email, password });
      setMessage(data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not reset password. Try again.');
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm bg-white p-8 rounded-xl shadow space-y-4">
        <h1 className="text-2xl font-bold text-slate-800">Reset password</h1>

        {message && <p role="status" className="text-sm text-green-700">{message}</p>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        {message ? (
          <Link to="/login" className="block w-full rounded bg-blue-600 py-2 text-center font-semibold text-white hover:bg-blue-700">
            Log in
          </Link>
        ) : (
          <>
            <div>
              <label htmlFor="reset-email" className="block text-sm font-medium text-slate-700">Email</label>
              <input
                id="reset-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="new-password" className="block text-sm font-medium text-slate-700">New password</label>
              <input
                id="new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
              />
            </div>
            <button type="submit" className="w-full rounded bg-blue-600 py-2 font-semibold text-white hover:bg-blue-700">
              Set new password
            </button>
          </>
        )}

        <p className="text-center text-sm text-slate-600">
          Remembered it? <Link to="/login" className="text-blue-600 underline">Back to login</Link>
        </p>
      </form>
    </main>
  );
}