'use client';

import { useState, useTransition } from 'react';
import { CalendarDays, Check, Clock, X } from 'lucide-react';
import { saveBookingSettingsAction, updateAppointmentStatusAction } from '@/app/dashboard/saas-actions';
import { Field, Notice, PrimaryButton, TextInput } from '@/components/ui/form';
import type { AppointmentRow, BookingSettingsRow } from '@/lib/platform/saas';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function BookingManager({
  initialSettings,
  initialAppointments,
  slug,
}: {
  initialSettings: BookingSettingsRow;
  initialAppointments: AppointmentRow[];
  slug: string;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [appointments, setAppointments] = useState(initialAppointments);
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const toggleDay = (day: number) => {
    setSettings((curr) => {
      const has = curr.weekdays.includes(day);
      const next = has ? curr.weekdays.filter((d) => d !== day) : [...curr.weekdays, day].sort();
      return { ...curr, weekdays: next.length ? next : [1] };
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <CalendarDays className="h-5 w-5 text-cyan-400" />
              Appointment Booking
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Visitors on <span className="font-mono text-cyan-300">/c/{slug}</span> can book open slots (IST). Double-booking is prevented by PostgreSQL.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-semibold text-white">
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) => setSettings((c) => ({ ...c, enabled: e.target.checked }))}
            />
            {settings.enabled ? 'Booking enabled' : 'Booking paused'}
          </label>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Slot length">
            <select
              value={settings.slot_minutes}
              onChange={(e) => setSettings((c) => ({ ...c, slot_minutes: Number(e.target.value) }))}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white"
            >
              {[15, 30, 45, 60].map((m) => (
                <option key={m} value={m}>{m} minutes</option>
              ))}
            </select>
          </Field>
          <Field label="Start hour (IST 24h)">
            <TextInput
              type="number"
              min={0}
              max={22}
              value={String(settings.start_hour)}
              onChange={(e) => setSettings((c) => ({ ...c, start_hour: Number(e.target.value) }))}
            />
          </Field>
          <Field label="End hour (IST 24h)">
            <TextInput
              type="number"
              min={1}
              max={23}
              value={String(settings.end_hour)}
              onChange={(e) => setSettings((c) => ({ ...c, end_hour: Number(e.target.value) }))}
            />
          </Field>
        </div>

        <div className="mt-4">
          <p className="mb-1.5 text-xs font-semibold text-zinc-300">Available days</p>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day, idx) => {
              const active = settings.weekdays.includes(idx);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(idx)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    active ? 'border-cyan-400 bg-cyan-500/20 text-white' : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <Field label="Meeting note (shown to visitors)">
            <TextInput
              value={settings.meeting_note ?? ''}
              onChange={(e) => setSettings((c) => ({ ...c, meeting_note: e.target.value }))}
              placeholder="e.g. Google Meet link sent on WhatsApp after confirmation"
            />
          </Field>
        </div>

        {notice ? <div className="mt-3"><Notice tone={notice.tone}>{notice.text}</Notice></div> : null}

        <div className="mt-4">
          <PrimaryButton
            type="button"
            pending={pending}
            onClick={() => {
              setNotice(null);
              startTransition(async () => {
                const res = await saveBookingSettingsAction({
                  enabled: settings.enabled,
                  slot_minutes: settings.slot_minutes,
                  start_hour: settings.start_hour,
                  end_hour: settings.end_hour,
                  weekdays: settings.weekdays,
                  meeting_note: settings.meeting_note ?? '',
                });
                if (!res.ok) setNotice({ tone: 'error', text: res.error });
                else setNotice({ tone: 'success', text: 'Booking availability updated.' });
              });
            }}
          >
            Save availability
          </PrimaryButton>
        </div>
      </section>

      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
        <h3 className="text-base font-bold text-white">Upcoming &amp; Recent Appointments ({appointments.length})</h3>
        {appointments.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-400">No appointments booked yet.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {appointments.map((appt) => (
              <li key={appt.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3.5 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-bold text-white">
                    {appt.visitor_name}{' '}
                    <span className="ml-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] uppercase text-cyan-300">
                      {appt.status}
                    </span>
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-zinc-300">
                    <Clock className="h-3.5 w-3.5 text-cyan-400" />
                    {new Date(appt.scheduled_start).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST ({appt.duration_minutes} min)
                  </p>
                  <p className="text-zinc-400">
                    {appt.visitor_phone}{appt.visitor_email ? ` · ${appt.visitor_email}` : ''}{appt.topic ? ` · ${appt.topic}` : ''}
                  </p>
                </div>
                {appt.status !== 'cancelled' && appt.status !== 'completed' ? (
                  <div className="flex gap-2">
                    {appt.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() =>
                          startTransition(async () => {
                            const res = await updateAppointmentStatusAction(appt.id, 'confirmed');
                            if (res.ok) setAppointments((prev) => prev.map((a) => (a.id === appt.id ? { ...a, status: 'confirmed' } : a)));
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 font-bold text-zinc-950"
                      >
                        <Check className="h-3.5 w-3.5" /> Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          startTransition(async () => {
                            const res = await updateAppointmentStatusAction(appt.id, 'completed');
                            if (res.ok) setAppointments((prev) => prev.map((a) => (a.id === appt.id ? { ...a, status: 'completed' } : a)));
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 px-2.5 py-1.5 font-semibold text-emerald-300"
                      >
                        Done
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        startTransition(async () => {
                          const res = await updateAppointmentStatusAction(appt.id, 'cancelled');
                          if (res.ok) setAppointments((prev) => prev.map((a) => (a.id === appt.id ? { ...a, status: 'cancelled' } : a)));
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1.5 font-semibold text-zinc-300 hover:border-red-500/50 hover:text-red-300"
                    >
                      <X className="h-3.5 w-3.5" /> Cancel
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
