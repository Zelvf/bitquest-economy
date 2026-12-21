# BitQuest · Test economy

[Play Vale](https://bitquest-economy.opensa.workers.dev/) · [Play Ridge](https://bitquest-economy.opensa.workers.dev/?world=Ridge)

A browser voxel game with two separate test environments. All balances are valueless. There is no mainnet connection, Lightning service, cash redemption or real-fund wallet support.

| | Public simulator | Private regtest |
|---|---|---|
| Host | Cloudflare Worker and SQLite Durable Object | Node.js and Bitcoin Core on localhost |
| Deposits and withdrawals | Simulated ledger transfers | Bitcoin Core transactions with one mined confirmation |
| Wallet | 100,000 simulated sats per guest | Separate linked regtest wallet funded with 100,000 test sats |
| Play | Two independent public worlds | One private world on this computer |

## Start playing

Choose a unique name using 3–16 letters, numbers or underscores, starting with a letter. Names are case-insensitive. Returning players can name their old character without losing its inventory. Your browser holds a session credential. Only the server can credit rewards or enforce uniqueness. There is no password recovery. Keep your site data private.

Find an orange ₿ block near camp or underground and break it with the sunpick. Each natural block credits 50 **test sats** once, from a separate pool of 50,000 per world. This is a game reward, never Bitcoin proof of work. The mined balance is separate from shop credits, trades, and the practice wallet. It cannot be topped up by a deposit.

Press **V → Withdraw mined test sats**, or use the Escape menu. The public simulator provides an example regtest address and a simulated token holder. It never broadcasts Bitcoin or collects SOL. Review and confirm the simulation. In the private lab, mine at least 500 test sats, enter a regtest bcrt1q address and confirm. Bitcoin Core sends a transaction from an isolated mining wallet and mines one block. Check the receipt in History. The original Transfer tab moves only game credits and linked test funds.

## Token verification settings

Default public mode is **practice**. No RPC or mint is needed. Practice always uses a fictional eligible holder. Nothing from this build may be redeemed for real assets.

For a separate devnet test deployment, edit the vars section in wrangler.jsonc. For the local server use the corresponding environment variables.

| Setting | Value |
| --- | --- |
| REWARD_MODE | devnet |
| BITQUEST_MINT | Public Solana devnet SPL token mint for BitQuest |
| DEVNET_RECEIVER | Public Solana devnet recipient account |
| SOLANA_RPC_URL | HTTPS devnet RPC endpoint. Set privately as a Worker secret or local environment variable. |

No Bitcoin mint exists. A mainnet mint cannot be validated on devnet. Missing or partial settings disable connected withdrawals. The verifier checks the devnet genesis hash, then totals the sender’s finalized token accounts against 1,000,000 whole tokens using the mint decimals. A request specifies a unique memo, receiver and 10,000–19,999 lamports of valueless devnet SOL. This is not a USD quote. Supply the finalized transaction signature within ten minutes on the same connection. The service checks the sender signed, the receiver gained exactly the amount, the memo matches and the token balance still qualifies. A wallet must support a plain text memo. No separate signed message is requested. This is a direct devnet transfer, not escrow. Connected mode still uses simulated BTC publicly or private regtest locally.

## Mainnet boundary

There is no live payout switch. Never paste a private key, seed or RPC password into this repository, the browser game or a chat. A funded address alone cannot sign. A future deployment needs separate recoverable accounts, a new immutable settlement ledger with no test credits carried over, an independently secured spending-limited payout service, fraud controls, reconciliation, fee and reserve policies, and a review of applicable requirements. Keep Bitcoin Core RPC on a private host. Avoid collecting real verification payments.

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

The live game uses Cloudflare Workers static assets, a WebSocket endpoint and a SQLite-backed Durable Object. Cloudflare runs both public worlds independently of your computer. For your own copy, use Node 24 and npm ci, choose a unique Worker name in wrangler.jsonc, sign in with npx wrangler login, and deploy the private signer before the game as described below. Keep the existing Worker name, binding, migration and object ID when updating a world you already host. Check account limits before publishing. A Git push alone does not deploy this project.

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
npx wrangler dev --local --port 18763 -c wrangler.jsonc -c signer/wrangler.jsonc
```

```sh
node test/controls.cjs http://127.0.0.1:18763
node test/protocol.cjs http://127.0.0.1:18763
node test/browser.cjs http://127.0.0.1:18763
node test/layout.cjs http://127.0.0.1:18763
node test/social.cjs http://127.0.0.1:18763
```

Use a fresh local world for terrain tests. The social test sends a chat message and places a workbench locally. Browser and protocol tests create guest profiles and change test balances on the chosen host.

## Boundaries

Public guests rely on browser storage. There is no account recovery. Anyone can join or create more guests. Each world supports eight simultaneous players and up to 120 saved public profiles, or 64 locally. Unclaimed terrain can be edited by others. There is no fraud protection for real money. History is bounded and is unsuitable for financial accounting. Free hosting has [usage limits](https://developers.cloudflare.com/durable-objects/platform/pricing/).

The public deployment uses worker.js, rules.js, identity.js, rewards.js, messages.js, economy.js, server-map.js and public/. The private server and Bitcoin adapter are separate. Neither environment shares saves with the original game.

### Optional Helius balance lookup

Save the HTTPS mainnet endpoint privately as the Worker secret HELIUS_MAINNET_RPC_URL. Set BITQUEST_MAINNET_MINT in wrangler.jsonc to the public BitQuest SPL mint on Solana mainnet. Never include a provider key in that file. Leave BITQUEST_MINT and SOLANA_RPC_URL for devnet only. When both mainnet settings are present, the wallet offers an optional read-only check of the 1,000,000 token threshold. It does not prove ownership, request a payment or enable Bitcoin withdrawals.

## PublicNode and the private test signer

Press V and choose **Check Bitcoin network & test signer**. The game reads Bitcoin mainnet height from [PublicNode](https://bitcoin.publicnode.com/) with a fixed getblockchaininfo query. It sends no player addresses, wallet keys or transactions to the RPC. An independent test checks signing, and results are cached for one minute. PublicNode is an external dependency and its status does not determine balances or authorize payments.

The game calls a separate Cloudflare Durable Object through the TEST_SIGNER binding. The signer has no public routes, Workers subdomain or preview URLs. It accepts a regtest destination and a bounded integer amount. It creates a fresh disposable key and a fictional input, signs and verifies a Bitcoin-format transaction and returns only a test reference. It has no funded key, no broadcast method and no ability to spend a player's money. A signature test does not check network fees or dust policy. No real funds can be claimed. The private local Bitcoin Core lab remains independent.

To host your own copy, choose distinct names in both Wrangler configs and update the script_name reference in the game config. Deploy in this order from the project root.

```sh
npx wrangler deploy --config signer/wrangler.jsonc
npx wrangler deploy --config wrangler.jsonc
```

Use both configs for local Worker development. Run node test/network.cjs http://127.0.0.1:18763 against the running game to test the browser network panel. The npm test suite also checks a separate spend against an isolated regtest node using testmempoolaccept without broadcasting the signed spend. The isolated node and disposable test directory are shut down and removed after the test. Keep all private keys out of this project.

## Player withdrawal review on Cloudflare

In the game, press V, choose Withdraw mined test sats, review the amount and submit for admin review. Each player can have one open request per world. The game stores the reservation and balance together. The History tab records the hold and decision. Returning credits under Transfer is a separate simulation.

The admin Worker uses a private GAME binding to the same Durable Object as both worlds. Open /admin on that Worker, sign in and refresh the queue. Approval verifies a disposable signature and consumes the reservation. Rejection restores the test sats. If signing fails the request stays pending. The dashboard shows the latest 50 decisions per world. Only test addresses are accepted. There is no translation from simulated balances or holder proofs to mainnet claims.

Deploy the game before admin/wrangler.jsonc. Set ADMIN_CHECK only on the admin Worker as a Cloudflare secret. Missing configuration locks the page. The verifier format is a random 24-byte hex salt, a period and base64 PBKDF2-SHA256 of the password using the hex string as UTF-8 salt, 100000 iterations and 32 output bytes. Use a unique high-entropy password. Sign-in replaces the previous session and the session expires after 30 minutes. Keep local admin/.dev.vars out of Git.

For a local integration test start the game and signer together as above, and the admin Worker separately with wrangler dev --local --port 18772 -c admin/wrangler.jsonc. Supply the local test password on standard input to node test/mining.cjs http://127.0.0.1:18763 http://127.0.0.1:18772 using a fresh local world. The test covers a refund, duplicate decision, reconnect and approval. The separate node signer/admin.cjs preview uses a temporary private Core regtest node and fictional examples only. Neither service needs a Bitcoin private key from the operator.

The simulator permits a combined 20,000 test sats (0.0002 BTC equivalent) of approvals per rolling 60 minutes across Vale and Ridge. Each approval releases its share exactly one hour later. Pending requests reserve player balances only. Rejections restore those balances. The allowance is independent of the exchange rate. On migration, if the previous 50-entry log could omit recent approvals, the queue conservatively waits for that gap to expire. The offline unsigned batch planner requires the caller to supply prior hourly spend including outstanding commitments and counts the proposed network fee against the cap. It has no production ledger or broadcasting capability.
