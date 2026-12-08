import { useEffect, useState } from 'react';
import type { Workout } from '../types';
import { useStore } from '../lib/store';
import { renderShareCard, shareFileName } from '../lib/shareCard';
import { Sheet } from './ui';
import { DownloadIcon, ShareIcon } from './Icons';

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Preview of the workout summary image with Share / Save actions. */
export function ShareCardSheet({ workout, title = 'Share workout', onClose }: { workout: Workout; title?: string; onClose: () => void }) {
  const { data, notify } = useStore();
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    renderShareCard(workout, data)
      .then((b) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(b);
        setBlob(b);
        setUrl(objectUrl);
      })
      .catch((e) => {
        console.error(e);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // Render once per workout; later data changes don't need a new image.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout.id]);

  const filename = shareFileName(workout);
  const file = blob ? new File([blob], filename, { type: 'image/png' }) : null;
  const canShareFile = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: workout.name, text: `${workout.name} — tracked with REPX` });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      download(file, filename);
      notify('Sharing is not available, so the image was saved instead.');
    }
  };

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <div className="btn-row">
          <button
            className={`btn ${canShareFile ? 'btn-ghost' : 'btn-primary'}`}
            disabled={!blob}
            onClick={() => {
              if (!blob) return;
              download(blob, filename);
              notify('Image saved.');
            }}
          >
            <DownloadIcon size={18} /> Save image
          </button>
          {canShareFile && (
            <button className="btn btn-primary" onClick={share}>
              <ShareIcon size={18} /> Share
            </button>
          )}
        </div>
      }
    >
      <div className="share-preview">
        {url ? (
          <img src={url} alt={`Summary image of ${workout.name}`} width={1080} height={1350} />
        ) : failed ? (
          <p className="muted">Could not create the image on this device.</p>
        ) : (
          <p className="muted">Creating image…</p>
        )}
      </div>
      <p className="muted small">
        {canShareFile ? 'Share sends the image straight to WhatsApp, Instagram or any other app.' : 'Save the image, then post it from your gallery.'}
      </p>
    </Sheet>
  );
}
