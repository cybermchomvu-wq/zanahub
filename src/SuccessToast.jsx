import { useEffect } from 'react';
import './SuccessToast.css';

export default function SuccessToast({ message, onClose }) {
  useEffect(() => {
    if (!message) return undefined;

    const timer = window.setTimeout(onClose, 2800);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);

  if (!message) return null;

  return (
    <div className="zana-success-toast" role="status" aria-live="polite">
      <div className="zana-success-icon">
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <circle className="zana-check-circle" cx="26" cy="26" r="23" />
          <path className="zana-check-mark" d="M14 27 L22 35 L39 17" />
        </svg>
      </div>
      <span>{message}</span>
    </div>
  );
}
