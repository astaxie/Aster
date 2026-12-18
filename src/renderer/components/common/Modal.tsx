import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import {
  createModalEscapeLayerId,
  isDismissEscapeEvent,
  isTopModalEscapeLayer,
  registerModalEscapeLayer,
  unregisterModalEscapeLayer,
} from './modalEscape';

interface ModalProps {
  isOpen?: boolean;
  onClose: () => void;
  /**
   * Opt-in Escape handling. Runs only while this modal is the topmost one, so a
   * dialog opened inside another modal dismisses itself without closing the
   * modal behind it. Pass `onClose` when Escape should simply close the modal.
   */
  onEscape?: () => void;
  className?: string;
  overlayClassName?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  children: React.ReactNode;
}

/**
 * Modal — A base modal overlay component with correct close-on-backdrop behavior.
 *
 * Only closes when the user clicks the backdrop directly (mousedown + mouseup both on backdrop).
 * Dragging text from inside the modal to outside will NOT close the modal.
 */
const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  onEscape,
  className,
  overlayClassName,
  onClick,
  children,
}) => {
  const backdropPress = useRef<{ screenX: number; screenY: number } | null>(null);
  const layerIdRef = useRef<number | null>(null);
  if (layerIdRef.current === null) {
    layerIdRef.current = createModalEscapeLayerId();
  }
  const layerId = layerIdRef.current;
  const onEscapeRef = useRef(onEscape);
  const escapeEnabled = Boolean(onEscape);
  const isVisible = isOpen !== false;

  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    if (!isVisible) return undefined;
    registerModalEscapeLayer(layerId);
    return () => unregisterModalEscapeLayer(layerId);
  }, [isVisible, layerId]);

  useEffect(() => {
    if (!isVisible || !escapeEnabled) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isDismissEscapeEvent(event)) return;
      if (!isTopModalEscapeLayer(layerId)) return;
      // Mark the press as handled so outer listeners keep their overlays open.
      event.preventDefault();
      onEscapeRef.current?.();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isVisible, escapeEnabled, layerId]);

  if (!isVisible) return null;

  const modal = (
    <div
      data-app-modal
      className={overlayClassName ?? 'fixed inset-0 z-50 flex items-center justify-center bg-black/50'}
      onMouseDown={(e) => {
        backdropPress.current = e.target === e.currentTarget ? { screenX: e.screenX, screenY: e.screenY } : null;
      }}
      onClick={(e) => {
        const press = backdropPress.current;
        backdropPress.current = null;
        if (!press || e.target !== e.currentTarget) return;
        // WebKit can deliver a click after moving the window at the same client coordinates.
        if (e.currentTarget.classList.contains('draggable') && Math.hypot(e.screenX - press.screenX, e.screenY - press.screenY) > 5) return;
        onClose();
      }}
    >
      <div
        className={`non-draggable ${className ?? ''}`}
        onMouseDown={(e) => { backdropPress.current = null; e.stopPropagation(); }}
        onClick={(e) => { e.stopPropagation(); onClick?.(e); }}
      >
        {children}
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return modal;
  }

  return createPortal(modal, document.body);
};

export default Modal;
