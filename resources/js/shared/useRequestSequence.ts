import { useCallback, useEffect, useMemo, useRef } from 'react';

export function useRequestSequence() {
    const sequence = useRef(0);
    const begin = useCallback(() => ++sequence.current, []);
    const isCurrent = useCallback((requestId: number) => sequence.current === requestId, []);

    useEffect(() => () => {
        sequence.current += 1;
    }, []);

    return useMemo(() => ({ begin, isCurrent }), [begin, isCurrent]);
}
