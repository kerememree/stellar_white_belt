"use client";

import { useEffect, useState } from "react";
import {
  DISCONNECT_STORAGE_KEY,
  TESTNET_NETWORK,
  WalletSnapshot,
  buildFriendbotUrl,
  connectWallet,
  fetchNativeBalance,
  formatBalance,
  formatErrorMessage,
  getWalletSnapshotIfConnected,
  sendPayment,
  truncateAddress,
} from "@/app/lib/stellar";

type TransferFeedback = {
  tone: "success" | "error";
  title: string;
  description: string;
  hash?: string;
};

const installFreighterUrl = "https://www.freighter.app/";

function ActionButton({
  children,
  variant = "primary",
  disabled = false,
  type = "button",
  onClick,
}: {
  children: React.ReactNode;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  type?: "button" | "submit";
  onClick?: () => void;
}) {
  const palette =
    variant === "primary"
      ? "bg-[var(--accent)] text-white shadow-[0_18px_35px_rgba(143,61,30,0.22)] hover:bg-[var(--accent-strong)]"
      : "bg-white/70 text-[var(--foreground)] hover:bg-white";

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`grain-ring inline-flex items-center justify-center rounded-full px-5 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${palette}`}
    >
      {children}
    </button>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[24px] border border-[var(--border)] bg-white/70 p-4">
      <p className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
        {label}
      </p>
      <p className="mt-3 text-xl font-semibold tracking-[-0.03em]">{value}</p>
    </div>
  );
}

function ChecklistRow({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-[24px] border border-[var(--border)] bg-white/70 p-4">
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{description}</p>
    </div>
  );
}

