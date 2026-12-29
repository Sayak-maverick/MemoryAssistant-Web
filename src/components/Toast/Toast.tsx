import React from 'react';
import { CheckIcon, CloseIcon } from '../Icons/Icons';
import './Toast.css';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'success' | 'info' | 'danger';
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast-item toast-${toast.tone || 'success'}`}>
          <span className="toast-icon">
            <CheckIcon size={15} />
          </span>
          <span className="toast-text">{toast.text}</span>
          <button
            type="button"
            className="toast-dismiss"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
          >
            <CloseIcon size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};

export default ToastContainer;
