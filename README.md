# SolPocket

A read-only checkup for a Solana wallet you stopped using. Paste a public address to see refundable deposits and the estimated SOL value of small token balances. Open a row to compare the market price with a quote for that exact balance. Remove any item to see how much you could leave untouched.

Built for [Long Tail · Consumer Apps](https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data), December 2026. **[Data by Coingecko API](https://www.coingecko.com/en/api)**

![SolPocket with a dated example](docs/overview.png)

## Run in under a minute

Use Node.js 22 or newer. No packages, wallet, signup or paid key required for the default configuration.

```sh
node --test
node server.mjs
```

Open [localhost on port 4391](http://127.0.0.1:4391/). Windows users with Python 3 and Node.js can also double-click `START.bat`. All fonts and artwork are local. Switch English/Russian or USD/EUR at the top.

1. Choose **Try the sample wallet**. The first screen shows a dated snapshot from a [public Solana Cookbook example](https://solana.com/developers/cookbook/tokens/get-all-token-accounts). Clicking the button makes a fresh mainnet request. All results, including the sample, depend on the block and the market at the time.
2. Open **Empty accounts** to see potential SOL refunds. Each row links to the token account on the explorer.
3. In **Small balances**, open RAY to compare the indexed price, liquidity, output and fee-adjusted estimate. **Excluded** explains omitted balances. In the captured example, the USDC amount was too small to cover a base fee.
4. Open **Pool positions**. RAY/USDC and RAY/WSOL are two examples of LP tokens that can have underlying value even without their own indexed price. Their value stays outside the refundable deposit and swap total.
5. Uncheck an item, raise the fee budget, then export a CSV. This app does not create transactions or sign, swap, burn or close anything.

## How Coingecko API is used

We match **mint addresses**, never ticker strings. [CoinGecko on-chain token data](https://docs.coingecko.com/reference/tokens-data-contract-addresses) supplies identifiers, price, reserves and DEX volume. Without an on-chain key, the equivalent GeckoTerminal public multi-token endpoint supplies these records. [CoinGecko Simple Price](https://docs.coingecko.com/reference/simple-price) supplies SOL in USD and EUR, and USD prices for matched CoinGecko IDs. A long-tail mint without a listed price can use its GeckoTerminal pool price. The source appears in the details.

CoinGecko determines the $25 cutoff, ranking, fiat value, and reference used to detect outlying quotes. A failed SOL market request leaves the SOL deposit estimate intact but prevents any swaps from entering the total. No wallet address is sent to market providers. Market data is cached for up to 45 seconds per process.

## How Solana is used

The server requests [getTokenAccountsByOwner](https://solana.com/docs/rpc/http/gettokenaccountsbyowner) separately for SPL Token and Token-2022 at confirmed commitment. The report shows observed slots. These reads can be several slots apart. Account addresses are deduplicated. Raw integer amounts are preserved as strings until display. We use each account's actual lamports rather than a fixed rent amount.

* **Refund estimate** counts zero balances with the right close authority, excluding native wrappers. If an account has a nonzero withheld amount or an unsupported extension, it stays out. The [Solana close rules](https://solana.com/docs/tokens/basics/close-account) allow zero-balance frozen accounts to close. Control of a signing key and any program-specific restrictions must still be verified by the owner.
* **Swap estimate** uses Jupiter Swap v2 order in quote-only mode, without a taker. We verify the mint pair, raw input amount and route. The net amount is the lower of the quote minimum and 99% of quoted SOL, minus a budget per action. Routes priced more than 30% away from the reference, nonpositive results, missing market inputs at scan time, and failed requests never add estimated value to the initial report. Refresh before acting. A quote cannot guarantee execution.
* **Fees** assume one signature per separate action, initially [5,000 lamports](https://solana.com/docs/core/fees). Medium and high scenarios are adjustable buffers. Actual priority fees, new accounts, transfer charges and wallet costs can differ. These estimates do not include extra deposits from closing accounts after swaps.
* **Liquidity positions** use [Raydium V3](https://api-v3.raydium.io/docs/) `/pools/info/lps` to match LP mint addresses to Standard pools. For each matching account we estimate both reserve shares using LP quantity divided by pool LP supply, then value the assets using CoinGecko or GeckoTerminal. This is a separate indicative position value. An unknown price or inconsistent supply suppresses valuation. It is not a redemption quote. Concentrated liquidity NFTs, farm positions and other protocols are outside this calculation.
* **Scope** is up to 1,500 token accounts, 90 fungible mints, 40 CoinGecko IDs including SOL and five automatic quotes ranked by market value up to $25. Extra priced small balances can be checked manually. Zero-decimal assets, wrapped SOL, delegated tokens and split nonzero holdings are excluded from swaps. NFTs and stake are not valued. Missing data does not imply a token is worthless.

![Live scan with the two kinds of estimates](docs/scan.png)
![Reviewing a token quote](docs/quote.png)
![Raydium LP reserve split](docs/pools.png)

## Deployment and configuration

Netlify can serve the repository root directly, using `netlify.toml`, `public/` and the function in `netlify/functions/wallet.mjs`. Production functions use environment variables from the host. For local configuration copy `.env.example` to `.env` and set just the optional values needed. Never commit an actual key. Use a dedicated Solana RPC for sustained traffic. Public services have shared quotas, which can temporarily produce partial results. The in-memory throttle is per instance. Use platform rate controls on a busy public deployment. `node tools/example.mjs` refreshes the example ONLY from the documented public address in keyless mode.

No account creation, analytics or app-level wallet history. The scanner endpoint receives the public address, Solana RPC gets that address, and Jupiter receives the mint pair and amount. Host or RPC logs may follow their own retention policies.

## Verification

The Node test suite covers ownership, token extensions, zero-balance restrictions, exact display units, invalid input, partial RPC results, duplicate accounts, price divergence, fee bounds and selection totals. The local UI has been tested in Chromium in both languages and sizes from 320 to 1440 pixels. The screenshots are from the running app. Manrope is included with its [SIL Open Font License](public/fonts/LICENSE).
