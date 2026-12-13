import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import api from '../api/client';
import ForgotPasswordPage from './ForgotPasswordPage';

vi.mock('../api/client', () => ({
  default: { post: vi.fn() },
  TOKEN_KEY: 'ticketToken',
}));

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/forgot-password']}>
      <Routes>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/login" element={<h1>Login page</h1>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Forgot password page', () => {
  it('asks for email and new password', () => {
    renderPage();

    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/new password/i)).toBeInTheDocument();
  });

  it('sends the email and new password to the server', async () => {
    api.post.mockResolvedValue({ data: { message: 'Password updated. You can log in now.' } });
    renderPage();

    await userEvent.type(screen.getByLabelText(/email/i), 'ann@example.com');
    await userEvent.type(screen.getByLabelText(/new password/i), 'NewSecret1');
    await userEvent.click(screen.getByRole('button', { name: /set new password/i }));

    expect(api.post).toHaveBeenCalledWith('/auth/reset-password', {
      email: 'ann@example.com',
      password: 'NewSecret1',
    });
  });

  it('shows the success message and a link back to login', async () => {
    api.post.mockResolvedValue({ data: { message: 'Password updated. You can log in now.' } });
    renderPage();

    await userEvent.type(screen.getByLabelText(/email/i), 'ann@example.com');
    await userEvent.type(screen.getByLabelText(/new password/i), 'NewSecret1');
    await userEvent.click(screen.getByRole('button', { name: /set new password/i }));

    expect(await screen.findByText('Password updated. You can log in now.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /log in/i })).toHaveAttribute('href', '/login');
  });

  it('shows the server message when the email is not found', async () => {
    api.post.mockRejectedValue({ response: { data: { message: 'No account found with this email' } } });
    renderPage();

    await userEvent.type(screen.getByLabelText(/email/i), 'nobody@example.com');
    await userEvent.type(screen.getByLabelText(/new password/i), 'NewSecret1');
    await userEvent.click(screen.getByRole('button', { name: /set new password/i }));

    expect(await screen.findByText('No account found with this email')).toBeInTheDocument();
  });
});