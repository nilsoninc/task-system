'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';

interface InfoTooltipProps {
  title?: string;
  content: React.ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

export const InfoTooltip: React.FC<InfoTooltipProps> = ({
  title,
  content,
  align = 'left',
  className = '',
}) => {
  const [isPinned, setIsPinned] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isOpen = isPinned || isHovered;

  useEffect(() => {
    setMounted(true);
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const updatePosition = useCallback(() => {
    if (!wrapperRef.current || typeof window === 'undefined') return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 8;

    const tooltipRect = tooltipRef.current?.getBoundingClientRect();
    const tooltipWidth = tooltipRect?.width || Math.min(320, vw - margin * 2);
    const tooltipHeight = tooltipRect?.height || 140;

    let left: number;
    let top: number = rect.top - 6;

    if (align === 'right') {
      // Explicit right-align (extends leftward), flip right if clipped on the left
      const candidateLeft = rect.left - tooltipWidth - gap;
      if (candidateLeft >= margin) {
        left = candidateLeft;
      } else {
        left = Math.min(rect.right + gap, vw - tooltipWidth - margin);
      }
    } else {
      // Default: open on the right side of the info icon
      const rightSideLeft = rect.right + gap;
      if (rightSideLeft + tooltipWidth <= vw - margin) {
        left = rightSideLeft;
      } else if (rect.left - tooltipWidth - gap >= margin) {
        // Flip left if near right edge of viewport
        left = rect.left - tooltipWidth - gap;
      } else {
        // Narrow screens: place below icon and clamp horizontally
        left = Math.max(margin, Math.min(rect.left, vw - tooltipWidth - margin));
        top = rect.bottom + gap;
      }
    }

    left = Math.max(margin, Math.min(left, vw - tooltipWidth - margin));

    // If tooltip overlaps the icon horizontally (e.g. clamped on narrow screen), shift below/above icon
    const overlapsHorizontally = left < rect.right + 2 && left + tooltipWidth > rect.left - 2;
    if (overlapsHorizontally) {
      top = rect.bottom + gap;
      if (top + tooltipHeight > vh - margin && rect.top - tooltipHeight - gap >= margin) {
        top = rect.top - tooltipHeight - gap;
      }
    }

    top = Math.max(margin, Math.min(top, vh - tooltipHeight - margin));
    setCoords({ top, left });
  }, [align]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isPinned) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTrigger = wrapperRef.current?.contains(target);
      const inTooltip = tooltipRef.current?.contains(target);
      if (!inTrigger && !inTooltip) {
        setIsPinned(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isPinned]);

  const handleMouseEnter = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setIsHovered(false);
    }, 100);
  };

  const tooltipNode = isOpen && mounted ? createPortal(
    <div
      ref={tooltipRef}
      role="tooltip"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: coords ? `${coords.top}px` : '-9999px',
        left: coords ? `${coords.left}px` : '-9999px',
        visibility: coords ? 'visible' : 'hidden',
        zIndex: 9999,
      }}
      className="w-72 sm:w-80 bg-zinc-950 text-white border border-zinc-800 rounded-2xl p-3.5 shadow-2xl text-left text-[11px] leading-relaxed"
    >
      <div className="flex items-start justify-between gap-2 mb-1.5 pb-1.5 border-b border-zinc-800">
        <span className="font-extrabold text-brand-400 text-xs flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{title || 'Card Information'}</span>
        </span>
        {isPinned && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsPinned(false);
              setIsHovered(false);
            }}
            className="text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Close info"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="text-zinc-200 space-y-1 font-normal">{content}</div>
    </div>,
    document.body
  ) : null;

  return (
    <div
      ref={wrapperRef}
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={title ? `Information about ${title}` : 'Card information'}
        onClick={(e) => {
          e.stopPropagation();
          setIsPinned((prev) => !prev);
        }}
        className="w-5 h-5 rounded-full inline-flex items-center justify-center text-zinc-500 hover:text-brand-600 hover:bg-orange-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        title={title || 'Click or hover for details'}
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {tooltipNode}
    </div>
  );
};
