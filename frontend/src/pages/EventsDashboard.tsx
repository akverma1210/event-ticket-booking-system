import { Calendar, MapPin, Search, Sparkles, Ticket, X } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { BookingDialog } from '../components/BookingDialog';
import { useAuth } from '../context/AuthContext';
import { EventItem, EventSearchParams } from '../types';

const CATEGORY_COLORS: Record<string, string> = {
  concert: 'bg-fuchsia-500/15 text-fuchsia-300 ring-fuchsia-500/30',
  conference: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  sports: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  theatre: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
};

const EMPTY_FILTERS: EventSearchParams = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

export function EventsDashboard() {
  const { token } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filters, setFilters] = useState<EventSearchParams>(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [isBooking, setIsBooking] = useState(false);

  const loadUpcoming = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getEvents(token);
      setEvents(data.events);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load upcoming events');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadUpcoming();
  }, [loadUpcoming]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      const hasAnyFilter = Object.values(filters).some((v) => String(v ?? '').trim() !== '');
      const data = hasAnyFilter
        ? await apiClient.searchEvents(token, filters)
        : await apiClient.getEvents(token);
      setEvents(data.events);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFilters(EMPTY_FILTERS);
    setStatusMessage(null);
    loadUpcoming();
  };

  const handleConfirmBooking = async (eventId: number, tickets: number) => {
    if (!token) return;
    setIsBooking(true);
    setBookingError(null);
    try {
      const res = await apiClient.bookTickets(token, eventId, tickets);
      setEvents((prev) =>
        prev.map((evt) =>
          evt.id === eventId
            ? { ...evt, seatsAvailable: Math.max(0, evt.seatsAvailable - tickets) }
            : evt
        )
      );
      setStatusMessage(
        `Confirmed ${res.booking.tickets} ticket(s) — Total $${res.booking.totalPrice.toFixed(2)}.`
      );
      setSelectedEvent(null);
    } catch (err) {
      setBookingError(err instanceof ApiError ? err.message : 'Unable to complete booking');
    } finally {
      setIsBooking(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <section className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-400">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Live Experiences
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">Upcoming Events</h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse upcoming shows, filter by venue, category, date, or budget, and reserve seats instantly.
          </p>
        </div>
      </section>

      <search className="mb-8 block rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-lg">
        <form onSubmit={handleSearch} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="search-name" className="block text-xs font-medium text-slate-300">
              Event Name
            </label>
            <input
              id="search-name"
              name="name"
              type="search"
              spellCheck={false}
              value={filters.name}
              onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Summit, Jazz..."
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="search-venue" className="block text-xs font-medium text-slate-300">
              Venue
            </label>
            <input
              id="search-venue"
              name="venue"
              type="search"
              spellCheck={false}
              value={filters.venue}
              onChange={(e) => setFilters((f) => ({ ...f, venue: e.target.value }))}
              placeholder="City or Hall"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="search-category" className="block text-xs font-medium text-slate-300">
              Category
            </label>
            <select
              id="search-category"
              name="category"
              value={filters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="">All Categories</option>
              <option value="concert">Concert</option>
              <option value="conference">Conference</option>
              <option value="sports">Sports</option>
              <option value="theatre">Theatre</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="search-min-price" className="block text-xs font-medium text-slate-300">
                Min Price ($)
              </label>
              <input
                id="search-min-price"
                name="minPrice"
                type="number"
                min={0}
                step="0.01"
                value={filters.minPrice}
                onChange={(e) => setFilters((f) => ({ ...f, minPrice: e.target.value }))}
                placeholder="0"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="search-max-price" className="block text-xs font-medium text-slate-300">
                Max Price ($)
              </label>
              <input
                id="search-max-price"
                name="maxPrice"
                type="number"
                min={0}
                step="0.01"
                value={filters.maxPrice}
                onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value }))}
                placeholder="500"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="search-start-date" className="block text-xs font-medium text-slate-300">
              From Date
            </label>
            <input
              id="search-start-date"
              name="startDate"
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="search-end-date" className="block text-xs font-medium text-slate-300">
              To Date
            </label>
            <input
              id="search-end-date"
              name="endDate"
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-end gap-2 sm:col-span-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Filter Events
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Reset
            </button>
          </div>
        </form>
      </search>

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
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-64 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-500" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-white">No matching events found</h2>
          <p className="mt-1 text-sm text-slate-400">
            Try clearing your filters or check back later for newly announced events.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {events.map((evt) => {
            const hasStarted = new Date(evt.dateTime) <= new Date();
            const isSoldOut = evt.seatsAvailable <= 0;
            const disabled = hasStarted || isSoldOut;
            const badgeClass =
              CATEGORY_COLORS[evt.category.toLowerCase()] ??
              'bg-indigo-500/15 text-indigo-300 ring-indigo-500/30';

            return (
              <article
                key={evt.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-lg transition hover:border-slate-700"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ${badgeClass}`}
                    >
                      {evt.category}
                    </span>
                    <span className="font-mono text-xs text-slate-400">{evt.eventCode}</span>
                  </div>

                  <h2 className="mt-3 text-xl font-bold text-white">{evt.name}</h2>

                  <dl className="mt-4 space-y-2 text-sm text-slate-300">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      <dd>{evt.venue}</dd>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      <dd>{new Date(evt.dateTime).toLocaleString()}</dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-6 border-t border-slate-800 pt-4">
                  <div className="mb-4 flex items-baseline justify-between">
                    <div>
                      <span className="text-2xl font-bold text-white">
                        ${evt.ticketPrice.toFixed(2)}
                      </span>
                      <span className="text-xs text-slate-400"> / ticket</span>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        isSoldOut
                          ? 'text-rose-400'
                          : evt.seatsAvailable <= 15
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                      }`}
                    >
                      {isSoldOut ? 'Sold out' : `${evt.seatsAvailable} seats left`}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setBookingError(null);
                      setSelectedEvent(evt);
                    }}
                    className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    {hasStarted ? 'Event Started' : isSoldOut ? 'Sold Out' : 'Book Tickets'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <BookingDialog
        event={selectedEvent}
        isSubmitting={isBooking}
        errorMessage={bookingError}
        onClose={() => setSelectedEvent(null)}
        onConfirm={handleConfirmBooking}
      />
    </main>
  );
}
