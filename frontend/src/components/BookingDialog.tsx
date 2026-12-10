import { FormEvent, useEffect, useId, useRef, useState } from 'react';
import { EventItem } from '../types';

interface BookingDialogProps {
  event: EventItem | null;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (eventId: number, tickets: number) => Promise<void>;
}

export function BookingDialog({
  event,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: BookingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const inputId = useId();
  const [ticketsInput, setTicketsInput] = useState('1');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (event) {
      setTicketsInput('1');
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }
  }, [event]);

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onClose();
  };

  const parsedTickets = Number.parseInt(ticketsInput, 10);
  const effectiveTickets = Number.isInteger(parsedTickets) && parsedTickets >= 1 ? parsedTickets : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!event || effectiveTickets < 1) return;
    await onConfirm(event.id, effectiveTickets);
  };

  const totalPrice = event ? (event.ticketPrice * effectiveTickets).toFixed(2) : '0.00';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleCancel}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto w-full max-w-md rounded-2xl border border-slate-700/80 bg-slate-900 p-6 text-slate-100 shadow-2xl"
    >
      {event && (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
              {event.eventCode}
            </p>
            <h1 id={titleId} className="mt-1 text-xl font-bold text-white">
              Book Tickets — {event.name}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {event.venue} · {new Date(event.dateTime).toLocaleString()}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-sm">
            <div className="flex items-center justify-between text-slate-300">
              <span>Ticket price</span>
              <span className="font-medium text-white">${event.ticketPrice.toFixed(2)}</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-slate-300">
              <span>Seats available</span>
              <span className="font-medium text-emerald-400">{event.seatsAvailable}</span>
            </div>
          </div>

          <div>
            <label htmlFor={inputId} className="block text-sm font-medium text-slate-200">
              Number of tickets
            </label>
            <input
              id={inputId}
              name="tickets"
              type="number"
              min={1}
              max={event.seatsAvailable}
              step={1}
              required
              autoFocus
              value={ticketsInput}
              onChange={(e) => setTicketsInput(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-base text-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl bg-indigo-500/10 px-4 py-3 text-sm ring-1 ring-indigo-500/30">
            <span className="font-medium text-indigo-200">Total amount</span>
            <span className="text-lg font-bold text-white">${totalPrice}</span>
          </div>

          {errorMessage && (
            <p
              role="status"
              aria-live="polite"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-sm text-rose-300"
            >
              {errorMessage}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-60"
            >
              {isSubmitting ? 'Booking...' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
