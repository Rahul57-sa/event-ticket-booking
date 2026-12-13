import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { TOKEN_KEY } from '../api/client';
import { saveUserName } from '../api/session';

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.post('/auth/login', { email, password });
      localStorage.setItem(TOKEN_KEY, data.token);
      saveUserName(data.user?.name);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not log in. Try again.');
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm bg-white p-8 rounded-xl shadow space-y-4">
        <h1 className="text-2xl font-bold text-slate-800">Welcome back</h1>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">Email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-slate-700">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          />
          <div className="mt-1 text-right">
            <Link to="/forgot-password" className="text-sm text-blue-600 underline">Forgot password?</Link>
          </div>
        </div>
        <button type="submit" className="w-full rounded bg-blue-600 py-2 font-semibold text-white hover:bg-blue-700">
          Log in
        </button>
        <p className="text-center text-sm text-slate-600">
          No account? <Link to="/register" className="text-blue-600 underline">Register</Link>
        </p>
      </form>
    </main>
  );
}