# Stellar White Belt dApp

A beginner-friendly Stellar testnet payment dApp built for the White Belt challenge.

This project lets a user:

- connect a `Freighter` wallet
- disconnect the wallet from the app session
- read the connected account's native `XLM` balance
- fund the account on testnet with `Friendbot`
- send an `XLM` payment on Stellar testnet
- see clear success and failure feedback, including the transaction hash

## Tech Stack

- `Next.js 16`
- `TypeScript`
- `Tailwind CSS 4`
- `@stellar/freighter-api`
- `@stellar/stellar-sdk`

## Challenge Coverage

This app covers the Level 1 requirements:

- Freighter wallet setup on Stellar Testnet
- wallet connect flow
- wallet disconnect flow
- XLM balance fetch and display
- testnet XLM transaction flow
- user-facing transaction result states

## Run Locally

1. Install the [Freighter wallet](https://www.freighter.app/).
2. Open Freighter and switch the wallet to `Stellar Testnet`.
3. Clone this repository.
4. Install dependencies:

```bash
npm install
```

5. Start the development server:

```bash
npm run dev
```

6. Open [https://localhost:3000](https://localhost:3000).

The dev server runs with HTTPS because Freighter integration works best from a secure local origin.

## How To Test The Full Flow

1. Click `Connect Freighter`.
2. Approve the connection request in the wallet.
3. Click `Fund with Friendbot` if your testnet account needs XLM.
4. Wait a few seconds, then click `Refresh balance`.
5. Enter a Stellar testnet recipient address and an amount.
6. Click `Send on Testnet`.
7. Approve the signature request in Freighter.
8. Verify the success state and transaction hash in the UI.

## Transaction Notes

- This app is intentionally locked to the Stellar `TESTNET` workflow.
- If Freighter is on the wrong network, the UI shows a warning and blocks the payment flow.
- The app-level disconnect clears the local session state. Freighter's long-term site permissions are still managed inside the extension.

## Suggested Deployment

The easiest deployment path is `Vercel`.

After deployment:

- open the live URL
- connect Freighter on testnet
- complete one successful test transaction
- capture the screenshots required for submission

## Screenshots

Save your real screenshots under `public/screenshots/` with these filenames:

- `wallet-connected.png`
- `balance-displayed.png`
- `transaction-success.png`
- `transaction-feedback.png`

Then keep this section in the README for your submission:

### Wallet Connected State

![Wallet connected](./public/screenshots/wallet-connected.png)

### Balance Displayed

![Balance displayed](./public/screenshots/balance-displayed.png)

### Successful Testnet Transaction

![Successful testnet transaction](./public/screenshots/transaction-success.png)

### Transaction Result Shown To The User

![Transaction feedback](./public/screenshots/transaction-feedback.png)

## Submission Notes

Before submitting, make sure the repository includes:

- a public GitHub repository
- this `README.md`
- local setup instructions
- the screenshots above
- a deployed version of the app if you publish one

If you want to reuse the same image for multiple screenshot requirements, that is fine as long as the required state is clearly visible in the README.

## Useful Links

- [Stellar Developer Docs](https://developers.stellar.org/)
- [Freighter Docs](https://docs.freighter.app/)
- [Stellar Testnet Friendbot](https://friendbot.stellar.org/)
