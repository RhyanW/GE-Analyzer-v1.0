import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
    onClose: () => void;
    /** Accessible name for the dialog */
    label: string;
    children: React.ReactNode;
    /** Classes for the dialog box itself */
    className?: string;
    /** Classes for the backdrop (z-index, padding, alignment) */
    backdropClassName?: string;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Every open dialog, newest last, so Escape and Tab only act on the top one. */
const stack: string[] = [];

/**
 * A dialog rendered over the page: closes on Escape or a backdrop click, keeps Tab inside
 * itself, locks page scroll, and gives focus back to whatever opened it.
 */
const Modal: React.FC<ModalProps> = ({ onClose, label, children, className = '', backdropClassName = 'z-[2000] p-4' }) => {
    const id = useId();
    const boxRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        stack.push(id);
        const opener = document.activeElement as HTMLElement | null;
        const box = boxRef.current;
        // Focus the first field, or the dialog itself
        const first = box?.querySelector<HTMLElement>('[data-autofocus]') ?? box;
        first?.focus({ preventScroll: true });

        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const onKey = (e: KeyboardEvent) => {
            if (stack[stack.length - 1] !== id || !box) return;
            if (e.key === 'Escape') {
                e.stopPropagation();
                onCloseRef.current();
            } else if (e.key === 'Tab') {
                const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null);
                if (!items.length) return;
                const firstEl = items[0], lastEl = items[items.length - 1];
                if (e.shiftKey && (document.activeElement === firstEl || document.activeElement === box)) { e.preventDefault(); lastEl.focus(); }
                else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            stack.splice(stack.indexOf(id), 1);
            if (!stack.length) document.body.style.overflow = prevOverflow === 'hidden' ? '' : prevOverflow;
            opener?.focus?.({ preventScroll: true });
        };
    }, [id]);

    return createPortal(
        <div
            className={`fixed inset-0 flex items-center justify-center bg-black/75 backdrop-blur-sm animate-fade-in ${backdropClassName}`}
            onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div ref={boxRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={`outline-none ${className}`}>
                {children}
            </div>
        </div>,
        document.body
    );
};

export default Modal;
