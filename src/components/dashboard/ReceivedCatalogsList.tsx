'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  Clock,
  ExternalLink,
  FileDown,
  Inbox,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { normalizePhoneForWhatsApp } from '@/lib/validators/velox';
import type { ConnectionLead } from '@/types/velox';

interface ReceivedCatalogsListProps {
  vendorId: string;
  vendorName?: string;
  initialConnections?: ConnectionLead[];
}

export function ReceivedCatalogsList({
  vendorId,
  vendorName = 'Velox Partner',
  initialConnections,
}: ReceivedCatalogsListProps) {
  const supabase = useMemo(() => createClient(), []);
  const [connections, setConnections] = useState<ConnectionLead[]>(initialConnections || []);
  const [loading, setLoading] = useState(!initialConnections);
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const fetchConnections = async () => {
    setLoading(true);
    setErrorBanner(null);
    const { data, error } = await supabase
      .from('connections')
      .select(
        'id, vendor_id, customer_name, customer_phone, customer_email, company_name, catalog_url, catalog_storage_path, notes, created_at'
      )
      .eq('vendor_id', vendorId)
      .order('created_at', { ascending: false });

    if (error) {
      setErrorBanner(`Unable to load received catalogs: ${error.message}`);
    } else if (data) {
      setConnections(data as ConnectionLead[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!initialConnections) {
      fetchConnections();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorId]);

  const filteredConnections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return connections;
    return connections.filter(
      (lead) =>
        lead.customer_name.toLowerCase().includes(q) ||
        lead.customer_phone.toLowerCase().includes(q) ||
        (lead.company_name || '').toLowerCase().includes(q) ||
        (lead.notes || '').toLowerCase().includes(q)
    );
  }, [connections, searchQuery]);

  const handleOpenStoredCatalog = async (lead: ConnectionLead) => {
    if (!lead.catalog_storage_path) return;
    setDownloadingId(lead.id);
    setErrorBanner(null);

    const { data, error } = await supabase.storage
      .from('received-catalogs')
      .createSignedUrl(lead.catalog_storage_path, 3600);

    setDownloadingId(null);

    if (error || !data?.signedUrl) {
      setErrorBanner(error?.message || 'Could not generate download URL for catalog file.');
      return;
    }

    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const handleDeleteLead = async (lead: ConnectionLead) => {
    const prev = connections;
    setDeletingId(lead.id);
    setErrorBanner(null);

    // Optimistic removal
    setConnections((items) => items.filter((item) => item.id !== lead.id));

    if (lead.catalog_storage_path) {
      await supabase.storage.from('received-catalogs').remove([lead.catalog_storage_path]);
    }

    const { error } = await supabase
      .from('connections')
      .delete()
      .eq('id', lead.id)
      .eq('vendor_id', vendorId);

    setDeletingId(null);

    if (error) {
      setConnections(prev);
      setErrorBanner(`Failed to delete lead: ${error.message}`);
    }
  };

  const formatTimestamp = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-6 shadow-xl">
      <div className="flex flex-col gap-4 border-b border-zinc-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <Inbox className="h-5 w-5 text-emerald-400" />
            Received Leads &amp; Catalogs Inbox
          </h2>
          <p className="text-xs text-zinc-400">
            Mutual connections and brochures dropped via your Velox Connect hub.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search leads..."
              className="w-48 rounded-xl border border-zinc-700 bg-zinc-950 py-2 pl-8 pr-3 text-xs text-white outline-none focus:border-emerald-500 sm:w-56"
            />
          </div>

          <button
            type="button"
            onClick={fetchConnections}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {errorBanner && (
        <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
          {errorBanner}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12 text-xs text-zinc-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-400" />
          Loading incoming connections...
        </div>
      ) : filteredConnections.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
          {searchQuery
            ? 'No leads match your search.'
            : 'No mutual connections yet. Visitors who tap your card can drop their catalog here.'}
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          <AnimatePresence>
            {filteredConnections.map((lead) => {
              const waDigits = normalizePhoneForWhatsApp(lead.customer_phone);
              const waReplyText = encodeURIComponent(
                `Hi ${lead.customer_name}, thanks for connecting via Velox Connect! Got your details${lead.company_name ? ` from ${lead.company_name}` : ''}. — ${vendorName}`
              );
              const waReplyUrl = `https://wa.me/${waDigits}?text=${waReplyText}`;

              return (
                <motion.article
                  key={lead.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-4 transition hover:border-zinc-700"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-white">{lead.customer_name}</h3>
                        {lead.company_name && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
                            <Building2 className="h-3 w-3 text-emerald-400" />
                            {lead.company_name}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-zinc-500" />
                          {lead.customer_phone}
                        </span>
                        {lead.customer_email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5 text-zinc-500" />
                            {lead.customer_email}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-zinc-500" />
                          {formatTimestamp(lead.created_at)}
                        </span>
                      </div>

                      {lead.notes && (
                        <p className="rounded-xl bg-zinc-900/90 px-3 py-2 text-xs text-zinc-300">
                          {lead.notes}
                        </p>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      {lead.catalog_url && (
                        <a
                          href={lead.catalog_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
                        >
                          <ExternalLink className="h-3.5 w-3.5 text-cyan-400" />
                          Catalog Link
                        </a>
                      )}

                      {lead.catalog_storage_path && (
                        <button
                          type="button"
                          onClick={() => handleOpenStoredCatalog(lead)}
                          disabled={downloadingId === lead.id}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3 py-2 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-500/25 disabled:opacity-50"
                        >
                          {downloadingId === lead.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <FileDown className="h-3.5 w-3.5" />
                          )}
                          Download Brochure
                        </button>
                      )}

                      <a
                        href={waReplyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp Reply
                      </a>

                      <button
                        type="button"
                        onClick={() => handleDeleteLead(lead)}
                        disabled={deletingId === lead.id}
                        aria-label={`Delete ${lead.customer_name}`}
                        className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
