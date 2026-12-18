import { useEffect, useState } from 'react';

interface OfflineGraceBannerProps {
  loginGraceUntil: string | null | undefined;
}

export function OfflineGraceBanner({ loginGraceUntil }: OfflineGraceBannerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!loginGraceUntil) return;
    const deadline = Date.parse(loginGraceUntil);
    setNowMs(Date.now());
    if (deadline <= Date.now()) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now >= deadline) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [loginGraceUntil]);

  if (!loginGraceUntil) return null;
  const remainingMs = Date.parse(loginGraceUntil) - nowMs;
  if (remainingMs <= 0) return null;

  const totalSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;

  return (
    <div className="alert-warning">
      <span className="sr-only" role="status">
        Offline Safety Cap active. Lethal conditions are paused for a short grace window. Test water
        and stabilize the tank before it ends.
      </span>
      <strong>Offline Safety Cap active:</strong> lethal conditions are paused for{' '}
      <strong>
        {mins}m {secs.toString().padStart(2, '0')}s
      </strong>
      . Test water and stabilize the tank before the post-login grace window ends!
    </div>
  );
}
