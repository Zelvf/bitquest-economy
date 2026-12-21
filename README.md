# BitQuest

[Play Vale](https://bitquest-economy.opensa.workers.dev/) · [Play Ridge](https://bitquest-economy.opensa.workers.dev/?world=Ridge)

The live game reads Bitcoin mainnet block height through PublicNode. Transfers are locked, the BitQuest mint is blank, and all existing rewards remain nonredeemable game balances. With the external-wallet policy, receiver, Helius and vault already configured, activating the actual mint from the dashboard activates eligibility for new mining rewards. A wallet signature is required for each payment.

## Global pause

On the authenticated admin page choose **Pause game** to save and disconnect both worlds. The pause persists across restarts. Choose **Resume game** and refresh the player page to reconnect. Earlier simulated withdrawals can only be rejected to restore the game balance. No game funds can be transferred to Bitcoin.

| | Public game | Private regtest |
|---|---|---|
| Host | Cloudflare Worker and SQLite Durable Object | Node.js and Bitcoin Core on localhost |
| Deposits and withdrawals | Locked | Bitcoin Core transactions with one mined confirmation |
| Wallet | Nonredeemable credits | Separate linked regtest wallet funded with 100,000 test sats |
| Play | Two independent public worlds | One private world on this computer |

## Start playing

Choose a unique name using 3–16 letters, numbers or underscores, starting with a letter. Names are case-insensitive. Returning players can name their old character without losing its inventory. Your browser holds a session credential. Only the server can credit rewards or enforce uniqueness. There is no password recovery. Keep your site data private.

Find an orange ₿ block near camp or underground and break it with the sunpick. Each natural block credits 200 units once, displayed as 0.000002 BTC in the game. The world pool covers 1,000 rewarded blocks. Old balances remain unchanged. This is a game reward, never Bitcoin proof of work. The mined balance is separate from shop credits, trades, and the practice wallet. It cannot be topped up by a deposit.

In a private practice build only, press **V → Withdraw mined test sats**, or use the Escape menu. The public simulator provides an example regtest address and a simulated token holder. It never broadcasts Bitcoin or collects SOL. Review and confirm the simulation. In the private lab, mine at least 500 test sats, enter a regtest bcrt1q address and confirm. Bitcoin Core sends a transaction from an isolated mining wallet and mines one block. Check the receipt in History. The original Transfer tab moves only game credits and linked test funds.

## Token verification settings

The public setting is **mainnet-read-only**. The following instructions describe the isolated practice environment. No RPC or mint is needed. Practice always uses a fictional eligible holder. Nothing from this build may be redeemed for real assets.

For a separate devnet test deployment, edit the vars section in wrangler.jsonc. For the local server use the corresponding environment variables.

| Setting | Value |
| --- | --- |
| REWARD_MODE | devnet |
| BITQUEST_MINT | Public Solana devnet SPL token mint for BitQuest |
| DEVNET_RECEIVER | Public Solana devnet recipient account |
| SOLANA_RPC_URL | HTTPS devnet RPC endpoint. Set privately as a Worker secret or local environment variable. |

No Bitcoin mint exists. A mainnet mint cannot be validated on devnet. Missing or partial settings disable connected withdrawals. The verifier checks the devnet genesis hash, then totals the sender’s finalized token accounts against 1,000,000 whole tokens using the mint decimals. A request specifies a unique memo, receiver and 10,000–19,999 lamports of valueless devnet SOL. This is not a USD quote. Supply the finalized transaction signature within ten minutes on the same connection. The service checks the sender signed, the receiver gained exactly the amount, the memo matches and the token balance still qualifies. A wallet must support a plain text memo. No separate signed message is requested. This is a direct devnet transfer, not escrow. Connected mode still uses simulated BTC publicly or private regtest locally.

## Mainnet boundary

The checked-in mint is blank. Never paste a private key, seed or RPC password into this repository, the browser game or a chat. A funded address alone cannot sign. Before launch, review admin access, player account recovery, fraud controls, reserve coverage, fees, monitoring and applicable requirements. Keep Bitcoin Core RPC on a private host. Avoid collecting real verification payments.

## Try the economy

1. Open a desktop browser with WebGL 2. Press **V** to open the wallet. Choose **Transfer** and deposit 5,000 test sats. Your game balance starts at zero.
2. Have a friend join the same public world or open another tab. Press **M** for world links. Use the player number to send them 1,200 sats under **Transfer**. Reopen Transfer if they joined while it was open.
3. Choose **Market** to list two boards for 100 sats total. The game holds the boards until purchase or cancellation. A second player can buy them. The seller receives 98 sats and the pool gets 2. Items and payments settle together on the server. Listings survive disconnects.
4. Use Return credits to move at least 500 test sats to your linked test wallet. Open **History** for the latest 40 entries. Private regtest receipts show transaction IDs, block heights and fees. Only use the in-game controls. Direct payments to the displayed address are unsupported.
5. Click the game to explore. Press H for the field guide. The desktop controls follow the [Java Edition defaults](https://www.minecraft.net/en-us/article/minecraft-controls) for common actions.

| Action | Controls |
|---|---|
| Move, aim and jump | WASD, mouse, Space |
| Sprint forward | Left Ctrl while moving forward or double-tap W |
| Sneak with ledge protection | Hold left Shift |
| Mine or attack | Left mouse, hold to repeat |
| Place, use or trade | Right mouse, hold to repeat placement. Sneak to bypass the stall. |
| Pick matching block from hotbar | Middle mouse |
| Select hotbar slot | 1–9 or scroll |
| Inventory and crafting | E |
| World chat | T, Enter to send, Esc to cancel |
| Swap selected slot with offhand | F |
| Drop one block or entire stack | Q or Ctrl+Q. Tools stay equipped. Walk over a dropped stack to pick it up within five minutes of world time. |
| Player list, HUD, coordinates, camera | Hold Tab, F1, F3, F5 |
| Game menu | Escape. The shared world continues running. |
| BitQuest extras | G farm, V wallet and trading, C claim, R camp, M friends, H help |

Browser and OS shortcuts can take priority. Use double-tap W if Ctrl+W closes tabs. On some Mac keyboards hold Fn for function keys. There is no command console or Creative mode.

## Chat, inventory and crafting

Chat reaches everyone currently connected to your world. The server assigns each sender a player number, limits messages to 160 characters and accepts one message per second per connection. The browser keeps the latest 60 messages until refresh. Mutes last for this page session. The server saves no transcript. Chat is public, with no human moderation or content filter.

Press E for the 27 storage slots, nine hotbar slots, offhand, helm, vest and personal crafting grid. Drag or click to move stacks. Right-click to split or place one, Shift-click to move quickly, or hover and press 1–9 or F to swap. Ordinary stacks hold 64. Overflow remains in reserve until space opens. The hoe and crystal edge grant their effects while carried. Equip armor by moving it to the matching slot.

Arrange four cedar boards in the 2×2 grid or choose Workbench in the recipe book. Take the result and place it in your hotbar. Right-click unprotected ground to build it, then right-click the workbench to open a 3×3 grid. Shift-click the output to craft as many as the loaded grid allows. Unused materials return on close when space permits. Items held by the cursor or grid are excluded from trading. The server checks the actual world target and the inventory revision before applying a craft.

## Hosting the public simulator

The live game uses Cloudflare Workers static assets, a WebSocket endpoint and a SQLite-backed Durable Object. Cloudflare runs both public worlds independently of your computer. For your own copy, use Node 24 and npm ci, choose a unique Worker name in wrangler.jsonc, sign in with npx wrangler login, and deploy the game before the admin Worker. Keep the existing Worker name, binding, migration and object ID when updating a world you already host. Check account limits before publishing. A Git push alone does not deploy this project.

The public simulator uses PublicNode for a read-only block height check. Running the private regtest lab without a personal computer requires an always-on machine for Node and Core. Keep the lab private and use a secure remote connection or SSH forwarding to the loopback web port. Never publish wallet data or expose the RPC listener.

Each world starts with 1,000 reward sats. Enemies award 6, 9 or 14 sats. Sell amber for 5 or grain for 3. Collect a 20 sat daily bonus after a new kill, sale or harvest since the last claim, once per UTC day. Land costs 10. Market sales contribute 2% rounded down. Shop purchases and land fees replenish the pool. Rewards stop when funds are insufficient. Only deposits and withdrawals cross the private chain boundary.

## Local setup

Use Node.js 24, npm and Bitcoin Core 32.1. Set BITQUEST_CORE_BIN to the directory containing bitcoind if it is outside the original workspace. Keep your regular Bitcoin data separate.

```sh
npm ci
export BITQUEST_CORE_BIN="/path/to/bitcoin-32.1/bin"
node server.cjs
```

Visit http://127.0.0.1:18762/ and press V. On macOS the included command file opens the browser. Stop with Ctrl+C. The server runs its own isolated regtest node with networking disabled, local cookie authentication and a dedicated data directory. Wallets are created on first use. The game pauses briefly during private node operations. Deposits require 1,000 sats of headroom for fees, with only the actual fee deducted. A separate 100,000 sat allowance covers withdrawal fees. Game-credit transfers use a server-selected destination. The QR encodes the private deposit address for inspection.

Keep the entire data directory together and private. A pending order is recorded before broadcasting. After an interruption the server checks the original transaction by ID or unique wallet comment. If the outcome is ambiguous it stops settlement instead of resending. Preserve the data for inspection.

## Verification

```sh
npm test
node test/browser.cjs
```

The tests use disposable private nodes and directories. Browser tests use locally installed Chrome. For the simulator run the following in separate terminals, starting the Worker first.

```sh
npx wrangler dev --local --port 18763 -c wrangler.jsonc --var REWARD_MODE:practice
```

```sh
node test/controls.cjs http://127.0.0.1:18763
node test/protocol.cjs http://127.0.0.1:18763
node test/browser.cjs http://127.0.0.1:18763
node test/layout.cjs http://127.0.0.1:18763
node test/social.cjs http://127.0.0.1:18763
```

Use a fresh local world for terrain tests. The social test sends a chat message and places a workbench locally. Browser and protocol tests create player accounts and change test balances on the chosen host.

## Boundaries

Players create an account with a username (6–24 characters) and password (6–256 characters). Username lookup trims surrounding whitespace, normalizes NFC and ignores case. Passwords preserve spaces and case. Existing guests must register their old name once from a browser with the matching guest token. Shorter existing names are preserved. Never clear site data before migration. There is no password recovery.

The shared accounts table stores salted scrypt verifiers and session digests. Each login issues a 24-hour session and revokes the previous login. The browser uses sessionStorage for refreshes and reconnects. Use Esc → Log out to end a session. Back up the account database alongside world saves. The local Node server stores it under data/accounts.sqlite. The Cloudflare game stores it beside both worlds in the same Durable Object. Login throttling is in memory and resets on process restart.

Anyone can create more accounts. Each world supports eight simultaneous players and up to 120 saved public profiles, or 64 locally. Unclaimed terrain can be edited by others. There is no fraud protection for real money. History is bounded and is unsuitable for financial accounting. Free hosting has [usage limits](https://developers.cloudflare.com/durable-objects/platform/pricing/).

The public deployment uses worker.js, rules.js, accounts.js, rewards.js, messages.js, economy.js, server-map.js and public/. The private server and Bitcoin adapter are separate. Neither environment shares saves with the original game.

### Optional Helius balance lookup

Save the HTTPS mainnet endpoint privately as the Worker secret HELIUS_MAINNET_RPC_URL. Leave BITQUEST_MAINNET_MINT blank in wrangler.jsonc. Use the authenticated dashboard for activation. Never include a provider key in that file. Leave BITQUEST_MINT and SOLANA_RPC_URL for devnet only. The lookup alone cannot establish ownership. See external wallet activation below before setting the mint.

## Mainnet status

Press V and choose **Check Bitcoin mainnet**. The game sends only a fixed getblockchaininfo query to [PublicNode](https://bitcoin.publicnode.com/). The public Worker has no signer binding. The separate private signer uses disposable regtest fixtures exclusively. For local pause checks start the default game and admin Workers on loopback ports 18771 and 18772 respectively, then run node test/control.cjs with the local admin password on standard input.

## Admin deployment

Deploy the game before admin/wrangler.jsonc. Set ADMIN_CHECK only on the admin Worker as a Cloudflare secret. Missing configuration locks the page. The verifier format is a random 24-byte hex salt, a period and base64 PBKDF2-SHA256 of the password using the hex string as UTF-8 salt, 100000 iterations and 32 output bytes. Use a unique high-entropy password. Sign-in replaces the previous session and the session expires after 30 minutes. Keep local admin/.dev.vars out of Git.

For an isolated practice integration test add the TEST_SIGNER binding for class TestSigner in bitquest-test-signer to a temporary game config and run it with the signer config and practice mode, and the admin Worker separately with wrangler dev --local --port 18772 -c admin/wrangler.jsonc. Supply the local test password on standard input to node test/mining.cjs http://127.0.0.1:18763 http://127.0.0.1:18772 using a fresh local world. The test covers a refund, duplicate decision, reconnect and approval. The separate node signer/admin.cjs preview uses a temporary private Core regtest node and fictional examples only. Neither service needs a Bitcoin private key from the operator.

Each username has its own 20,000-unit allowance (0.0002 BTC) per rolling hour across linked characters in Vale and Ridge. A hundred new blocks reach that amount. Other players have independent allowances. This is a game balance only. The live server rejects withdrawals. Guest names cannot enforce one account per human.

The review simulator counts only approved amounts. Older entries are matched to receipts, with incomplete records conservatively blocking approvals until expiry. The unsigned planner requires a map of spent and reserved amounts keyed by lowercase username. Fees count against the separate daily budget and fee ceiling. No transaction is broadcast.

## Performance

Press Escape to select Auto, Low, Medium or High. Auto adjusts the 3D canvas resolution to sustained frame rate while preserving the HUD. Settings persist in that browser. F3 shows frame rate, estimated round-trip time from input acknowledgements and the active preset.

The public browser requests the compact WebSocket stream. The server still owns position, combat, inventory and all rewards. Each 50 ms tick sends movement and changed data. The browser replays recent controls for its camera and interpolates other entities. A reconnect starts from a complete snapshot. Older clients can still receive the original state messages.

With a fresh local game running on 127.0.0.1 port 18771, run `node test/perf.cjs --high --verify` to measure a spawn scene at 1280 × 800 with device scale 2. This checks local movement before a delayed input reaches the server, position reconciliation and the four graphics options. Run `node test/room.cjs` for an eight-connection local room. The reported bandwidth excludes protocol overhead. Results vary by scene, hardware and network.

## External wallet activation

The game Worker uses the external-wallet-v1 policy with mainnet-read-only RPC access. Configure BTC_VAULT_ADDRESS and SOLANA_MAINNET_RECEIVER privately on that Worker. These are public receiving addresses only. The checked-in BITQUEST_MAINNET_MINT is intentionally blank. With Helius and those settings in place, activating a valid mint enables new mining accrual and the approval flow. Treat mint activation as a financial launch. Never substitute a sample mint. Rotate any admin password previously shared in chat and test the chosen wallet before launch.

In /admin, paste the official public Solana mainnet address under **BitQuest mint** and choose **Check mint**. The server checks finalized mint data and program ownership through Helius. Verify the entire address independently because a valid mint can belong to another token. Within five minutes repeat the address and enter your admin password, then choose **Activate mint for both worlds**. The game checks the mint again and saves it once in its shared SQLite database. This persists across Worker deployments. Changing the active mint requires a separate migration. Connected players must refresh. Activation itself sends no funds.

1. Earned balances start at zero for the mint. Previous credits are ineligible. A player can request 2,000 to 20,000 sats to a lowercase native SegWit P2WPKH address. Holds and recently confirmed payments count toward the rolling 60-minute username allowance across both worlds. One person can still use several accounts.
2. Helius checks the player's finalized token balance against 1,000,000 whole tokens. An admin can decline and release the hold or reserve one confirmed ordinary vault output using its transaction ID and output index. Exclude collectibles. PublicNode checks the output and estimates the fee. A prepared payment returns at least 500 sats change to the vault and has a maximum 500 sat fee.
3. Only after funding and eligibility checks does the game show a unique memo and an exact 10,000–19,999 lamport nonrefundable transfer. This is a direct payment to the configured receiver, not escrow. The player needs a wallet with memo support. The game verifies the finalized Solana signature, signer, transfer, memo, receiver, amount and token holdings. Do not pay twice. There is no automated refund for SOL.
4. Approve the verified request to prepare a partially signed Bitcoin transaction (PSBT). Choose one signing method. Download the PSBT for a compatible wallet or use native Bitcoin Send in MetaMask. The Bitcoin URI opens the system handler, which may be a different wallet. It conveys the amount and destination only. Compare the funding outpoint, recipient, amount, fee and change on the wallet device. If these cannot be checked, use a wallet with PSBT support. Never use an Ethereum signature or wrapped BTC.
5. Sign and broadcast once in the wallet. Enter the resulting Bitcoin transaction ID in the dashboard. Refresh confirmation after one block. The verifier checks the actual transaction, height, reserved input, vault, recipient, amount, change and fee via PublicNode. The dashboard cannot control an independent wallet's coin selection or fees. A mismatch requires manual investigation. Never pay a second time on a failed check.

The SQLite payout table reserves outpoints, proof signatures and payment IDs uniquely. After funding, the request stays reserved through verification and confirmation. A stuck proof, mistaken transaction ID, spent input, fee spike, pause or unavailable RPC can require operator reconciliation. There is no automatic retry of a financial transfer. The treasury is external and the game cannot guarantee liquidity. No funded key belongs in Cloudflare, GitHub, the game or the dashboard.
