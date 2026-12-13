import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import api from '../api/client';
import RegisterPage from './RegisterPage';

vi.mock('../api/client', () => ({
  default: { post: vi.fn() },
  TOKEN_KEY: 'ticketToken',
}));

function renderAt(path = '/register') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<h1>Login page</h1>} />
        <Route path="/" element={<h1>Home page</h1>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe('Register page', () => {
  it('shows name, email and password fields', () => {
    renderAt();

    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
  });

  it('registers, logs in automatically and opens the home page', async () => {
    api.post
      .mockResolvedValueOnce({ data: { user: { name: 'Ann' } } })
      .mockResolvedValueOnce({ data: { token: 'abc.def.ghi', user: { role: 'user' } } });
    renderAt();

    await userEvent.type(screen.getByLabelText(/name/i), 'Ann');
    await userEvent.type(screen.getByLabelText(/email/i), 'ann@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'Secret123');
    await userEvent.click(screen.getByRole('button', { name: /register|sign up/i }));

    expect(api.post).toHaveBeenNthCalledWith(1, '/auth/register', {
      name: 'Ann',
      email: 'ann@example.com',
      password: 'Secret123',
    });
    expect(api.post).toHaveBeenNthCalledWith(2, '/auth/login', {
      email: 'ann@example.com',
      password: 'Secret123',
    });
    expect(await screen.findByText('Home page')).toBeInTheDocument();
    expect(localStorage.getItem('ticketToken')).toBe('abc.def.ghi');
  });

  it('shows the backend message for a duplicate email and stays on the page', async () => {
    api.post.mockRejectedValue({
      response: { status: 409, data: { message: 'Email already registered' } },
    });
    renderAt();

    await userEvent.type(screen.getByLabelText(/name/i), 'Ann');
    await userEvent.type(screen.getByLabelText(/email/i), 'ann@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'Secret123');
    await userEvent.click(screen.getByRole('button', { name: /register|sign up/i }));

    expect(await screen.findByText('Email already registered')).toBeInTheDocument();
    expect(screen.queryByText('Home page')).not.toBeInTheDocument();
    expect(localStorage.getItem('ticketToken')).toBeNull();
  });

  it('shows a login link for users who already have an account', () => {
    renderAt();

    expect(screen.getByRole('link', { name: /log in|login/i })).toBeInTheDocument();
  });
});