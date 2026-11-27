'use client';

import { CameraOff, Check, Flashlight, FlashlightOff, ImageUp, Loader2, Lock, RefreshCw, SwitchCamera } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import { parseTableCode } from '@/features/scanner/parse-table-code';
import { readCodeFromImage, useQrCamera, type CameraState } from '@/features/scanner/use-qr-camera';
import { cn } from '@/lib/utils';
import { useGuestStore } from '@/stores/guest-store';

const NOT_A_TABLE = 'That is not a TableSync table code. Scan the code on your table.';
const NO_CODE = 'No QR code found in that picture. Fill the picture with the code and try again.';
/** Long enough to see the confirmation, short enough not to feel slow. */
const CONFIRM_MS = 750;
const PROBLEM_MS = 3500;

const PROBLEMS: Record<Exclude<CameraState, 'starting' | 'scanning'>, { icon: typeof Lock; title: string; text: string }> = {
  insecure: { icon: Lock, title: 'The live camera needs https', text: 'This address is not secure, so the browser keeps the camera closed. Take a photo of the code instead.' },
  denied: { icon: CameraOff, title: 'Camera access is blocked', text: "Allow the camera in your browser's site settings and try again, or use a photo." },
  unavailable: { icon: CameraOff, title: 'No camera available', text: 'No camera could be opened. It may be in use by another app. You can use a photo instead.' },
};

export function ScannerView() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();
  const [found, setFound] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const accept = (text: string) => {
    if (found) return;
    const path = parseTableCode(text);
    if (!path) return setProblem(NOT_A_TABLE);
    setProblem(null);
    setFound(path);
    navigator.vibrate?.(80);
  };
  const camera = useQrCamera(video, accept);

  useEffect(() => {
    if (!found) return;
    const timer = setTimeout(() => {
      useGuestStore.getState().markScanned(found);
      router.push(found);
    }, CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [found, router]);

  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => setProblem(null), PROBLEM_MS);
    return () => clearTimeout(timer);
  }, [problem]);

  const fromPhoto = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    const text = await readCodeFromImage(file);
    setReading(false);
    if (text === null) setProblem(NO_CODE);
    else accept(text);
  };

  const blocked = camera.state !== 'starting' && camera.state !== 'scanning' ? PROBLEMS[camera.state] : null;

  return (
    <div className="space-y-5">
      <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-[2rem] bg-neutral-950 shadow-2xl shadow-primary/20">
        <video ref={video} muted playsInline aria-label="Camera preview" className={cn('size-full object-cover', camera.state !== 'scanning' && 'opacity-0')} />

        {camera.state === 'starting' && (
          <div className="absolute inset-0 grid place-items-center text-white/80" role="status">
            <div className="flex flex-col items-center gap-3 text-sm"><Loader2 className="size-8 animate-spin" /> Opening the camera…</div>
          </div>
        )}

        {blocked && (
          <div className="absolute inset-0 grid place-items-center p-8 text-center text-white" role="alert">
            <div className="flex flex-col items-center gap-3">
              <span className="grid size-14 place-items-center rounded-full bg-white/10"><blocked.icon className="size-7" /></span>
              <p className="font-semibold">{blocked.title}</p>
              <p className="text-sm text-white/70">{blocked.text}</p>
              {camera.state !== 'insecure' && <Button variant="secondary" onClick={camera.retry}><RefreshCw /> Try again</Button>}
            </div>
          </div>
        )}

        {camera.state === 'scanning' && !found && (
          <div aria-hidden className="pointer-events-none absolute inset-0">
            {/* The window to aim through: everything outside it is dimmed. */}
            <div className="absolute inset-[14%] rounded-3xl shadow-[0_0_0_999px_rgba(0,0,0,0.45)]">
              {['top-0 left-0 border-t-4 border-l-4 rounded-tl-3xl', 'top-0 right-0 border-t-4 border-r-4 rounded-tr-3xl', 'bottom-0 left-0 border-b-4 border-l-4 rounded-bl-3xl', 'bottom-0 right-0 border-b-4 border-r-4 rounded-br-3xl'].map((corner) => (
                <motion.span key={corner} className={cn('absolute size-10 border-primary', corner)} animate={reduced ? undefined : { opacity: [1, 0.45, 1] }} transition={{ duration: 1.8, repeat: Infinity }} />
              ))}
              {!reduced && (
                <motion.span
                  className="absolute inset-x-3 h-0.5 rounded-full bg-primary shadow-[0_0_18px_4px] shadow-primary/70"
                  initial={{ top: '6%' }}
                  animate={{ top: ['6%', '94%', '6%'] }}
                  transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                />
              )}
            </div>
          </div>
        )}

        <AnimatePresence>
          {found && (
            <motion.div key="found" className="absolute inset-0 grid place-items-center bg-emerald-600/90 text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="status">
              <div className="flex flex-col items-center gap-3">
                <motion.span className="grid size-24 place-items-center rounded-full bg-white text-emerald-600" initial={reduced ? false : { scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
                  <Check className="size-12" strokeWidth={3} />
                </motion.span>
                <p className="text-lg font-semibold">Table found</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {problem && <p className="absolute inset-x-4 bottom-4 rounded-2xl bg-white px-4 py-3 text-center text-sm font-medium text-neutral-900 shadow-lg" role="alert">{problem}</p>}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {camera.torch.available && (
          <Button variant="outline" size="lg" aria-pressed={camera.torch.on} onClick={() => void camera.toggleTorch()}>
            {camera.torch.on ? <FlashlightOff /> : <Flashlight />} {camera.torch.on ? 'Light off' : 'Light on'}
          </Button>
        )}
        {camera.canSwitch && <Button variant="outline" size="lg" onClick={() => void camera.switchCamera()}><SwitchCamera /> Switch camera</Button>}
        <LoadingButton variant={blocked ? 'default' : 'outline'} size="lg" loading={reading} disabled={found !== null} onClick={() => picker.current?.click()}>
          <ImageUp /> Scan from a photo
        </LoadingButton>
        {/* On a phone this offers the camera or the gallery; it works even where the live camera is not allowed. */}
        <input
          ref={picker}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose a photo of the table code"
          onChange={(event) => {
            void fromPhoto(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>

      <p className="text-center text-sm text-muted-foreground">Your phone&apos;s own camera works too: point it at the code on the table and open the link.</p>
    </div>
  );
}
