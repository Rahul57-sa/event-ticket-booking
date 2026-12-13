import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import NavBar from './NavBar';

// Builds a token whose payload holds the given role (the browser only reads it).
function fakeToken(role) {
    return `x.${btoa(JSON.stringify({ role }))}.y`;
}

function renderNav(path = '/') {
    render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/" element={<NavBar />} />
                <Route path="/admin" element={<h1>Admin page</h1>} />
                <Route path="/login" element={<h1>Login page</h1>} />
            </Routes>
        </MemoryRouter>
    );
}

beforeEach(() => {
    localStorage.clear();
});

describe('NavBar', () => {
    it('puts the Logout button at the right end of the bar', () => {
        localStorage.setItem('ticketToken', fakeToken('user'));
        renderNav();
        expect(screen.getByRole('navigation').lastElementChild).toHaveTextContent('Logout');
    });

    it('shows a History link to every user', () => {
        localStorage.setItem('ticketToken', fakeToken('user'));
        renderNav();

        expect(screen.getByRole('link', { name: 'History' })).toHaveAttribute('href', '/history');
    });

    it('removes the token and opens the login page when Logout is clicked', async () => {
        localStorage.setItem('ticketToken', fakeToken('user'));
        renderNav();

        await userEvent.click(screen.getByRole('button', { name: 'Logout' }));

        expect(localStorage.getItem('ticketToken')).toBeNull();
        expect(screen.getByText('Login page')).toBeInTheDocument();
    });

    it('shows a Home link', () => {
        localStorage.setItem('ticketToken', fakeToken('user'));
        renderNav();

        expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    });

    it('shows the Admin link to an admin', () => {
        localStorage.setItem('ticketToken', fakeToken('admin'));
        renderNav();

        expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    });

    it('hides the Admin link from a normal user', () => {
        localStorage.setItem('ticketToken', fakeToken('user'));
        renderNav();

        expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    });

    it('opens the admin page when the Admin link is clicked', async () => {
        localStorage.setItem('ticketToken', fakeToken('admin'));
        renderNav();

        await userEvent.click(screen.getByRole('link', { name: 'Admin' }));

        expect(screen.getByText('Admin page')).toBeInTheDocument();
    });
});