import { Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import HomePage from './pages/HomePage';
import AdminPage from './pages/AdminPage';
import HistoryPage from './pages/HistoryPage';
import MyBookingsPage from './pages/myBookingPage';
import NavBar from './components/NavBar';
import Footer from './components/Footer';
import { TOKEN_KEY } from './api/client';
import { getRole } from './api/session';

function ProtectedRoute({ adminOnly = false, children }) {
  if (!localStorage.getItem(TOKEN_KEY)) {
    return <Navigate to="/login" replace />;
  }
  if (adminOnly && getRole() !== 'admin') {
    return <Navigate to="/" replace />;
  }
  return (
    <>
      <NavBar />
      {children}
    </>
  );
}

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex-1">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
          <Route path="/history" element={<ProtectedRoute><HistoryPage /></ProtectedRoute>} />
          <Route path="/my-bookings" element={<ProtectedRoute><MyBookingsPage /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute adminOnly><AdminPage /></ProtectedRoute>} />
        </Routes>
      </div>
      <Footer />
    </div>
  );
}