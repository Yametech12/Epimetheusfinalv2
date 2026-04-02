import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

interface TooltipProps {
  children: React.ReactNode;
  term: string;
  definition: string;
}

export default function Tooltip({ children, term, definition }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [coords, setCoords] = useState({ x: 0, y: 0, align: 'center' as 'center' | 'left' | 'right' });
  const triggerRef = useRef<HTMLSpanElement>(null);

  const updatePosition = () => {
    if (triggerRef.current && isVisible) {
      const rect = triggerRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      
      // Check viewport boundaries
      const viewportWidth = window.innerWidth;
      const tooltipMaxWidth = 320; // max-w-xs is 20rem = 320px
      const halfWidth = tooltipMaxWidth / 2;
      
      let align: 'center' | 'left' | 'right' = 'center';
      let x = centerX;

      if (centerX - halfWidth < 16) {
        // Too close to left edge
        align = 'left';
        x = Math.max(16, rect.left);
      } else if (centerX + halfWidth > viewportWidth - 16) {
        // Too close to right edge
        align = 'right';
        x = Math.min(viewportWidth - 16, rect.right);
      }

      setCoords({
        x,
        y: rect.top - 8, // 8px gap above the element
        align
      });
    }
  };

  useEffect(() => {
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isVisible]);

  return (
    <>
      <span
        ref={triggerRef}
        className="relative inline-block cursor-help border-b border-dashed border-accent-primary/50 text-accent-primary hover:text-accent-secondary transition-colors"
        onMouseEnter={() => {
          setIsVisible(true);
          // Small delay to ensure DOM is ready before calculating position
          setTimeout(updatePosition, 0);
        }}
        onMouseLeave={() => setIsVisible(false)}
        onFocus={() => {
          setIsVisible(true);
          setTimeout(updatePosition, 0);
        }}
        onBlur={() => setIsVisible(false)}
        tabIndex={0}
      >
        {children}
      </span>
      {isVisible && createPortal(
        <div
          style={{
            position: 'fixed',
            left: coords.x,
            top: coords.y,
            transform: `translate(${coords.align === 'left' ? '0' : coords.align === 'right' ? '-100%' : '-50%'}, -100%)`,
            zIndex: 9999,
          }}
          className="pointer-events-none w-max max-w-[calc(100vw-32px)] sm:max-w-xs p-3 rounded-xl bg-mystic-900 border border-white/10 shadow-xl shadow-black/50"
        >
          <div className="text-sm font-bold text-accent-primary mb-1">{term}</div>
          <div className="text-xs text-slate-300 leading-relaxed">{definition}</div>
          
          {/* Tooltip Arrow */}
          <div 
            className="absolute -bottom-2 border-8 border-transparent border-t-mystic-900"
            style={{ 
              filter: 'drop-shadow(0 1px 0 rgba(255,255,255,0.1))',
              left: coords.align === 'left' ? '16px' : coords.align === 'right' ? 'calc(100% - 32px)' : '50%',
              transform: coords.align === 'center' ? 'translateX(-50%)' : 'none'
            }}
          />
        </div>,
        document.body
      )}
    </>
  );
}
