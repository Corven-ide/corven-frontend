import { describe, expect, it } from 'vitest';

import { workspaceErrorText } from './WorkspaceStartup';
import { ApiError } from '../../../lib/api-client';

describe('workspaceErrorText', () => {
    it('explains a workspace that is missing or owned by another account', () => {
        const signedIn = workspaceErrorText(new ApiError('Workspace not found', 404), false);
        expect(signedIn.title).toBe('Workspace not found');
        expect(signedIn.body).toMatch(/another Corven account/);

        expect(workspaceErrorText(new ApiError('Workspace not found', 404), true).body).toMatch(/guest session/);
    });

    it('never shows "Internal server error"', () => {
        const text = workspaceErrorText(new ApiError('Internal server error', 400), false);
        expect(text.body).toBe('Please try again.');
    });

    it('shows other errors as they are', () => {
        expect(workspaceErrorText(new ApiError('Timed out', 504), false)).toEqual({ title: 'Couldn’t load this workspace', body: 'Timed out' });
    });
});
