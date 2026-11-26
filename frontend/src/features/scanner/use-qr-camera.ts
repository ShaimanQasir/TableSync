'use client';

import QrScanner from 'qr-scanner';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/** insecure: the browser only offers cameras to https pages (or localhost). denied: the person or browser blocked access. */
export type CameraState = 'starting' | 'scanning' | 'insecure' | 'denied' | 'unavailable';

const SCANS_PER_SECOND = 8;

async function whyItFailed(): Promise<CameraState> {
  try {
    const permission = await navigator.permissions.query({ name: 'camera' as PermissionName });
    return permission.state === 'denied' ? 'denied' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Runs the camera on a <video> element and reports every code it reads. The camera is released when the screen is left. */
export function useQrCamera(video: RefObject<HTMLVideoElement | null>, onCode: (text: string) => void) {
  const [state, setState] = useState<CameraState>('starting');
  const [torch, setTorch] = useState({ available: false, on: false });
  const [cameras, setCameras] = useState<QrScanner.Camera[]>([]);
  const [attempt, setAttempt] = useState(0);
  const scanner = useRef<QrScanner | null>(null);
  const nextCamera = useRef(0);
  const handler = useRef(onCode);

  useEffect(() => {
    handler.current = onCode;
  });

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let left = false;
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setState('insecure');
      const camera = new QrScanner(element, (result) => handler.current(result.data), {
        preferredCamera: 'environment',
        maxScansPerSecond: SCANS_PER_SECOND,
        returnDetailedScanResult: true,
        // A frame without a code is the normal case, not an error.
        onDecodeError: () => {},
      });
      scanner.current = camera;
      try {
        await camera.start();
        if (left) return;
        setState('scanning');
        const [available, found] = await Promise.all([camera.hasFlash(), QrScanner.listCameras(true)]);
        if (left) return;
        setTorch({ available, on: false });
        setCameras(found);
      } catch {
        const why = await whyItFailed();
        if (!left) setState(why);
      }
    };
    void start();
    return () => {
      left = true;
      scanner.current?.destroy();
      scanner.current = null;
    };
  }, [video, attempt]);

  const retry = useCallback(() => {
    setState('starting');
    setAttempt((n) => n + 1);
  }, []);

  const toggleTorch = useCallback(async () => {
    const camera = scanner.current;
    if (!camera) return;
    await camera.toggleFlash();
    setTorch((t) => ({ ...t, on: camera.isFlashOn() }));
  }, []);

  const switchCamera = useCallback(async () => {
    const camera = scanner.current;
    if (!camera || cameras.length < 2) return;
    nextCamera.current = (nextCamera.current + 1) % cameras.length;
    await camera.setCamera(cameras[nextCamera.current].id);
    setTorch({ available: await camera.hasFlash(), on: false });
  }, [cameras]);

  return { state, torch, canSwitch: cameras.length > 1, retry, toggleTorch, switchCamera };
}

/** Reads the code in a photo or screenshot, for phones without a live camera (plain http) and for saved pictures. */
export async function readCodeFromImage(file: File): Promise<string | null> {
  try {
    return (await QrScanner.scanImage(file, { returnDetailedScanResult: true, alsoTryWithoutScanRegion: true })).data;
  } catch {
    return null;
  }
}
