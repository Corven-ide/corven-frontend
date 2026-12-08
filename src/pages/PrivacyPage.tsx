// src/pages/PrivacyPage.tsx
//
// Public privacy policy (no sign-in). Linked from the landing page footer and
// from the Corven Claude plugin's manifest (privacyPolicyUrl), so keep the
// /privacy path stable. Update EFFECTIVE_DATE whenever the text changes.

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

const EFFECTIVE_DATE = '7 December 2026';
const CONTACT = 'privacy@corvanide.space';

export default function PrivacyPage() {
    return (
        <div className="min-h-screen bg-surface text-on-surface">
            <header className="border-b border-outline-variant/30">
                <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
                    <Link to="/" className="text-[15px] font-semibold tracking-tight text-on-surface">Corven</Link>
                    <Link to="/dashboard" className="text-[13px] text-on-surface-variant hover:text-on-surface">Open IDE</Link>
                </div>
            </header>

            <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
                <h1 className="text-[26px] font-semibold tracking-tight">Privacy policy</h1>
                <p className="mt-2 text-[13px] text-on-surface-variant">Effective {EFFECTIVE_DATE}</p>

                <p className={para}>
                    This policy explains what Corven collects when you use the Corven IDE at corvanide.space, the Corven MCP
                    server and Claude plugin, and Corven Connect, what we do with it, and the choices you have. Questions or
                    requests: <Mail />.
                </p>

                <Section title="What we collect">
                    <ul className={list}>
                        <Item label="Account details">
                            Your name; your email address and a hashed password if you sign up with email; your Google account
                            ID if you sign in with Google; your CKB wallet address if you sign in with a wallet; and, if you
                            joined through an event link, the event's name.
                        </Item>
                        <Item label="Guest sessions">
                            You can use the IDE without an account. A guest session gets an account record with no name or
                            email, and its workspaces are temporary.
                        </Item>
                        <Item label="Workspace contents">
                            The files you create or upload, and the commands, builds, tests and their output that you run in a
                            workspace. Each workspace has its own private CKB devnet and, if you start them, Fiber nodes; their
                            chain data lives in the workspace.
                        </Item>
                        <Item label="Activity records">
                            A record of key events, such as creating a workspace, a build or test and its exit code, a contract
                            deployment and its transaction, a Fiber channel becoming ready, or a Fiber payment succeeding. These
                            records never contain your files.
                        </Item>
                        <Item label="Wallets we hold for you">
                            If you create a wallet in Corven, we keep its private key encrypted (AES-256-GCM, under a key that
                            is not stored with the database) so the IDE can sign transactions for you. You can export it.
                        </Item>
                        <Item label="Access tokens">
                            When you create an MCP access token we show it once and keep only a SHA-256 hash of it, plus its
                            name, when it was last used, and when it expires.
                        </Item>
                        <Item label="Community posts">
                            Posts, comments and votes you make in the community tab.
                        </Item>
                        <Item label="AI assistant">
                            When you ask the IDE assistant a question, your message and the context you include (the open file,
                            selected code, or build, test or terminal output) are sent to answer it. We don't store these
                            conversations on our servers; the IDE keeps your chat history in your browser, and you can clear it
                            in Settings.
                        </Item>
                        <Item label="Corven Connect">
                            If you sign in to an app that uses Corven Connect, we keep the sign-in identities you use (phone
                            number, email address, Google account or your own wallet address), your passkeys' public keys, your
                            sessions, and the wallets and signatures for that app. Wallets Corven creates for you are encrypted
                            the same way as above; if you sign in with your own wallet we hold no keys for you.
                        </Item>
                        <Item label="Technical data">
                            Your IP address, used to rate-limit sign-ins and requests and to keep the service secure, and
                            server logs about requests and errors.
                        </Item>
                    </ul>
                </Section>

                <Section title="The Corven MCP server and Claude plugin">
                    <p className={para}>
                        The Corven Claude plugin connects Claude to the Corven MCP server using an access token you create in
                        Settings. When Claude uses a Corven tool, the request goes from Claude to our server with your token, and
                        the tool works on your workspaces like the IDE does: it can read and write files, run builds, tests and
                        commands, use your devnet and run Fiber nodes. The results go back to Claude. What Claude does with them
                        is covered by Anthropic's privacy policy, not this one. You can revoke a token at any time in Settings,
                        and it stops working at once.
                    </p>
                </Section>

                <Section title="How we use it">
                    <ul className={list}>
                        <li>To run the IDE, your workspaces, devnets and Fiber nodes, and the features you ask for.</li>
                        <li>To sign you in and keep your account and workspaces secure.</li>
                        <li>To answer your questions to the AI assistant.</li>
                        <li>To fix problems and improve Corven.</li>
                        <li>To publish anonymous usage numbers on the impact page.</li>
                    </ul>
                    <p className={para}>We don't sell your data, show ads, or use third-party analytics or advertising trackers.</p>
                </Section>

                <Section title="What is public">
                    <ul className={list}>
                        <li>Your community posts and comments, with your display name.</li>
                        <li>
                            The <Link to="/impact" className={link}>impact page</Link>, which shows platform usage with each account
                            under an anonymous label. It never shows names, email addresses, wallet addresses or workspace names.
                            It may show the event an account signed up through and links to public testnet transactions.
                        </li>
                        <li>
                            Anything you deploy to CKB testnet or mainnet, which is public on the blockchain and can't be deleted.
                            Your private devnet is not public.
                        </li>
                    </ul>
                </Section>

                <Section title="Services we use">
                    <p className={para}>We share data only with providers that run parts of Corven for us:</p>
                    <ul className={list}>
                        <li><strong>Anthropic</strong>: powers the AI assistant and receives what you send to it.</li>
                        <li><strong>Google</strong>: Google sign-in, if you choose it, and the web fonts the site loads.</li>
                        <li><strong>Twilio</strong>: sends sign-in codes by text message for Corven Connect.</li>
                        <li><strong>Cloudinary</strong>: hosts some images on the website.</li>
                    </ul>
                    <p className={para}>
                        Loading fonts and images from these providers shares your IP address with them. We may also disclose
                        data if the law requires it.
                    </p>
                </Section>

                <Section title="How long we keep it">
                    <ul className={list}>
                        <li>
                            Temporary workspaces, including all guest workspaces, are deleted after 24 hours without use.
                        </li>
                        <li>Other workspaces stay until you delete them.</li>
                        <li>Access tokens stop working when you revoke them or when they expire.</li>
                        <li>
                            Your account and its data stay until you ask us to delete it. Email <Mail /> from the address on your
                            account. Data already on a public blockchain can't be removed.
                        </li>
                    </ul>
                </Section>

                <Section title="Your browser">
                    <p className={para}>
                        Corven stores your sign-in session, editor preferences and AI chat history in your browser's local
                        storage. We don't use advertising or tracking cookies.
                    </p>
                </Section>

                <Section title="Security">
                    <p className={para}>
                        We use HTTPS, hash passwords and access tokens, encrypt the wallet keys we hold, and keep each workspace
                        in its own container. No system is perfectly secure, so keep your access tokens private and revoke any
                        you no longer use.
                    </p>
                </Section>

                <Section title="Your choices">
                    <p className={para}>
                        You can ask us for a copy of your data, to correct it, or to delete it, by emailing <Mail />. You can
                        delete workspaces, revoke access tokens and clear your AI chat history yourself in the IDE.
                    </p>
                </Section>

                <Section title="Children">
                    <p className={para}>Corven is not meant for children under 13, and we don't knowingly collect their data.</p>
                </Section>

                <Section title="Changes">
                    <p className={para}>
                        If we change this policy we'll update it here and change the effective date at the top.
                    </p>
                </Section>
            </main>
        </div>
    );
}

const para = 'mt-3 text-[14px] leading-[1.7] text-on-surface-variant';
const list = 'mt-3 list-disc space-y-2 pl-5 text-[14px] leading-[1.7] text-on-surface-variant';
const link = 'text-on-surface underline underline-offset-2 hover:text-primary';

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="mt-9">
            <h2 className="text-[17px] font-semibold tracking-tight text-on-surface">{title}</h2>
            {children}
        </section>
    );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
    return (
        <li>
            <strong className="font-medium text-on-surface">{label}.</strong> {children}
        </li>
    );
}

function Mail() {
    return <a href={`mailto:${CONTACT}`} className={link}>{CONTACT}</a>;
}
