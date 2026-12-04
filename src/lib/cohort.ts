// src/lib/cohort.ts
//
// Workshop links carry ?cohort=<tag> (e.g. /dashboard?cohort=thika-2026).
// The tag is kept for a few days and sent when a guest session starts or an
// account is created, so the public /impact page can report on one event.
// It is never used for anything else.

const KEY = 'corven.cohort';
const TTL_MS = 3 * 24 * 60 * 60 * 1000;
const COHORT = /^[a-z0-9][a-z0-9-]{0,39}$/;

export function normalizeCohort(value: string | null | undefined): string | null {
    const cohort = (value ?? '').trim().toLowerCase();
    return COHORT.test(cohort) ? cohort : null;
}

/** Stores ?cohort= from the current URL, if there is a valid one. */
export function captureCohortFromUrl(search = typeof window === 'undefined' ? '' : window.location.search): void {
    const cohort = normalizeCohort(new URLSearchParams(search).get('cohort'));
    if (!cohort) return;
    try {
        localStorage.setItem(KEY, JSON.stringify({ cohort, until: Date.now() + TTL_MS }));
    } catch {
        // Private mode / blocked storage: the tag is just not recorded.
    }
}

export function currentCohort(now = Date.now()): string | null {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return null;
        const saved = JSON.parse(raw) as { cohort?: string; until?: number };
        if (!saved.until || saved.until < now) {
            localStorage.removeItem(KEY);
            return null;
        }
        return normalizeCohort(saved.cohort);
    } catch {
        return null;
    }
}

/** Header for sign-up requests; empty when there is no cohort. */
export function cohortHeader(): Record<string, string> {
    const cohort = currentCohort();
    return cohort ? { 'X-Corven-Cohort': cohort } : {};
}
