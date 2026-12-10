import { Pencil, Plus, PlusCircle, Trash2 } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { EventItem } from '../types';

interface EventFormState {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: string;
}

function toDateTimeLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultFutureDateTimeLocal(): string {
  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  nextWeek.setHours(19, 0, 0, 0);
  return toDateTimeLocal(nextWeek.toISOString());
}

const EMPTY_FORM: EventFormState = {
  eventCode: '',
  name: '',
  venue: '',
  category: 'conference',
  dateTime: defaultFutureDateTimeLocal(),
  ticketPrice: '49.99',
  seatsAvailable: '100',
};

export function AdminPage() {
  const { token } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Create / Edit Event modal state
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formState, setFormState] = useState<EventFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const eventDialogRef = useRef<HTMLDialogElement>(null);
  const eventDialogTitleId = useId();

  // Add seats modal state
  const [seatsTarget, setSeatsTarget] = useState<EventItem | null>(null);
  const [seatsToAdd, setSeatsToAdd] = useState('50');
  const [addingSeats, setAddingSeats] = useState(false);
  const seatsDialogRef = useRef<HTMLDialogElement>(null);
  const seatsDialogTitleId = useId();
  const seatsInputId = useId();

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadEvents = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getEvents(token, true);
      setEvents(data.events);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load events');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    const dialog = eventDialogRef.current;
    if (!dialog) return;
    if (formOpen && !dialog.open) {
      dialog.showModal();
    } else if (!formOpen && dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }
  }, [formOpen]);

  useEffect(() => {
    const dialog = seatsDialogRef.current;
    if (!dialog) return;
    if (seatsTarget && !dialog.open) {
      setSeatsToAdd('50');
      dialog.showModal();
    } else if (!seatsTarget && dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }
  }, [seatsTarget]);

  const openCreateModal = () => {
    setEditingEvent(null);
    setFormState({ ...EMPTY_FORM, dateTime: defaultFutureDateTimeLocal() });
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (evt: EventItem) => {
    setEditingEvent(evt);
    setFormState({
      eventCode: evt.eventCode,
      name: evt.name,
      venue: evt.venue,
      category: evt.category,
      dateTime: toDateTimeLocal(evt.dateTime),
      ticketPrice: String(evt.ticketPrice),
      seatsAvailable: String(evt.seatsAvailable),
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingForm(true);
    setFormError(null);

    const payload = {
      eventCode: formState.eventCode.trim(),
      name: formState.name.trim(),
      venue: formState.venue.trim(),
      category: formState.category,
      dateTime: new Date(formState.dateTime).toISOString(),
      ticketPrice: Number(formState.ticketPrice),
      seatsAvailable: Number(formState.seatsAvailable),
    };

    try {
      if (editingEvent) {
        const res = await apiClient.updateEvent(token, editingEvent.id, payload);
        setEvents((prev) => prev.map((item) => (item.id === editingEvent.id ? res.event : item)));
        setStatusMessage(`Updated event "${res.event.name}".`);
      } else {
        const res = await apiClient.createEvent(token, payload);
        setEvents((prev) => [...prev, res.event]);
        setStatusMessage(`Created event "${res.event.name}" (${res.event.eventCode}).`);
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save event');
    } finally {
      setSavingForm(false);
    }
  };

  const handleAddSeatsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !seatsTarget) return;
    setAddingSeats(true);
    setError(null);
    try {
      const seatsNum = Number(seatsToAdd);
      const res = await apiClient.addSeats(token, seatsTarget.id, seatsNum);
      setEvents((prev) => prev.map((item) => (item.id === seatsTarget.id ? res.event : item)));
      setStatusMessage(
        `Added ${seatsNum} seat(s) to "${res.event.name}". Total available: ${res.event.seatsAvailable}.`
      );
      setSeatsTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add seats');
      setSeatsTarget(null);
    } finally {
      setAddingSeats(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.deleteEvent(token, deleteTarget.id);
      setEvents((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setStatusMessage(`Deleted event "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete event');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Admin Console</h1>
          <p className="mt-1 text-sm text-slate-400">
            Create new events, adjust pricing or schedules, expand seat inventory, or remove events.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          Create Event
        </button>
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

      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3.5 font-semibold">Code</th>
                <th className="px-5 py-3.5 font-semibold">Event & Venue</th>
                <th className="px-5 py-3.5 font-semibold">Category</th>
                <th className="px-5 py-3.5 font-semibold">Date & Time</th>
                <th className="px-5 py-3.5 font-semibold">Price</th>
                <th className="px-5 py-3.5 font-semibold">Seats</th>
                <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                    Loading events...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                    No events found. Click "Create Event" to add your first event.
                  </td>
                </tr>
              ) : (
                events.map((evt) => (
                  <tr key={evt.id} className="transition hover:bg-slate-800/40">
                    <td className="px-5 py-4 font-mono text-xs text-indigo-300">{evt.eventCode}</td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-white">{evt.name}</p>
                      <p className="text-xs text-slate-400">{evt.venue}</p>
                    </td>
                    <td className="px-5 py-4 capitalize text-slate-300">{evt.category}</td>
                    <td className="px-5 py-4 text-slate-300">
                      {new Date(evt.dateTime).toLocaleString()}
                    </td>
                    <td className="px-5 py-4 font-medium text-white">
                      ${evt.ticketPrice.toFixed(2)}
                    </td>
                    <td className="px-5 py-4 font-semibold text-emerald-400">
                      {evt.seatsAvailable}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSeatsTarget(evt)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add Seats
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(evt)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(evt)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Event Native Dialog */}
      <dialog
        ref={eventDialogRef}
        aria-labelledby={eventDialogTitleId}
        onCancel={(e) => {
          e.preventDefault();
          setFormOpen(false);
        }}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="m-auto w-full max-w-lg rounded-2xl border border-slate-700/80 bg-slate-900 p-6 text-slate-100 shadow-2xl"
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <h1 id={eventDialogTitleId} className="text-xl font-bold text-white">
            {editingEvent ? 'Update Event' : 'Create New Event'}
          </h1>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="evt-code" className="block text-xs font-medium text-slate-300">
                Event Code
              </label>
              <input
                id="evt-code"
                name="eventCode"
                type="text"
                spellCheck={false}
                required
                autoFocus
                value={formState.eventCode}
                onChange={(e) => setFormState((s) => ({ ...s, eventCode: e.target.value }))}
                placeholder="CONF-2027-01"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="evt-category" className="block text-xs font-medium text-slate-300">
                Category
              </label>
              <select
                id="evt-category"
                name="category"
                value={formState.category}
                onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="concert">Concert</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
                <option value="theatre">Theatre</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="evt-name" className="block text-xs font-medium text-slate-300">
              Event Name
            </label>
            <input
              id="evt-name"
              name="name"
              type="text"
              required
              value={formState.name}
              onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
              placeholder="Software Craftsmanship Summit"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="evt-venue" className="block text-xs font-medium text-slate-300">
              Venue
            </label>
            <input
              id="evt-venue"
              name="venue"
              type="text"
              required
              value={formState.venue}
              onChange={(e) => setFormState((s) => ({ ...s, venue: e.target.value }))}
              placeholder="Pune Convention Center"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label htmlFor="evt-price" className="block text-xs font-medium text-slate-300">
                Price ($)
              </label>
              <input
                id="evt-price"
                name="ticketPrice"
                type="number"
                min={0}
                step="0.01"
                required
                value={formState.ticketPrice}
                onChange={(e) => setFormState((s) => ({ ...s, ticketPrice: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-1">
              <label htmlFor="evt-seats" className="block text-xs font-medium text-slate-300">
                Seats Available
              </label>
              <input
                id="evt-seats"
                name="seatsAvailable"
                type="number"
                min={0}
                step={1}
                required
                value={formState.seatsAvailable}
                onChange={(e) => setFormState((s) => ({ ...s, seatsAvailable: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-1">
              <label htmlFor="evt-datetime" className="block text-xs font-medium text-slate-300">
                Date & Time
              </label>
              <input
                id="evt-datetime"
                name="dateTime"
                type="datetime-local"
                required
                value={formState.dateTime}
                onChange={(e) => setFormState((s) => ({ ...s, dateTime: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {formError && (
            <p
              role="status"
              aria-live="polite"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
            >
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              disabled={savingForm}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingForm}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {savingForm ? 'Saving...' : editingEvent ? 'Save Changes' : 'Save Event'}
            </button>
          </div>
        </form>
      </dialog>

      {/* Add Seats Native Dialog */}
      <dialog
        ref={seatsDialogRef}
        aria-labelledby={seatsDialogTitleId}
        onCancel={(e) => {
          e.preventDefault();
          setSeatsTarget(null);
        }}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="m-auto w-full max-w-sm rounded-2xl border border-slate-700/80 bg-slate-900 p-6 text-slate-100 shadow-2xl"
      >
        {seatsTarget && (
          <form onSubmit={handleAddSeatsSubmit} className="space-y-4">
            <h1 id={seatsDialogTitleId} className="text-lg font-bold text-white">
              Add Seats — {seatsTarget.name}
            </h1>
            <p className="text-sm text-slate-400">
              Current available seats: <strong className="text-white">{seatsTarget.seatsAvailable}</strong>
            </p>
            <div>
              <label htmlFor={seatsInputId} className="block text-sm font-medium text-slate-200">
                Seats to add
              </label>
              <input
                id={seatsInputId}
                name="seats"
                type="number"
                min={1}
                step={1}
                required
                autoFocus
                value={seatsToAdd}
                onChange={(e) => setSeatsToAdd(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-base text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSeatsTarget(null)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingSeats}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                {addingSeats ? 'Adding...' : 'Confirm Add Seats'}
              </button>
            </div>
          </form>
        )}
      </dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this event?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.name}" (${deleteTarget.eventCode})? Any associated bookings will also be removed.`
            : ''
        }
        confirmLabel="Delete Event"
        isSubmitting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </main>
  );
}
