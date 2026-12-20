# BitQuest · Test economy

[Play Vale](https://bitquest-economy.opensa.workers.dev/) · [Play Ridge](https://bitquest-economy.opensa.workers.dev/?world=Ridge)

A browser voxel game with two separate test environments. All balances are valueless. There is no mainnet connection, Lightning service, cash redemption or external wallet support.

| | Public simulator | Private regtest |
|---|---|---|
| Host | Cloudflare Worker and SQLite Durable Object | Node.js and Bitcoin Core on localhost |
| Deposits and withdrawals | Simulated ledger transfers | Bitcoin Core transactions with one mined confirmation |
| Wallet | 100,000 simulated sats per guest | Separate linked regtest wallet funded with 100,000 test sats |
| Play | Two independent public worlds | One private world on this computer |

## Try the economy

1. Open a desktop browser with WebGL 2. Press **V** to open the wallet. Choose **Transfer** and deposit 5,000 test sats. Your game balance starts at zero.
2. Have a friend join the same public world or open another tab. Press **M** for world links. Use the player number to send them 1,200 sats under **Transfer**. Reopen Transfer if they joined while it was open.
3. Choose **Market** to list two boards for 100 sats total. The game holds the boards until purchase or cancellation. A second player can buy them. The seller receives 98 sats and the pool gets 2. Items and payments settle together on the server. Listings survive disconnects.
4. Withdraw at least 500 sats to your linked test wallet. Open **History** for the latest 40 entries. Private regtest receipts show transaction IDs, block heights and fees. Only use the in-game controls. Direct payments to the displayed address are unsupported.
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
| Swap selected slot with offhand | F |
| Drop one block or entire stack | Q or Ctrl+Q. Tools stay equipped. Walk over a dropped stack to pick it up within five minutes of world time. |
| Player list, HUD, coordinates, camera | Hold Tab, F1, F3, F5 |
| Game menu | Escape. The shared world continues running. |
| BitQuest extras | G farm, V wallet and trading, C claim, R camp, M friends, H help |

Browser and OS shortcuts can take priority. Use double-tap W if Ctrl+W closes tabs. On some Mac keyboards hold Fn for function keys. The inventory uses BitQuest recipes and fixed item types. There is no chat, command console or Creative mode.

Each world starts with 1,000 reward sats. Enemies award 6, 9 or 14 sats. Sell amber for 5 or grain for 3. Collect a 20 sat daily bonus after a new kill, sale or harvest since the last claim, once per UTC day. Land costs 10. Market sales contribute 2% rounded down. Shop purchases and land fees replenish the pool. Rewards stop when funds are insufficient. Only deposits and withdrawals cross the private chain boundary.

## Local setup

Use Node.js 24, npm and Bitcoin Core 32.1. Set BITQUEST_CORE_BIN to the directory containing bitcoind if it is outside the original workspace. Keep your regular Bitcoin data separate.

```sh
npm ci
export BITQUEST_CORE_BIN="/path/to/bitcoin-32.1/bin"
node server.cjs
```

Visit http://127.0.0.1:18762/ and press V. On macOS the included command file opens the browser. Stop with Ctrl+C. The server runs its own isolated regtest node with networking disabled, local cookie authentication and a dedicated data directory. Wallets are created on first use. The game pauses briefly during private node operations. Deposits require 1,000 sats of headroom for fees, with only the actual fee deducted. A separate 100,000 sat allowance covers withdrawal fees. Transfers use a server-selected destination. The QR encodes the private deposit address for inspection.

Keep the entire data directory together and private. A pending order is recorded before broadcasting. After an interruption the server checks the original transaction by ID or unique wallet comment. If the outcome is ambiguous it stops settlement instead of resending. Preserve the data for inspection.

## Verification

```sh
npm test
node test/browser.cjs
```

The tests use disposable private nodes and directories. Browser tests use locally installed Chrome. For the simulator run the following in separate terminals, starting the Worker first.

```sh
npx wrangler dev --local --port 18763
```

```sh
node test/controls.cjs http://127.0.0.1:18763
node test/protocol.cjs http://127.0.0.1:18763
node test/browser.cjs http://127.0.0.1:18763
```

Browser and protocol tests create guest profiles and change test balances on the chosen host.

## Boundaries

Public guests rely on browser storage. There is no account recovery. Anyone can join or create more guests. Each world supports eight simultaneous players and up to 120 saved public profiles, or 64 locally. Unclaimed terrain can be edited by others. There is no fraud protection for real money. History is bounded and is unsuitable for financial accounting. Free hosting has [usage limits](https://developers.cloudflare.com/durable-objects/platform/pricing/).

The public deployment uses worker.js, rules.js, economy.js, server-map.js and public/. The private server and Bitcoin adapter are separate. Neither environment shares saves with the original game.
