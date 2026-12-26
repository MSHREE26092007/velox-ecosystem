'use client';

import { useState, useTransition } from 'react';
import { Activity, IndianRupee, Plus } from 'lucide-react';
import { addLeadActivityAction, updateLeadPipelineAction } from '@/app/dashboard/saas-actions';
import type { CrmPipelineInfo } from '@/lib/platform/saas';
import type { PipelineStage } from '@/lib/networking/matching';
import type { ConnectionLead } from '@/types/velox';

const STAGES: PipelineStage[] = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost'];

export function CrmPipelinePanel({
  leads,
  initialCrm,
}: {
  leads: ConnectionLead[];
  initialCrm: Record<string, CrmPipelineInfo>;
}) {
  const [crm, setCrm] = useState(initialCrm);
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  if (leads.length === 0) return null;

  const totalPipeline = Object.values(crm).reduce(
    (sum, item) => (item.stage !== 'lost' ? sum + item.deal_value : sum),
    0
  );

  return (
    <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Activity className="h-4 w-4 text-emerald-400" />
            CRM Pipeline &amp; Relationship Timeline
          </h2>
          <p className="text-xs text-zinc-400">
            Track deal stage, value, follow-up dates, relationship health score, and activity notes.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-bold text-emerald-300">
          <IndianRupee className="h-3.5 w-3.5" />
          Pipeline: ₹{totalPipeline.toLocaleString('en-IN')}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {leads.map((lead) => {
          const info: CrmPipelineInfo = crm[lead.id] ?? {
            connection_id: lead.id,
            stage: 'new',
            deal_value: 0,
            follow_up_at: null,
            relationship_score: 15,
            activities: [],
          };
          return (
            <div key={lead.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-white">{lead.customer_name}</p>
                  <p className="text-zinc-400">{[lead.company_name, lead.customer_phone].filter(Boolean).join(' · ')}</p>
                </div>
                <span className="rounded-full border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-cyan-200">
                  Score {info.relationship_score}/100
                </span>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <select
                  aria-label={`Stage for ${lead.customer_name}`}
                  value={info.stage}
                  disabled={pending}
                  onChange={(e) => {
                    const nextStage = e.target.value as PipelineStage;
                    setCrm((prev) => ({ ...prev, [lead.id]: { ...info, stage: nextStage } }));
                    startTransition(async () => {
                      await updateLeadPipelineAction({
                        connectionId: lead.id,
                        stage: nextStage,
                        dealValue: info.deal_value,
                        followUpAt: info.follow_up_at ?? undefined,
                      });
                    });
                  }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs uppercase text-white"
                >
                  {STAGES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  aria-label={`Deal value for ${lead.customer_name}`}
                  defaultValue={info.deal_value}
                  placeholder="Deal value ₹"
                  onBlur={(e) => {
                    const val = Number(e.target.value) || 0;
                    setCrm((prev) => ({ ...prev, [lead.id]: { ...info, deal_value: val } }));
                    startTransition(async () => {
                      await updateLeadPipelineAction({
                        connectionId: lead.id,
                        stage: info.stage,
                        dealValue: val,
                        followUpAt: info.follow_up_at ?? undefined,
                      });
                    });
                  }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 font-mono text-xs text-white"
                />
                <input
                  type="date"
                  aria-label={`Follow-up date for ${lead.customer_name}`}
                  defaultValue={info.follow_up_at ?? ''}
                  onChange={(e) => {
                    const dt = e.target.value;
                    setCrm((prev) => ({ ...prev, [lead.id]: { ...info, follow_up_at: dt } }));
                    startTransition(async () => {
                      await updateLeadPipelineAction({
                        connectionId: lead.id,
                        stage: info.stage,
                        dealValue: info.deal_value,
                        followUpAt: dt,
                      });
                    });
                  }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs text-white"
                />
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  value={noteDraft[lead.id] ?? ''}
                  onChange={(e) => setNoteDraft((prev) => ({ ...prev, [lead.id]: e.target.value }))}
                  placeholder="Log call, WhatsApp reply, or meeting note…"
                  className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={pending || !(noteDraft[lead.id] ?? '').trim()}
                  onClick={() => {
                    const text = (noteDraft[lead.id] ?? '').trim();
                    if (!text) return;
                    startTransition(async () => {
                      const res = await addLeadActivityAction({ connectionId: lead.id, kind: 'note', body: text });
                      if (res.ok) {
                        setNoteDraft((prev) => ({ ...prev, [lead.id]: '' }));
                        setCrm((prev) => ({
                          ...prev,
                          [lead.id]: {
                            ...info,
                            activities: [
                              { id: String(Date.now()), connection_id: lead.id, kind: 'note', body: text, created_at: new Date().toISOString() },
                              ...info.activities,
                            ],
                          },
                        }));
                      }
                    });
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-zinc-950 disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" /> Add note
                </button>
              </div>

              {info.activities.length > 0 ? (
                <ul className="mt-2.5 space-y-1 border-t border-zinc-800 pt-2 text-[11px] text-zinc-400">
                  {info.activities.slice(0, 4).map((act) => (
                    <li key={act.id}>
                      <span className="font-semibold uppercase text-emerald-300">{act.kind}</span> · {act.body}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
