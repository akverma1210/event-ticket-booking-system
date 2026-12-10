import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';

const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Event Ticket Booking Frontend', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('allows user sign-in and displays upcoming events with disabled states for sold-out and past events', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/login')) {
        return mockJsonResponse({
          token: 'fake-jwt-token',
          user: { id: 2, name: 'Alice', email: 'alice@example.com', role: 'user' },
        });
      }
      if (url.endsWith('/api/events')) {
        return mockJsonResponse({
          events: [
            {
              id: 1,
              eventCode: 'CONF-101',
              name: 'Craftsmanship Conf',
              venue: 'Pune Hall',
              category: 'conference',
              dateTime: futureDate,
              ticketPrice: 50,
              seatsAvailable: 10,
            },
            {
              id: 2,
              eventCode: 'SOLD-102',
              name: 'Sold Out Show',
              venue: 'City Arena',
              category: 'concert',
              dateTime: futureDate,
              ticketPrice: 80,
              seatsAvailable: 0,
            },
            {
              id: 3,
              eventCode: 'PAST-103',
              name: 'Started Event',
              venue: 'Old Theatre',
              category: 'theatre',
              dateTime: pastDate,
              ticketPrice: 30,
              seatsAvailable: 15,
            },
          ],
        });
      }
      return mockJsonResponse({ error: 'Not found' }, 404);
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Craftsmanship Conf')).toBeInTheDocument();
    });

    expect(screen.getByText('Sold Out Show')).toBeInTheDocument();
    expect(screen.getByText('Started Event')).toBeInTheDocument();

    const bookButtons = screen.getAllByRole('button', { name: /book|sold out|started/i });
    expect(bookButtons[0]).toBeEnabled();
    expect(bookButtons[1]).toBeDisabled();
    expect(bookButtons[2]).toBeDisabled();
    expect(fetchMock).toHaveBeenCalled();
  });

  it('books tickets through the booking modal and updates remaining seats', async () => {
    const user = userEvent.setup();
    localStorage.setItem('auth_token', 'fake-jwt-token');
    localStorage.setItem(
      'auth_user',
      JSON.stringify({ id: 2, name: 'Alice', email: 'alice@example.com', role: 'user' })
    );

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/events')) {
        return mockJsonResponse({
          events: [
            {
              id: 1,
              eventCode: 'CONF-101',
              name: 'Craftsmanship Conf',
              venue: 'Pune Hall',
              category: 'conference',
              dateTime: futureDate,
              ticketPrice: 50,
              seatsAvailable: 10,
            },
          ],
        });
      }
      if (url.endsWith('/api/events/1/book') && init?.method === 'POST') {
        return mockJsonResponse(
          {
            booking: {
              id: 77,
              userId: 2,
              eventId: 1,
              tickets: 2,
              totalPrice: 100,
              bookedAt: new Date().toISOString(),
              status: 'confirmed',
            },
          },
          201
        );
      }
      return mockJsonResponse({ error: 'Not found' }, 404);
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Craftsmanship Conf')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /book tickets/i }));

    const qtyInput = screen.getByLabelText(/number of tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '2');

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    await waitFor(() => {
      expect(screen.getByText(/8 seats left/i)).toBeInTheDocument();
    });
  });

  it('lists My Bookings and allows cancelling an upcoming confirmed booking', async () => {
    const user = userEvent.setup();
    localStorage.setItem('auth_token', 'fake-jwt-token');
    localStorage.setItem(
      'auth_user',
      JSON.stringify({ id: 2, name: 'Alice', email: 'alice@example.com', role: 'user' })
    );

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/bookings/me')) {
        return mockJsonResponse({
          bookings: [
            {
              id: 10,
              userId: 2,
              eventId: 1,
              tickets: 2,
              totalPrice: 100,
              bookedAt: new Date().toISOString(),
              status: 'confirmed',
              eventCode: 'CONF-101',
              eventName: 'Craftsmanship Conf',
              venue: 'Pune Hall',
              category: 'conference',
              eventDateTime: futureDate,
              ticketPrice: 50,
            },
          ],
        });
      }
      if (url.endsWith('/api/bookings/10/cancel') && init?.method === 'POST') {
        return mockJsonResponse({
          booking: {
            id: 10,
            userId: 2,
            eventId: 1,
            tickets: 2,
            totalPrice: 100,
            bookedAt: new Date().toISOString(),
            status: 'cancelled',
          },
        });
      }
      return mockJsonResponse({ error: 'Not found' }, 404);
    });

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Craftsmanship Conf')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /cancel booking/i }));
    await user.click(screen.getByRole('button', { name: /yes, cancel booking/i }));

    await waitFor(() => {
      expect(screen.getByText(/^cancelled$/i)).toBeInTheDocument();
    });
  });

  it('shows Admin Console for admin users to create events and add seats', async () => {
    const user = userEvent.setup();
    localStorage.setItem('auth_token', 'admin-jwt');
    localStorage.setItem(
      'auth_user',
      JSON.stringify({ id: 1, name: 'Admin', email: 'admin@eventbook.com', role: 'admin' })
    );

    const eventsList = [
      {
        id: 1,
        eventCode: 'CONF-101',
        name: 'Craftsmanship Conf',
        venue: 'Pune Hall',
        category: 'conference',
        dateTime: futureDate,
        ticketPrice: 50,
        seatsAvailable: 10,
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/events?includePast=true')) {
        return mockJsonResponse({ events: eventsList });
      }
      if (url.endsWith('/api/events/1/add-seats') && init?.method === 'POST') {
        eventsList[0] = { ...eventsList[0], seatsAvailable: 60 };
        return mockJsonResponse({ event: eventsList[0] });
      }
      return mockJsonResponse({ events: eventsList });
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Craftsmanship Conf')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /add seats/i }));
    const seatsInput = screen.getByLabelText(/seats to add/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, '50');
    await user.click(screen.getByRole('button', { name: /confirm add seats/i }));

    await waitFor(() => {
      expect(screen.getByText('60')).toBeInTheDocument();
    });
  });
});
