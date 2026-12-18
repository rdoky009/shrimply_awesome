import type { ReactNode } from 'react';

interface ModalProps {
  title: ReactNode;
  onClose: () => void;
  size?: 'default' | 'wide' | 'xl';
  children: ReactNode;
}

const SIZE_CLASS: Record<NonNullable<ModalProps['size']>, string> = {
  default: 'modal-card',
  wide: 'modal-card modal-wide',
  xl: 'modal-card modal-xl',
};

export function Modal({ title, onClose, size = 'default', children }: ModalProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={SIZE_CLASS[size]} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="btn-small" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
