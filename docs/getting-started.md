# Getting started with Corven

Corven is a browser IDE for Nervos CKB smart contracts and Fiber payment channels. Every workspace is a cloud container. It has a Rust toolchain set up for CKB's RISC-V target and its own private CKB devnet. You don't install anything locally. This guide takes you from opening the site to these four results:

- a contract built and tested;
- the contract deployed to the devnet and to CKB testnet;
- a Fiber payment between two nodes;
- the workspace driven from an AI coding assistant.

Set aside about 30 minutes. All the work uses test funds.

## 1. Sign in

Open [corvanide.space](https://corvanide.space). Pick one of three ways in:

- **Wallet.** Connect a CKB wallet such as JoyID through CCC. You sign a one-time message, and no transaction is sent. Your wallet then signs your testnet deployments.
- **Google.** Sign in with a Google account. Corven gives you a testnet wallet that it manages, so you can deploy to testnet without your own wallet.
- **Guest.** Try Corven without an account. A guest workspace is temporary and is deleted 24 hours after its last use. A guest can't create MCP access tokens. Connect a wallet or sign in later to keep your work.

## 2. Create a workspace

On the dashboard, choose **New workspace**. Give it a name and pick a template:

| Template | What you get |
| --- | --- |
| Hello world | The minimal contract from `cryptape/ckb-script-templates`. A clean starting point. |
| Fungible token (sUDT) | A token type script: the issuer mints, holders transfer, amounts can never grow. Comes with tests. |
| Time lock | A lock script that keeps CKB locked until a block number, then lets its owner spend it. Comes with tests. |
| Fiber: first payment | Scripts that open a Fiber channel, create an invoice and pay it. |
| Fiber: multi-hop payment | Scripts that route a payment through a middle node, which earns a fee. |

Every template is pre-built inside the runtime image, so your first build reuses cached artifacts instead of compiling from scratch. Tick **Temporary** if you only want to experiment; the workspace is then deleted a day after you stop using it.

A new workspace takes under a minute to start. When it's running, the IDE opens.

## 3. Find your way around the IDE

The **activity bar** down the left side switches between views:

- **Explorer.** The project's files. The project folder is `ckb-rust-script/`. Contracts live in `contracts/<name>/src/main.rs` and tests in `tests/src/tests.rs`.
- **Devnet.** The workspace's private CKB chain: whether it's running, its funded test accounts, an RPC console, and the system scripts already deployed on it.
- **Fiber.** Payment channel nodes on that devnet. See step 7.
- **Build**, **Tests** and **Deploy.** These open their panels at the bottom of the window.
- **Claude assistant.** An AI pair programmer that can read your files and explain build errors.

The editor is Monaco, the editor inside VS Code, with Rust syntax highlighting. Next to it is a real terminal (bash) in the workspace container. Any command you'd run locally works there: `make build`, `cargo test`, `ckb-debugger`, `git`.

## 4. Build and test

Open `contracts/hello-world/src/main.rs`. A CKB script is a RISC-V program: it reads the transaction it belongs to through syscalls and returns `0` to accept it or an error code to reject it.

Choose **Build** in the activity bar. Corven runs `make build` in the project folder. The panel streams the compiler output, and a successful build writes `build/release/hello-world`, the RISC-V binary that goes on chain.

Next choose **Tests**. This runs `make test`, the project's `ckb-testtool` tests, which build transactions in memory and run the script against them with the real CKB VM. The sUDT and Time lock templates include tests that pass and tests that are expected to fail. Read them to see how a script refuses a bad transaction.

A good first exercise is to break the contract on purpose. In the Time lock template, change the comparison against the lock height and run the tests again. The failing test tells you which rule you broke.

If a build fails, the error opens in the Build panel. Ask the assistant to explain it; it sees the same output you do.

## 5. Deploy to the devnet

Open **Devnet** and start the chain if it's off. Each workspace's devnet is private: only your workspace can reach it, and resetting it costs nothing.

Open **Deploy**, choose the contract and choose **Devnet**. A devnet test account pays for the deployment, so it's one click. The Deployments list shows the transaction hash, the code hash and a ready-made snippet for using the script with CCC.

Turn on **Upgradable (Type ID)** to deploy behind a Type ID. Redeploying then keeps the same type hash, so anything that references your script keeps working after an upgrade.

## 6. Deploy to CKB testnet

Switch the Deploy panel to **Testnet**. Corven builds the deployment transaction in your browser. Then one of two things signs it:

- your connected wallet (CCC), or
- your Corven testnet wallet, for Google accounts without a connected wallet.

The panel shows how much CKB the deployment needs and your balance. For testnet CKB, use the [Nervos faucet](https://faucet.nervos.org). When the transaction confirms, the Deployments list links to it on the [testnet explorer](https://testnet.explorer.nervos.org).

## 7. Send a Fiber payment

Fiber is CKB's payment channel network. Two parties lock CKB (or a token) in a channel on chain. After that they can pay each other off chain instantly, as many times as they like. Payments can also hop across several channels to reach someone you have no direct channel with.

Open **Fiber** in the activity bar:

1. **Start Fiber.** Pick an FNN version (0.9.0, 0.10.1 or 0.11.0-rc2) and how many nodes to run (2 to 6). Corven starts the devnet if needed, funds each node, and connects them as peers. This takes up to a few minutes.
2. **Open a channel.** Choose *From* node 1, *To* node 2, and a funding amount of at least 200 CKB. Corven connects the nodes, opens the channel and waits for the funding transaction to confirm.
3. **Create an invoice** on node 2 for, say, 10 CKB.
4. **Pay it** from node 1. The payment settles in about a second, and the channel balances under **Nodes** update. Node 1's side goes down by 10 CKB and node 2's goes up.

A new channel starts with all of its funds on the funder's side, so the funder is the one who can pay first. If a payment fails with "no path found", pay a smaller amount or pay in the direction the channel was funded.

To see the same flow as code, create a workspace from **Fiber: first payment** and run:

```bash
bash fiber/pay.sh
```

The **Fiber: multi-hop payment** template runs `fiber/multihop.sh` instead. It opens channels 1 → 2 → 3 and pays node 3 from node 1, and node 2 earns a routing fee. Both scripts call the nodes' JSON-RPC with `curl`. The helpers in `fiber/lib.sh` (`rpc`, `open_channel`, `invoice`, `pay`) are a starting point for your own apps. Inside the workspace, node N's RPC is at `http://ckb-node:<31713+N>`, so node 1 is at port `31714`.

## 8. Preview a web app

A dApp front end can run in the same workspace as its contracts. Start any web server in the terminal, bound to `0.0.0.0`, for example:

```bash
npm run dev -- --host 0.0.0.0
```

The port appears in the **Ports** panel with a preview link. Anyone you send the link to can open it while the workspace is running; they don't need a Corven account. Use relative URLs in your app so it works behind the preview address.

## 9. Use Corven from an AI assistant (MCP)

Corven runs an MCP server, so an AI coding assistant can drive your workspaces. It can list and start them, edit files, build, test, deploy to the devnet and run Fiber flows.

1. Open **Settings → MCP & Access Tokens** and create a token. Guests can't create tokens.
2. Settings shows the exact command for your client. For Claude Code it looks like this:

```bash
claude mcp add --transport http corven <Corven MCP URL from Settings> --header "Authorization: Bearer <your token>"
```

3. Ask the assistant something like *"Create a Corven workspace from the Time lock template, change the lock to 100 blocks, and run the tests."*

The Corven plugin for Claude Code adds skills that teach the assistant CKB and Fiber workflows. To install it, run this in Claude Code:

```bash
/plugin marketplace add Corven-ide/corven-claude-plugin
```

## Where to go next

- Rewrite the sUDT template's rules. Add a maximum supply, then write a test that proves minting past it fails.
- Use the multi-hop script to build a three-party payment app, with a web front end served through a preview link.
- Read the [CKB documentation](https://docs.nervos.org) for the cell model, and the [Fiber repository](https://github.com/nervosnetwork/fiber) for the full RPC.
- Changes to Corven are listed in the [release notes](https://github.com/Corven-ide/release-notes).

Found a bug or have an idea? Post it on Corven's community board, or open an issue in the release notes repository.
