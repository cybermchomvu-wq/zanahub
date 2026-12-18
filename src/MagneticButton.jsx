import { useEffect, useRef } from 'react';

export default function MagneticButton({
  children,
  className = '',
  strength = 0.22,
  ...props
}) {
  const buttonRef = useRef(null);

  useEffect(() => {
    const button = buttonRef.current;

    if (!button) return;

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    if (!finePointer.matches || reducedMotion.matches) return;

    let frame = null;

    const handleMove = (event) => {
      const rect = button.getBoundingClientRect();
      const x = event.clientX - (rect.left + rect.width / 2);
      const y = event.clientY - (rect.top + rect.height / 2);

      cancelAnimationFrame(frame);

      frame = requestAnimationFrame(() => {
        button.style.transform =
          `translate3d(${x * strength}px, ${y * strength}px, 0)`;
      });
    };

    const reset = () => {
      cancelAnimationFrame(frame);
      button.style.transform = '';
    };

    button.addEventListener('pointermove', handleMove);
    button.addEventListener('pointerleave', reset);
    button.addEventListener('blur', reset);

    return () => {
      cancelAnimationFrame(frame);
      button.removeEventListener('pointermove', handleMove);
      button.removeEventListener('pointerleave', reset);
      button.removeEventListener('blur', reset);
      button.style.transform = '';
    };
  }, [strength]);

  return (
    <button
      ref={buttonRef}
      className={`magnetic-button ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
