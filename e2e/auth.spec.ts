import { expect, test } from './support/fixtures';

test.describe('session', () => {
    test('landing page is public and "Open IDE" opens the dashboard as a guest', async ({ page, api }) => {
        await page.goto('/');

        await expect(page.getByRole('button', { name: 'Start building' }).first()).toBeVisible();
        expect(api.sent('POST', '/auth/guest')).toHaveLength(0);

        await page.getByRole('button', { name: 'Open IDE' }).click();

        await expect(page).toHaveURL(/\/dashboard$/);
        await expect(page.getByTestId('guest-banner')).toBeVisible();
        expect(api.sent('POST', '/auth/refresh')).not.toHaveLength(0);
        expect(api.sent('POST', '/auth/guest')).toHaveLength(1);
    });

    test('signed-out visitors get a guest session on the dashboard', async ({ page, api }) => {
        await page.goto('/dashboard');

        await expect(page).toHaveURL(/\/dashboard$/);
        await expect(page.getByTestId('guest-banner')).toBeVisible();
        expect(api.sent('POST', '/auth/guest')).toHaveLength(1);
    });

    test('falls back to sign-in when a guest session cannot start', async ({ page, api }) => {
        api.guestFailure = 429;

        await page.goto('/dashboard');

        await expect(page).toHaveURL(/\/auth$/);
        await expect(page.getByText('Corven never sees or stores your private keys.')).toBeVisible();
        expect(api.sent('GET', '/workspaces')).toHaveLength(0);
    });

    test('a returning user is signed back in from the refresh cookie', async ({ page, api }) => {
        api.signedIn = true;

        await page.goto('/dashboard');

        await expect(page.getByRole('heading', { name: 'Workspaces', level: 1 })).toBeVisible();
        await expect(page).toHaveURL(/\/dashboard$/);

        const [listRequest] = api.sent('GET', '/workspaces');
        expect(listRequest.authorization).toMatch(/^Bearer .+\..+\..+$/);
    });

    test('a revoked session ends up back at sign-in', async ({ page, api }) => {
        api.signedIn = true;
        await page.goto('/dashboard');
        await expect(page.getByRole('heading', { name: 'Workspaces', level: 1 })).toBeVisible();

        // Server-side logout from another device: every call now fails.
        api.revoked = true;
        await page.reload();

        await expect(page).toHaveURL(/\/auth$/);
    });
});
