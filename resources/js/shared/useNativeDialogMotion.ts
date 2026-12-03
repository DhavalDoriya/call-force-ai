import * as React from 'react';

type NativeDialogMotionOptions = {
    unmountWhenClosed?: boolean;
};

export function useNativeDialogMotion(open: boolean, { unmountWhenClosed = false }: NativeDialogMotionOptions = {}) {
    const dialogRef = React.useRef<HTMLDialogElement>(null);
    const wasOpen = React.useRef(false);
    const finishClose = React.useRef<() => void>(() => undefined);
    const [mounted, setMounted] = React.useState(open || !unmountWhenClosed);
    const [closing, setClosing] = React.useState(false);

    React.useEffect(() => {
        const dialog = dialogRef.current;

        if (open) {
            setMounted(true);
            setClosing(false);
            if (!dialog) return;
            if (!dialog.open) dialog.showModal();
            wasOpen.current = true;
            return;
        }

        if (!dialog) return;

        if (!wasOpen.current) {
            if (unmountWhenClosed) setMounted(false);
            return;
        }

        setClosing(true);
        const fallbackTimer = window.setTimeout(() => finishClose.current(), 320);

        return () => window.clearTimeout(fallbackTimer);
    }, [open, mounted, unmountWhenClosed]);

    React.useEffect(() => {
        finishClose.current = () => {
            const dialog = dialogRef.current;
            if (dialog?.open) dialog.close();
            wasOpen.current = false;
            setClosing(false);
            if (unmountWhenClosed) setMounted(false);
        };
    }, [unmountWhenClosed]);

    React.useEffect(() => () => {
        const dialog = dialogRef.current;
        if (dialog?.open) dialog.close();
    }, []);

    const onAnimationEnd = React.useCallback((event: React.AnimationEvent<HTMLDialogElement>): void => {
        if (event.target === event.currentTarget && closing) finishClose.current();
    }, [closing]);

    return { dialogRef, mounted, closing, onAnimationEnd };
}
