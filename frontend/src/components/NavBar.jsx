import { Link, useNavigate } from 'react-router-dom';
import { TOKEN_KEY } from '../api/client';
import { getRole } from '../api/session';

export default function NavBar() {
  const navigate = useNavigate();
  const role = getRole();

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    navigate('/login', { replace: true });
  }

  const linkClass = 'rounded px-3 py-2 text-slate-700 hover:bg-slate-200';

  return (
    <nav className="flex items-center justify-between bg-white shadow px-4 py-3">
      <div className="flex items-center gap-2">
        <Link to="/" className={linkClass}>Home</Link>
        <Link to="/my-bookings" className={linkClass}>My Bookings</Link>
        <Link to="/history" className={linkClass}>History</Link>
        {role === 'admin' && <Link to="/admin" className={linkClass}>Admin</Link>}
      </div>
      <button
        type="button"
        onClick={logout}
        className="rounded bg-black border text-white px-3 py-2 font-semibold hover:bg-gray-400 cursor-pointer"
      >
        Logout
      </button>
    </nav>
  );
}