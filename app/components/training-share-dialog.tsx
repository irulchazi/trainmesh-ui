import { Download, Share, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createTrainingShareFile, shareFormats, shareStyles, type ShareFormat, type ShareStyle, type TrainingShareSummary } from "../lib/training-share";

interface ImageOptions {
  style: ShareStyle;
  format: ShareFormat;
}

interface ShareImage {
  file: File;
  url: string;
}

export function TrainingShareDialog({ summary, onClose }: { summary: TrainingShareSummary; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [options, setOptions] = useState<ImageOptions>({ style: "midnight", format: shareFormats[0] });
  const [result, setResult] = useState<{ options: ImageOptions; image: ShareImage | null }>();
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState("");
  const { style, format } = options;
  const current = result?.options === options ? result : undefined;
  const image = current?.image;
  const canShare = image && typeof navigator.share === "function" && navigator.canShare?.({ files: [image.file] });
  const description = [
    "TrainMesh training recap", summary.rangeLabel, summary.sportLabel,
    ...(summary.demo ? ["Demo data"] : []),
    ...summary.metrics.map(({ label, value, unit, detail }) => `${label} ${value}${unit ? ` ${unit}` : ""} (${detail})`),
  ].join(". ");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    createTrainingShareFile(summary, options.style, options.format).then((file) => {
      if (cancelled) return;
      url = URL.createObjectURL(file);
      setResult({ options, image: { file, url } });
    }).catch(() => {
      if (!cancelled) setResult({ options, image: null });
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [options, summary]);

  function updateOptions(next: ImageOptions) {
    setShareError("");
    setOptions(next);
  }

  async function shareImage() {
    if (!image) return;
    setShareError("");
    setSharing(true);
    try {
      await navigator.share({ files: [image.file] });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setShareError("Couldn’t share the image. You can download the PNG and share it from your app.");
      }
    } finally {
      setSharing(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="training-share-dialog" id="training-share-dialog" aria-labelledby="training-share-title" onClose={onClose}>
      <header className="training-share-header">
        <div>
          <h2 id="training-share-title">Share training recap</h2>
          <p>{summary.rangeLabel} · {summary.sportLabel}</p>
        </div>
        <button className="icon-button" type="button" aria-label="Close share preview" onClick={() => dialogRef.current?.close()}><X size={18} aria-hidden="true" /></button>
      </header>

      <div className="training-share-studio">
        <div className={`training-share-preview training-share-preview--${format.id}`}>
          {image ? <img src={image.url} width={1080} height={format.height} alt={description} /> : (
            <div className="training-share-placeholder">
              {current ? <div role="alert">Couldn’t create the preview. <button className="text-link" type="button" onClick={() => updateOptions({ ...options })}>Try again</button></div>
                : <span role="status">Preparing preview…</span>}
            </div>
          )}
        </div>

        <div className="training-share-controls">
          <fieldset disabled={sharing}>
            <legend>Style</legend>
            <div className="training-share-styles">
              {shareStyles.map((choice) => (
                <div className="training-share-option" key={choice.id}>
                  <input id={`training-share-style-${choice.id}`} type="radio" name="training-share-style" value={choice.id} checked={style === choice.id} onChange={() => updateOptions({ style: choice.id, format })} />
                  <label className="training-share-option-content" htmlFor={`training-share-style-${choice.id}`}>
                    <span className={`training-share-swatch training-share-swatch--${choice.id}`} aria-hidden="true" />
                    <strong>{choice.label}</strong>
                    <small>{choice.description}</small>
                  </label>
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset disabled={sharing}>
            <legend>Format</legend>
            <div className="training-share-formats">
              {shareFormats.map((choice) => (
                <div className="training-share-option" key={choice.id}>
                  <input id={`training-share-format-${choice.id}`} type="radio" name="training-share-format" value={choice.id} checked={format.id === choice.id} onChange={() => updateOptions({ style, format: choice })} />
                  <label className="training-share-option-content" htmlFor={`training-share-format-${choice.id}`}><strong>{choice.label}</strong><small>{choice.ratio}</small></label>
                </div>
              ))}
            </div>
            <p className="training-share-size">1080 × {format.height} px · PNG</p>
          </fieldset>

          <div className="training-share-actions">
            {canShare && <button type="button" className="button button--primary" disabled={sharing} onClick={() => void shareImage()}><Share size={16} aria-hidden="true" /> Share image</button>}
            {image ? <a className={`button ${canShare ? "button--outline" : "button--primary"}`} href={image.url} download={image.file.name}><Download size={16} aria-hidden="true" /> Download PNG</a>
              : <button type="button" className="button button--primary" disabled><Download size={16} aria-hidden="true" /> Download PNG</button>}
          </div>
          {shareError && <p className="form-error" role="alert">{shareError}</p>}
        </div>
      </div>
    </dialog>
  );
}
