import { useEffect, useRef } from 'react';

// Catches the browser's back button while `active` and calls `onBack` instead
// of leaving. It keeps a spare history entry for the same page to absorb it.
export function useBackGuard(active: boolean, onBack: () => void) {
    const callback = useRef(onBack);
    useEffect(() => { callback.current = onBack; }, [onBack]);

    useEffect(() => {
        if (!active) return;
        const addSpare = () => {
            if (!window.history.state?.backGuard) {
                window.history.pushState({ ...window.history.state, backGuard: true }, '');
            }
        };
        const onPop = () => {
            if (window.history.state?.backGuard) return; // moved forward onto the spare
            addSpare();
            callback.current();
        };
        addSpare();
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, [active]);
}
