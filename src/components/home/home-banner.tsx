"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import bannerPreview from "@/assets/home-banner-preview.webp";
import { site } from "@/content/site";
import { useTheme } from "@/contexts/theme-context";
import { createAsciiRenderer, type AsciiRenderer } from "./ascii-renderer";
import styles from "./home-banner.module.css";

const objectPosition = `50% ${site.hero.focalY * 100}%`;

/** The hero photo, always shown as colored ASCII art. */
export function HomeBanner() {
  const { theme, isLoaded } = useTheme();
  const bannerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLImageElement>(null);
  const rendererRef = useRef<AsciiRenderer | null>(null);
  const [asciiReady, setAsciiReady] = useState(false);

  useEffect(() => {
    const banner = bannerRef.current;
    const canvas = canvasRef.current;
    const preview = previewRef.current;
    if (!banner || !canvas || !preview) return;
    const renderer = createAsciiRenderer(banner, canvas, preview, () => setAsciiReady(true), {
      focalY: site.hero.focalY,
      blackIsEmpty: site.hero.blackIsEmpty,
    });
    rendererRef.current = renderer;
    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    rendererRef.current?.update({ active: isLoaded, theme });
  }, [isLoaded, theme]);

  return (
    <figure className={styles.figure}>
      <div className={styles.banner} ref={bannerRef} aria-busy={!asciiReady}>
        {/* Pixel source for the ASCII art; never shown. */}
        <Image
          ref={previewRef}
          className={styles.image}
          src={bannerPreview}
          alt=""
          aria-hidden="true"
          fill
          unoptimized
          priority
          style={{ objectPosition }}
        />
        <canvas
          ref={canvasRef}
          className={styles.ascii}
          role="img"
          aria-label={site.hero.asciiLabel}
          data-visible={asciiReady}
        />
      </div>
      <figcaption className={styles.caption}>{site.hero.caption}</figcaption>
    </figure>
  );
}
