import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

vi.mock('./api/client', () => ({
  default: { post: vi.fn(), get: vi.fn() },
  TOKEN_KEY: 'ticketToken',
}));

beforeEach(() => {
  localStorage.clear();
});

describe('App start', () => {
  it('shows the login page first when nobody is logged in', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
  });

  it('shows the home page when a token is already saved', () => {
    localStorage.setItem('ticketToken', 'abc.def.ghi');
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
  });
});