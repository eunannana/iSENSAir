"use client";

import React, { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import HTMLFlipBook from "react-pageflip";
import Image from "next/image";

const FlipBook = HTMLFlipBook as unknown as React.ComponentType<any>;

type FlipPageProps = {
  src: string;
  alt: string;
};

const FlipPage = forwardRef<HTMLDivElement, FlipPageProps>(
  ({ src, alt }, ref) => {
    return (
      <div
        ref={ref}
        className="flex h-full w-full items-center justify-center bg-white"
      >
        <div className="relative h-full w-full overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <Image
            src={src}
            alt={alt}
            fill
            unoptimized
            className="object-contain"
            sizes="(max-width: 768px) 100vw, 50vw"
            priority={false}
          />
        </div>
      </div>
    );
  }
);

FlipPage.displayName = "FlipPage";

type UserManualFlipbookProps = {
  totalPages: number;
};

export default function UserManualFlipbook({
  totalPages,
}: UserManualFlipbookProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const fitWidth = Math.floor(height * 595 / 842);
      const pageWidth = Math.min(fitWidth, Math.floor(width >= 540 ? width / 2 : width));
      setSize({ width: pageWidth, height: Math.floor(pageWidth * 842 / 595) });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const pages = useMemo(() => {
    return Array.from({ length: totalPages }, (_, i) => ({
      pageNumber: i + 1,
      src: `/manual-v2-pages/page-${i + 1}.jpg?v=6`,
      alt: `Manual page ${i + 1}`,
    }));
  }, [totalPages]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center bg-gray-50 px-2 pb-2">
      <div className="shrink-0 py-1 text-xs text-gray-600">
        Page {currentPage} of {totalPages}
      </div>

      <div ref={stageRef} className="flex w-full min-h-0 flex-1 items-center justify-center overflow-hidden">
        {size.width > 0 && (
          <FlipBook
            key={`${size.width}x${size.height}`}
            width={size.width}
            height={size.height}
            size="fixed"
            showCover={true}
            mobileScrollSupport={true}
            drawShadow={true}
            flippingTime={700}
            usePortrait={true}
            startPage={currentPage - 1}
            onFlip={(e: any) => setCurrentPage(e.data + 1)}
          >
            {pages.map((page) => (
              <FlipPage
                key={page.pageNumber}
                src={page.src}
                alt={page.alt}
              />
            ))}
          </FlipBook>
        )}
      </div>
    </div>
  );
}
