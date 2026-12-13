import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import api from '../api/client';
import LoginPage from './LoginPage';

vi.mock('../api/client', () => ({
  default: { post: vi.fn() },
  TOKEN_KEY: 'ticketToken',
}));

function renderAt(path = '/login') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<h1>Register page</h1>} />
        <Route path="/forgot-password" element={<h1>Forgot password page</h1>} />
        <Route path="/" element={<h1>Home page</h1>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe('Login page', () => {
  it('shows email, password fields and a register link', () => {
    renderAt();

    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /register/i })).toBeInTheDocument();
  });

  it('opens the register page when the register link is clicked', async () => {
    renderAt();

    await userEvent.click(screen.getByRole('link', { name: /register/i }));

    expect(screen.getByText('Register page')).toBeInTheDocument();
  });

  it('shows a Forgot password link that opens the reset page', () => {
    renderAt();

    expect(screen.getByRole('link', { name: /forgot password/i })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
  });

  it('logs in, saves the token and opens the home page', async () => {
    api.post.mockResolvedValue({ data: { token: 'abc.def.ghi', user: { role: 'user' } } });
    renderAt();

    await userEvent.type(screen.getByLabelText(/email/i), 'ann@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'Secret123');
    await userEvent.click(screen.getByRole('button', { name: /log in|login/i }));

    expect(api.post).toHaveBeenCalledWith('/auth/login', {
      email: 'ann@example.com',
      password: 'Secret123',
    });
    expect(await screen.findByText('Home page')).toBeInTheDocument();
    expect(localStorage.getItem('ticketToken')).toBe('abc.def.ghi');
  });

  it('saves the user name for the greeting', async () => {
    api.post.mockResolvedValue({
      data: { token: 'abc.def.ghi', user: { name: 'Ann', role: 'user' } },
    });
    renderAt();

    await userEvent.type(screen.getByLabelText(/email/i), 'ann@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'Secret123');
    await userEvent.click(screen.getByRole('button', { name: /log in|login/i }));

    expect(await screen.findByText('Home page')).toBeInTheDocument();
    expect(localStorage.getItem('ticketUserName')).toBe('Ann');
  });

  it('shows the error message and saves no token on a wrong password', async () => {
    api.post.mockRejectedValue({
      response: { status: 401, data: { message: 'Invalid email or password' } },
    });
    renderAt();

    await userEvent.type(screen.getByLabelText(/email/i), 'ann@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: /log in|login/i }));

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
    expect(localStorage.getItem('ticketToken')).toBeNull();
  });
});