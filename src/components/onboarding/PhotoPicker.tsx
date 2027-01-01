'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Trash2, UserRound } from 'lucide-react';
import { SecondaryButton } from '@/components/ui/form';
import { shrinkPhoto } from '@/lib/uploads/shrink-photo';

/** undefined: unchanged; null: taken off; a file: a new photo, already made small. */
export type PhotoChange = File | null | undefined;

export function PhotoPicker({
  savedUrl,
  change,
  onChange,
  onBusy,
}: {
  savedUrl: string | null;
  change: PhotoChange;
  onChange: (change: PhotoChange) => void;
  /** True while a chosen photo is being made ready, when the form should not be sent yet. */
  onBusy: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!change) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(change);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [change]);

  const shown = change === undefined ? savedUrl : change ? preview : null;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    setPreparing(true);
    onBusy(true);
    try {
      onChange(await shrinkPhoto(file));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That photo could not be opened. Choose another one.');
    } finally {
      setPreparing(false);
      onBusy(false);
    }
  };

  return (
    <div role="group" aria-label="Profile photo" className="flex items-center gap-4 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-emerald-500/50 bg-zinc-900">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="Your profile photo" className="h-full w-full object-cover" />
        ) : (
          <UserRound className="h-9 w-9 text-zinc-500" aria-hidden />
        )}
      </div>
      <div className="min-w-0 space-y-2">
        <div>
          <p className="text-sm font-bold text-white">Profile photo</p>
          <p className="text-xs leading-relaxed text-zinc-400">People see this first when they tap your card.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SecondaryButton type="button" pending={preparing} onClick={() => input.current?.click()}>
            <Camera className="h-3.5 w-3.5 shrink-0" />
            {shown ? 'Change photo' : 'Add photo'}
          </SecondaryButton>
          {shown ? (
            <SecondaryButton type="button" disabled={preparing} onClick={() => onChange(savedUrl ? null : undefined)}>
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              Remove
            </SecondaryButton>
          ) : null}
        </div>
        {problem ? <p role="alert" className="text-xs text-red-300">{problem}</p> : null}
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="Choose a profile photo"
          className="hidden"
          onChange={(event) => {
            void choose(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
    </div>
  );
}
