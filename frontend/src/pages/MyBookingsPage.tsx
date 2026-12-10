import { Calendar, MapPin, Ticket } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, ApiError } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { BookingItem } from '../types';

export function MyBookingsPage() {
  const { token } = useAuth();
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [bookingToCancel, setBookingToCancel] = useState<BookingItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadBookings = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getMyBookings(token);
      setBookings(data.bookings);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleConfirmCancel = async () => {
    if (!token || !bookingToCancel) return;
    setCancelling(true);
    setError(null);
    try {
      await apiClient.cancelBooking(token, bookingToCancel.id);
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingToCancel.id ? { ...b, status: 'cancelled' } : b))
      );
      setStatusMessage(
        `Booking for "${bookingToCancel.eventName}" has been cancelled and ${bookingToCancel.tickets} seat(s) returned.`
      );
      setBookingToCancel(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to cancel booking');
      setBookingToCancel(null);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-white">My Bookings</h1>
        <p className="mt-1 text-sm text-slate-400">
          Review your confirmed tickets and cancel upcoming reservations before the event begins.
        </p>
      </div>

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300"
        >
          {statusMessage}
        </div>
      )}

      {error && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-500" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-white">No bookings yet</h2>
          <p className="mt-1 text-sm text-slate-400">
            Explore upcoming events and reserve your first tickets.
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const eventStarted = new Date(booking.eventDateTime) <= new Date();
            const canCancel = booking.status === 'confirmed' && !eventStarted;

            return (
              <article
                key={booking.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ${
                        booking.status === 'confirmed'
                          ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                          : 'bg-slate-700/40 text-slate-400 ring-slate-600/40'
                      }`}
                    >
                      {booking.status}
                    </span>
                    <span className="font-mono text-xs text-slate-400">{booking.eventCode}</span>
                  </div>

                  <h2 className="text-xl font-bold text-white">{booking.eventName}</h2>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      {booking.venue}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      {new Date(booking.eventDateTime).toLocaleString()}
                    </span>
                  </div>

                  <p className="text-xs text-slate-400">
                    Booked on {new Date(booking.bookedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-col items-start gap-3 sm:items-end">
                  <div className="sm:text-right">
                    <p className="text-sm text-slate-300">
                      {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}
                    </p>
                    <p className="text-xl font-bold text-white">
                      ${booking.totalPrice.toFixed(2)}
                    </p>
                  </div>

                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => setBookingToCancel(booking)}
                      className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/20"
                    >
                      Cancel Booking
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={bookingToCancel !== null}
        title="Cancel this booking?"
        description={
          bookingToCancel
            ? `Are you sure you want to cancel your ${bookingToCancel.tickets} ticket(s) for "${bookingToCancel.eventName}"? Seats will be released immediately.`
            : ''
        }
        confirmLabel="Yes, Cancel Booking"
        isSubmitting={cancelling}
        onCancel={() => setBookingToCancel(null)}
        onConfirm={handleConfirmCancel}
      />
    </main>
  );
}
