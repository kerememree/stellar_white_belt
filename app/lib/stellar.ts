import {
  getAddress,
  getNetworkDetails,
  isAllowed,
  isConnected,
  requestAccess,
  signTransaction,
} from "@stellar/freighter-api";
import {
  Asset,
  Horizon,
  Operation,
  StrKey,
  TransactionBuilder,
} from "@stellar/stellar-sdk";

export const DISCONNECT_STORAGE_KEY = "stellar-white-belt-disconnected";
export const TESTNET_NETWORK = "TESTNET";
export const TESTNET_FRIENDBOT_URL = "https://friendbot.stellar.org";

export type WalletSnapshot = {
  address: string;
  network: string;
  networkPassphrase: string;
  networkUrl: string;
  isTestnet: boolean;
};

type FreighterResult = {
  error?: {
    message?: string;
  };
};

function getFreighterErrorMessage(result: FreighterResult, fallback: string) {
  return result.error?.message || fallback;
}

function normalizeWallet(details: {
  address: string;
  network: string;
  networkPassphrase: string;
  networkUrl: string;
}): WalletSnapshot {
  return {
    ...details,
    isTestnet: details.network === TESTNET_NETWORK,
  };
}

function createHorizonServer(url: string) {
  return new Horizon.Server(url);
}

export async function getWalletSnapshotIfConnected() {
  const [connectionStatus, allowedStatus] = await Promise.all([
    isConnected(),
    isAllowed(),
  ]);

  if (
    connectionStatus.error ||
    allowedStatus.error ||
    !connectionStatus.isConnected ||
    !allowedStatus.isAllowed
  ) {
    return null;
  }

  const [addressResult, networkDetails] = await Promise.all([
    getAddress(),
    getNetworkDetails(),
  ]);

  if (addressResult.error) {
    throw new Error(
      getFreighterErrorMessage(
        addressResult,
        "Freighter returned an address error.",
      ),
    );
  }

  if (networkDetails.error) {
    throw new Error(
      getFreighterErrorMessage(
        networkDetails,
        "Freighter returned a network error.",
      ),
    );
  }

  return normalizeWallet({
    address: addressResult.address,
    network: networkDetails.network,
    networkPassphrase: networkDetails.networkPassphrase,
    networkUrl: networkDetails.networkUrl,
  });
}

export async function connectWallet() {
  const access = await requestAccess();

  if (access.error) {
    throw new Error(
      getFreighterErrorMessage(
        access,
        "Freighter did not approve the connection request.",
      ),
    );
  }

  const details = await getNetworkDetails();

  if (details.error) {
    throw new Error(
      getFreighterErrorMessage(
        details,
        "Could not read the active network from Freighter.",
      ),
    );
  }

  return normalizeWallet({
    address: access.address,
    network: details.network,
    networkPassphrase: details.networkPassphrase,
    networkUrl: details.networkUrl,
  });
}

export async function fetchNativeBalance(address: string, networkUrl: string) {
  const server = createHorizonServer(networkUrl);
  const account = await server.loadAccount(address);
  const nativeBalance = account.balances.find(
    (balance) => balance.asset_type === "native",
  );

  return nativeBalance?.balance ?? "0";
}

function validateAmount(rawAmount: string) {
  const amount = rawAmount.trim();

  if (!/^\d+(\.\d{1,7})?$/.test(amount)) {
    throw new Error("Amount must be a positive XLM value with up to 7 decimals.");
  }

  if (Number(amount) <= 0) {
    throw new Error("Amount must be greater than zero.");
  }

  return amount;
}

export async function sendPayment(options: {
  address: string;
  destination: string;
  amount: string;
  networkPassphrase: string;
  networkUrl: string;
}) {
  const destination = options.destination.trim();
  const amount = validateAmount(options.amount);

  if (!StrKey.isValidEd25519PublicKey(destination)) {
    throw new Error("Recipient address is not a valid Stellar public key.");
  }

  const server = createHorizonServer(options.networkUrl);
  const [sourceAccount, fee] = await Promise.all([
    server.loadAccount(options.address),
    server.fetchBaseFee(),
  ]);

  const transaction = new TransactionBuilder(sourceAccount, {
    fee: fee.toString(),
    networkPassphrase: options.networkPassphrase,
  })
    .addOperation(
      Operation.payment({
        destination,
        asset: Asset.native(),
        amount,
      }),
    )
    .setTimeout(60)
    .build();

  const signature = await signTransaction(transaction.toXDR(), {
    address: options.address,
    networkPassphrase: options.networkPassphrase,
  });

  if (signature.error) {
    throw new Error(
      getFreighterErrorMessage(
        signature,
        "The wallet rejected the transaction signature request.",
      ),
    );
  }

  const signedTransaction = TransactionBuilder.fromXDR(
    signature.signedTxXdr,
    options.networkPassphrase,
  );

  const result = await server.submitTransaction(signedTransaction);

  return {
    hash: result.hash,
    amount,
    destination,
  };
}

export function buildFriendbotUrl(address: string) {
  const url = new URL(TESTNET_FRIENDBOT_URL);
  url.searchParams.set("addr", address);

  return url.toString();
}

export function truncateAddress(value: string) {
  return `${value.slice(0, 6)}...${value.slice(-6)}`;
}

export function formatBalance(value: string | null) {
  if (!value) {
    return "--";
  }

  const amount = Number(value);

  if (Number.isNaN(amount)) {
    return value;
  }

  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 7,
  }).format(amount);
}

export function formatErrorMessage(error: unknown) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "object" && error) {
    const horizonError = error as {
      response?: {
        data?: {
          detail?: string;
          extras?: {
            result_codes?: {
              transaction?: string;
              operations?: string[];
            };
          };
        };
      };
    };

    const detail = horizonError.response?.data?.detail;
    const transactionCode =
      horizonError.response?.data?.extras?.result_codes?.transaction;
    const operationCode =
      horizonError.response?.data?.extras?.result_codes?.operations?.[0];

    if (detail) {
      return detail;
    }

    if (transactionCode || operationCode) {
      return [
        "Stellar rejected the transaction.",
        transactionCode,
        operationCode,
      ]
        .filter(Boolean)
        .join(" ");
    }
  }

  return "Something went wrong while talking to the Stellar network.";
}
