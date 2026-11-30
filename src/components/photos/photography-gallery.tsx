"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import type { Photo } from "@/lib/photos";

const GALLERY_SIZES = "(min-width: 1440px) 411px, (min-width: 1000px) 30vw, (min-width: 640px) 45vw, 90vw";

export function PhotographyGallery({ photos }: { photos: Photo[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousOverflow = useRef("");
  const [index, setIndex] = useState<number | null>(null);
  const count = photos.length;

  const open = (i: number) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    setIndex(i);
    if (!dialog.open) {
      previousOverflow.current = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      dialog.showModal();
    }
  };

  const close = useCallback(() => dialogRef.current?.close(), []);
  const step = useCallback(
    (delta: number) => setIndex((i) => (i === null ? i : (i + delta + count) % count)),
    [count],
  );

  // Runs for every close path: Escape, the X button and backdrop clicks.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      document.body.style.overflow = previousOverflow.current;
      setIndex(null);
    };
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  const onDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) close();
  };

  const photo = index === null ? null : photos[index];

  return (
    <>
      <div className="photography-gallery">
        {photos.map((item, i) => (
          <figure className="photography-item" key={item.src}>
            <button
              type="button"
              className="photography-image-button"
              aria-label={`Enlarge ${item.name}, ${item.date}`}
              aria-haspopup="dialog"
              aria-controls="photo-lightbox"
              onClick={() => open(i)}
            >
              <Image
                className="photography-image"
                src={item.src}
                alt={item.name}
                width={item.width}
                height={item.height}
                sizes={GALLERY_SIZES}
                priority={i === 0}
              />
            </button>
            <figcaption className="photography-caption">
              <span>{item.name}</span>
              <time className="photography-date" dateTime={item.takenAt}>
                {item.date}
              </time>
            </figcaption>
          </figure>
        ))}
      </div>

      <dialog
        id="photo-lightbox"
        className="photo-lightbox"
        aria-labelledby="photo-lightbox-title"
        ref={dialogRef}
        onClick={onDialogClick}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            step(-1);
          } else if (event.key === "ArrowRight") {
            event.preventDefault();
            step(1);
          }
        }}
      >
        {photo ? (
          <>
            <button
              type="button"
              className="photo-lightbox-control photo-lightbox-close"
              aria-label="Close photo"
              onClick={close}
            >
              <X size={24} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="photo-lightbox-control photo-lightbox-previous"
              aria-label="Previous photo"
              onClick={() => step(-1)}
            >
              <ChevronLeft size={28} aria-hidden="true" />
            </button>
            <figure className="photo-lightbox-figure">
              <Image
                key={photo.src}
                className="photo-lightbox-image"
                src={photo.src}
                alt={photo.name}
                width={photo.width}
                height={photo.height}
                sizes="90vw"
                loading="eager"
              />
              <figcaption className="photo-lightbox-caption" aria-live="polite">
                <span id="photo-lightbox-title">{photo.name}</span>
                <time className="photo-lightbox-date" dateTime={photo.takenAt}>
                  {photo.date}
                </time>
                <span className="photo-lightbox-counter">
                  {index! + 1} / {count}
                </span>
              </figcaption>
            </figure>
            <button
              type="button"
              className="photo-lightbox-control photo-lightbox-next"
              aria-label="Next photo"
              onClick={() => step(1)}
            >
              <ChevronRight size={28} aria-hidden="true" />
            </button>
          </>
        ) : null}
      </dialog>
    </>
  );
}
