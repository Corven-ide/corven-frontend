import { beforeEach, describe, expect, it } from 'vitest';

import { captureCohortFromUrl, cohortHeader, currentCohort, normalizeCohort } from './cohort';

describe('cohort', () => {
    beforeEach(() => localStorage.clear());

    it('normalizes tags and rejects anything else', () => {
        expect(normalizeCohort(' Thika-2026 ')).toBe('thika-2026');
        expect(normalizeCohort('<script>')).toBeNull();
        expect(normalizeCohort('')).toBeNull();
    });

    it('captures ?cohort= and sends it as a header until it expires', () => {
        captureCohortFromUrl('?cohort=thika-2026&x=1');
        expect(currentCohort()).toBe('thika-2026');
        expect(cohortHeader()).toEqual({ 'X-Corven-Cohort': 'thika-2026' });
        expect(currentCohort(Date.now() + 4 * 24 * 60 * 60 * 1000)).toBeNull();
        expect(cohortHeader()).toEqual({});
    });

    it('ignores invalid tags', () => {
        captureCohortFromUrl('?cohort=bad%20tag');
        expect(currentCohort()).toBeNull();
    });
});