export function StellarDashboard() {
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);
  const [balance, setBalance] = useState<string | null>(null);
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [walletMessage, setWalletMessage] = useState<string | null>(null);
  const [balanceMessage, setBalanceMessage] = useState<string | null>(null);
  const [transferFeedback, setTransferFeedback] =
    useState<TransferFeedback | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isRefreshingBalance, setIsRefreshingBalance] = useState(false);
  const [isSending, setIsSending] = useState(false);

  async function refreshBalance(activeWallet: WalletSnapshot) {
    if (!activeWallet.isTestnet) {
      setBalance(null);
      setBalanceMessage("Switch Freighter to Stellar Testnet to load XLM.");
      return;
    }

    setIsRefreshingBalance(true);
    setBalanceMessage(null);

    try {
      const nextBalance = await fetchNativeBalance(
        activeWallet.address,
        activeWallet.networkUrl,
      );
      setBalance(nextBalance);
    } catch (error) {
      setBalance(null);
      setBalanceMessage(formatErrorMessage(error));
    } finally {
      setIsRefreshingBalance(false);
    }
  }

  useEffect(() => {
    let ignore = false;

    async function bootstrapWallet() {
      const wasDisconnected =
        window.localStorage.getItem(DISCONNECT_STORAGE_KEY) === "1";

      if (wasDisconnected) {
        setIsBootstrapping(false);
        return;
      }

      try {
        const existingWallet = await getWalletSnapshotIfConnected();

        if (!existingWallet || ignore) {
          return;
        }

        setWallet(existingWallet);

        if (!existingWallet.isTestnet) {
          setWalletMessage(
            "Freighter is connected, but the active network is not Testnet yet.",
          );
          return;
        }

        await refreshBalance(existingWallet);
      } catch {
        setWallet(null);
      } finally {
        if (!ignore) {
          setIsBootstrapping(false);
        }
      }
    }

    bootstrapWallet();

    return () => {
      ignore = true;
    };
  }, []);

  async function handleConnect() {
    setIsConnecting(true);
    setWalletMessage(null);
    setBalanceMessage(null);
    setTransferFeedback(null);

    try {
      const nextWallet = await connectWallet();

      window.localStorage.removeItem(DISCONNECT_STORAGE_KEY);
      setWallet(nextWallet);

      if (!nextWallet.isTestnet) {
        setBalance(null);
        setWalletMessage(
          "Connected successfully. Please switch Freighter to Stellar Testnet before sending XLM.",
        );
        return;
      }

      await refreshBalance(nextWallet);
      setWalletMessage("Wallet connected and ready for Stellar Testnet.");
    } catch (error) {
      setWalletMessage(formatErrorMessage(error));
    } finally {
      setIsConnecting(false);
      setIsBootstrapping(false);
    }
  }

  function handleDisconnect() {
    window.localStorage.setItem(DISCONNECT_STORAGE_KEY, "1");
    setWallet(null);
    setBalance(null);
    setRecipient("");
    setAmount("");
    setWalletMessage("Wallet disconnected from this app session.");
    setBalanceMessage(null);
    setTransferFeedback(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!wallet) {
      setTransferFeedback({
        tone: "error",
        title: "Connect wallet first",
        description: "You need an active Freighter wallet before sending XLM.",
      });
      return;
    }

    if (!wallet.isTestnet) {
      setTransferFeedback({
        tone: "error",
        title: "Wrong network",
        description: "Switch Freighter to Stellar Testnet and try again.",
      });
      return;
    }

    setIsSending(true);
    setTransferFeedback(null);

    try {
      const result = await sendPayment({
        address: wallet.address,
        destination: recipient,
        amount,
        networkPassphrase: wallet.networkPassphrase,
        networkUrl: wallet.networkUrl,
      });

      setRecipient("");
      setAmount("");
      setTransferFeedback({
        tone: "success",
        title: "Payment submitted",
        description: `Sent ${result.amount} XLM to ${truncateAddress(result.destination)} on Stellar Testnet.`,
        hash: result.hash,
      });
      await refreshBalance(wallet);
    } catch (error) {
      setTransferFeedback({
        tone: "error",
        title: "Transaction failed",
        description: formatErrorMessage(error),
      });
    } finally {
      setIsSending(false);
    }
  }

  const friendbotUrl = wallet?.isTestnet
    ? buildFriendbotUrl(wallet.address)
    : null;
  const isTestnet = wallet?.network === TESTNET_NETWORK;

  return (
    <main className="relative flex-1 overflow-hidden px-5 py-8 text-[var(--foreground)] sm:px-8 lg:px-10">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <section className="glass-panel grain-ring overflow-hidden rounded-[32px]">
          <div className="grid gap-10 px-6 py-8 sm:px-8 lg:grid-cols-[1.2fr_0.8fr] lg:px-10 lg:py-10">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/60 px-3 py-1 text-xs font-medium uppercase tracking-[0.3em] text-[var(--muted)]">
                Stellar White Belt
              </div>
              <div className="space-y-4">
                <h1 className="max-w-2xl text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">
                  Learn Stellar by shipping a real XLM payment flow on testnet.
                </h1>
                <p className="max-w-2xl text-base leading-7 text-[var(--muted)] sm:text-lg">
                  This dApp covers the exact White Belt fundamentals:
                  connecting Freighter, reading your XLM balance, and sending a
                  signed Stellar testnet transaction with clear feedback.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <ActionButton
                  onClick={handleConnect}
                  disabled={isConnecting || isBootstrapping}
                >
                  {isConnecting ? "Connecting..." : "Connect Freighter"}
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  onClick={handleDisconnect}
                  disabled={!wallet}
                >
                  Disconnect
                </ActionButton>
                <a
                  className="inline-flex items-center justify-center rounded-full border border-[var(--border)] bg-white/55 px-5 py-3 text-sm font-semibold transition hover:bg-white"
                  href={installFreighterUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Install Freighter
                </a>
              </div>

              {walletMessage ? (
                <div className="rounded-3xl border border-[var(--border)] bg-white/55 px-4 py-3 text-sm text-[var(--muted)]">
                  {walletMessage}
                </div>
              ) : null}
            </div>

            <div className="rounded-[28px] border border-[var(--border)] bg-[var(--panel-strong)] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[var(--muted)]">
                    Current wallet
                  </p>
                  <p className="mt-2 font-mono text-sm">
                    {wallet ? truncateAddress(wallet.address) : "Not connected"}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] ${
                    isTestnet
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-900"
                  }`}
                >
                  {wallet ? wallet.network : "Waiting"}
                </span>
              </div>

              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                <StatCard
                  label="Available XLM"
                  value={
                    isRefreshingBalance && wallet?.isTestnet
                      ? "Refreshing..."
                      : `${formatBalance(balance)} XLM`
                  }
                />
                <StatCard
                  label="Transaction mode"
                  value={wallet?.isTestnet ? "Testnet ready" : "Switch network"}
                />
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <ActionButton
                  variant="secondary"
                  onClick={() => wallet && refreshBalance(wallet)}
                  disabled={!wallet || isRefreshingBalance}
                >
                  Refresh balance
                </ActionButton>
                {friendbotUrl ? (
                  <a
                    className="inline-flex items-center justify-center rounded-full bg-[#2d241d] px-4 py-3 text-sm font-semibold text-white transition hover:bg-black"
                    href={friendbotUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Fund with Friendbot
                  </a>
                ) : null}
              </div>

              {balanceMessage ? (
                <p className="mt-4 text-sm text-[var(--danger)]">{balanceMessage}</p>
              ) : null}
            </div>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-[1fr_0.74fr]">
          <div className="glass-panel grain-ring rounded-[32px] p-6 sm:p-8">
            <div className="mb-6 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.24em] text-[var(--muted)]">
                  Send XLM
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
                  Submit a Stellar testnet payment
                </h2>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-white/60 px-4 py-2 text-right">
                <p className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                  Wallet status
                </p>
                <p className="mt-1 text-sm font-semibold">
                  {wallet ? "Connected" : "Disconnected"}
                </p>
              </div>
            </div>

            <form className="space-y-5" onSubmit={handleSubmit}>
              <label className="block space-y-2">
                <span className="text-sm font-medium text-[var(--muted)]">
                  Recipient address
                </span>
                <div className="field-shell rounded-3xl px-4 py-4">
                  <input
                    className="w-full bg-transparent font-mono text-sm outline-none"
                    placeholder="G..."
                    value={recipient}
                    onChange={(event) => setRecipient(event.target.value)}
                  />
                </div>
              </label>

              <label className="block space-y-2">
                <span className="text-sm font-medium text-[var(--muted)]">
                  Amount in XLM
                </span>
                <div className="field-shell rounded-3xl px-4 py-4">
                  <input
                    className="w-full bg-transparent text-sm outline-none"
                    placeholder="10"
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                  />
                </div>
              </label>

              <div className="flex flex-wrap gap-3 pt-2">
                <ActionButton
                  type="submit"
                  disabled={!wallet || isSending || isRefreshingBalance}
                >
                  {isSending ? "Awaiting signature..." : "Send on Testnet"}
                </ActionButton>
                <button
                  type="button"
                  className="rounded-full px-4 py-3 text-sm font-semibold text-[var(--muted)] transition hover:text-[var(--foreground)]"
                  onClick={() => {
                    setRecipient("");
                    setAmount("");
                    setTransferFeedback(null);
                  }}
                >
                  Clear form
                </button>
              </div>
            </form>

            {transferFeedback ? (
              <div
                className={`mt-6 rounded-[28px] border px-5 py-4 ${
                  transferFeedback.tone === "success"
                    ? "border-emerald-200 bg-[var(--success-bg)] text-[var(--success)]"
                    : "border-rose-200 bg-[var(--danger-bg)] text-[var(--danger)]"
                }`}
              >
                <p className="text-sm font-semibold uppercase tracking-[0.2em]">
                  {transferFeedback.title}
                </p>
                <p className="mt-2 text-sm leading-6">
                  {transferFeedback.description}
                </p>
                {transferFeedback.hash ? (
                  <div className="mt-3 break-all rounded-2xl bg-black/5 px-3 py-3 font-mono text-xs">
                    {transferFeedback.hash}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <aside className="glass-panel grain-ring rounded-[32px] p-6 sm:p-8">
            <p className="text-sm uppercase tracking-[0.24em] text-[var(--muted)]">
              Checklist
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
              White Belt requirements covered here
            </h2>
            <div className="mt-6 space-y-4">
              <ChecklistRow
                title="Wallet connect + disconnect"
                description="Freighter session state is handled in the dApp UI, with reconnect support."
              />
              <ChecklistRow
                title="Live XLM balance"
                description="The dashboard reads the connected account from Horizon and shows the native balance."
              />
              <ChecklistRow
                title="Signed testnet payment"
                description="Transactions are built with the Stellar SDK and signed in Freighter."
              />
              <ChecklistRow
                title="Clear transaction result"
                description="Success and error states both surface immediate feedback, including the transaction hash."
              />
            </div>

            <div className="mt-8 rounded-[28px] border border-[var(--border)] bg-white/65 p-5">
              <p className="text-sm font-semibold">Helpful note for testing</p>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                Freighter app permissions are managed by the extension. The
                disconnect button here clears the local app session so you can
                demo both connected and disconnected states cleanly.
              </p>
            </div>
          </aside>
        </section>
      </div>
    </main>
  );
}
