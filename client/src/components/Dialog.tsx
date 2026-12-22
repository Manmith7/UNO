import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface DialogProps {
    title: string;
    icon?: ReactNode; // turns the title into a celebration banner
    children: ReactNode;
    onClose?: () => void; // leave out for dialogs that need an answer
}

export default function Dialog({ title, icon, children, onClose }: DialogProps) {
    const ref = useRef<HTMLDialogElement>(null);

    const headingRef = useRef<HTMLHeadingElement>(null);

    // Focus starts on the title: never on a button that Enter could set off,
    // and never far enough down to scroll the top out of view.
    useLayoutEffect(() => {
        const dialog = ref.current;
        const opener = document.activeElement;
        dialog?.showModal();
        headingRef.current?.focus();
        return () => {
            dialog?.close();
            if (opener instanceof HTMLElement) opener.focus();
        };
    }, []);

    return (
        <dialog
            ref={ref}
            aria-label={title}
            onCancel={e => { e.preventDefault(); onClose?.(); }}
            onKeyDown={e => { if (e.key === 'Escape' && !onClose) e.preventDefault(); }}
            // Browsers may still force it shut, for example on a repeated back gesture.
            onClose={() => { if (!onClose && ref.current?.isConnected && !ref.current.open) ref.current.showModal(); }}
            onClick={e => { if (e.target === ref.current) onClose?.(); }}
            className="panel m-auto w-[calc(100%-32px)] max-w-lg max-h-[88dvh] overflow-y-auto p-0 text-uno-ink"
        >
            <div className="p-5 sm:p-7">
                {icon}
                <div className="flex items-start justify-between gap-4 mb-4">
                    <h2 ref={headingRef} tabIndex={-1} className="min-w-0 wrap-anywhere text-2xl sm:text-3xl font-extrabold text-balance outline-none">{title}</h2>
                    {onClose && (
                        <button onClick={onClose} aria-label="Close" className="shrink-0 size-11 -mr-2 -mt-1 grid place-items-center rounded-xl hover:bg-uno-cream">
                            <X size={22} />
                        </button>
                    )}
                </div>
                {children}
            </div>
        </dialog>
    );
}
