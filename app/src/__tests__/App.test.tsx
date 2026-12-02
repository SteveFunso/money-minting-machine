import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PublicKey } from "@solana/web3.js";
import { CalloutShell } from "../App";
import { useCalloutStore } from "../store/useCalloutStore";
import { LAMPORTS_PER_SOL } from "../lib/constants";
import type { ArenaView, PositionView, ProtocolConfigView } from "../types/callout";

const MOCK_ADMIN_KEY = new PublicKey("E55bvuCVWoVrTRCedqwJS3s6HHfGovbMc5sfui3BTSR9");
const MOCK_CONNECTION = {};
const mockSignTx = vi.fn(async <T,>(tx: T) => tx);
const mockSignAllTxs = vi.fn(async <T,>(txs: T[]) => txs);
let mockConnectedPubkey: PublicKey | null = MOCK_ADMIN_KEY;

vi.mock("@solana/wallet-adapter-react", () => ({
  useConnection: () => ({ connection: MOCK_CONNECTION }),
  useWallet: () => ({
    publicKey: mockConnectedPubkey,
    signTransaction: mockSignTx,
    signAllTransactions: mockSignAllTxs,
  }),
}));

vi.mock("@solana/wallet-adapter-react-ui", () => ({
  WalletMultiButton: () => <button type="button">Mock Wallet Button</button>,
}));

const mockPlaceStakeTx = vi.fn(async () => "5MockSigStake1111111111111111111");
const mockCreateArenaTx = vi.fn(async () => "5MockSigCreate111111111111111111");
const mockWithdrawTreasuryTx = vi.fn(async () => "5MockSigWithdraw111111111111111");

vi.mock("../lib/calloutClient", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/calloutClient")>();
  return {
    ...actual,
    fetchProtocolSnapshot: vi.fn(async () => ({
      config: mockConfig,
      arenas: mockArenas,
      positions: mockPositions,
      prices: {
        "SOL/USD": {
          symbol: "SOL/USD",
          priceUsd: 72.5,
          priceE8: 7_250_000_000,
          confidenceUsd: 0.05,
          publishTime: Math.floor(Date.now() / 1000) - 10,
          ageSecs: 10,
        },
      },
      feeReceiverLamports: 250_000_000,
    })),
    placeStakeTx: (...args: unknown[]) => mockPlaceStakeTx(...(args as [])),
    createArenaTx: (...args: unknown[]) => mockCreateArenaTx(...(args as [])),
    withdrawTreasuryTx: (...args: unknown[]) => mockWithdrawTreasuryTx(...(args as [])),
  };
});

const now = Math.floor(Date.now() / 1000);

const mockConfig: ProtocolConfigView = {
  admin: MOCK_ADMIN_KEY.toBase58(),
  protocolFeeBps: 150,
  creatorFeeBps: 50,
  maxOracleAgeSecs: 300,
  minDurationSecs: 60,
  expireGraceSecs: 86_400,
  arenaCount: 2,
  totalVolumeLamports: 10 * LAMPORTS_PER_SOL,
  totalProtocolFees: 150_000_000,
  totalCreatorFees: 50_000_000,
  paused: false,
  treasuryBalanceLamports: 150_890_880,
  treasuryAvailableLamports: 150_000_000,
};

const mockArenas: ArenaView[] = [
  {
    pubkey: "ArenaOpen1111111111111111111111111111111111",
    arenaId: 0,
    creator: MOCK_ADMIN_KEY.toBase58(),
    assetSymbol: "SOL/USD",
    feedIdHex: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
    question: "SOL breaks $75 by tonight?",
    targetPriceE8: 7_500_000_000,
    targetPriceUsd: 75,
    lockTs: now + 1800,
    resolveTs: now + 3600,
    yesPoolLamports: 2 * LAMPORTS_PER_SOL,
    noPoolLamports: 1 * LAMPORTS_PER_SOL,
    distributablePoolLamports: 0,
    resolvedPriceE8: 0,
    resolvedPriceUsd: 0,
    status: "open",
    winningSide: "none",
    creatorFeePendingLamports: 0,
    protocolFeeBps: 150,
    creatorFeeBps: 50,
  },
  {
    pubkey: "ArenaWon22222222222222222222222222222222222",
    arenaId: 1,
    creator: "OtherHost1111111111111111111111111111111111",
    assetSymbol: "BTC/USD",
    feedIdHex: "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
    question: "BTC stays above $60,000?",
    targetPriceE8: 6_000_000_000_000,
    targetPriceUsd: 60000,
    lockTs: now - 3600,
    resolveTs: now - 1800,
    yesPoolLamports: 1 * LAMPORTS_PER_SOL,
    noPoolLamports: 1 * LAMPORTS_PER_SOL,
    distributablePoolLamports: 1_960_000_000,
    resolvedPriceE8: 6_100_000_000_000,
    resolvedPriceUsd: 61000,
    status: "resolved",
    winningSide: "yes",
    creatorFeePendingLamports: 0,
    protocolFeeBps: 150,
    creatorFeeBps: 50,
  },
];

const mockPositions: Record<string, PositionView> = {
  [mockArenas[1].pubkey]: {
    pubkey: "PosWon111111111111111111111111111111111111",
    arenaPubkey: mockArenas[1].pubkey,
    owner: MOCK_ADMIN_KEY.toBase58(),
    side: "yes",
    amountLamports: 1 * LAMPORTS_PER_SOL,
    claimed: false,
  },
};

describe("CALLOUT Frontend Integration Tests", () => {
  beforeEach(() => {
    mockConnectedPubkey = MOCK_ADMIN_KEY;
    mockPlaceStakeTx.mockClear();
    mockCreateArenaTx.mockClear();
    mockWithdrawTreasuryTx.mockClear();
    useCalloutStore.getState().hydrateForTest({
      activeView: "arenas",
      filterTab: "all",
      assetFilter: "ALL",
      searchQuery: "",
      selectedArenaPubkey: null,
      createModalOpen: false,
      toasts: [],
    });
  });

  it("renders live arenas, Pyth price ticker, and filters by status and search query", async () => {
    const user = userEvent.setup();
    render(<CalloutShell />);

    expect(await screen.findByText("SOL breaks $75 by tonight?")).toBeInTheDocument();
    expect(screen.getByText("BTC stays above $60,000?")).toBeInTheDocument();
    expect(screen.getAllByText("$72.50").length).toBeGreaterThanOrEqual(2);

    // Filter to Live Open -> hides resolved BTC duel
    await user.click(screen.getByRole("button", { name: "Live Open" }));
    expect(screen.getByText("SOL breaks $75 by tonight?")).toBeInTheDocument();
    expect(screen.queryByText("BTC stays above $60,000?")).not.toBeInTheDocument();

    // Search for nonexistent query -> shows clean empty state
    await user.type(screen.getByPlaceholderText("Search calls..."), "nonexistent");
    expect(screen.getByText("No Callouts match your filter")).toBeInTheDocument();
  });

  it("opens StakeModal, validates minimum stake, and submits a valid stake transaction", async () => {
    const user = userEvent.setup();
    render(<CalloutShell />);

    await screen.findByText("SOL breaks $75 by tonight?");
    await user.click(screen.getByRole("button", { name: "Pick YES or NO" }));

    const amountInput = screen.getByLabelText(/Stake Amount \(SOL\)/i);
    await user.clear(amountInput);
    await user.type(amountInput, "0.001");
    await user.click(screen.getByRole("button", { name: /Lock 0.001 SOL/i }));

    expect(await screen.findByText(/Minimum stake is 0.01 SOL/i)).toBeInTheDocument();
    expect(mockPlaceStakeTx).not.toHaveBeenCalled();

    // Enter valid 0.5 SOL stake and submit
    await user.click(screen.getByRole("button", { name: "0.5 SOL" }));
    await user.click(screen.getByRole("button", { name: /Lock 0.5 SOL/i }));

    await waitFor(() => expect(mockPlaceStakeTx).toHaveBeenCalledTimes(1));
  });

  it("opens CreateArenaModal and creates a new Callout", async () => {
    const user = userEvent.setup();
    render(<CalloutShell />);

    await screen.findByText("SOL breaks $75 by tonight?");
    await user.click(screen.getByRole("button", { name: /Start a Callout/i }));
    await user.click(screen.getByRole("button", { name: "Launch Callout On-Chain" }));

    await waitFor(() => expect(mockCreateArenaTx).toHaveBeenCalledTimes(1));
  });

  it("navigates to My Positions and Admin Treasury views and executes admin withdrawal", async () => {
    const user = userEvent.setup();
    render(<CalloutShell />);

    await screen.findByText("SOL breaks $75 by tonight?");

    // Check My Positions shows claimable winning duel
    await user.click(screen.getByRole("button", { name: /My Positions/i }));
    expect(screen.getByText(/My Staked Callouts \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Claim 1\.96 SOL/i)).toBeInTheDocument();

    // Check Admin Treasury view (visible because connected wallet == config.admin)
    await user.click(screen.getByRole("button", { name: /Admin/i }));
    expect(screen.getByText("Admin Treasury & Protocol Controls")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Max" }));
    await user.click(screen.getByRole("button", { name: "Withdraw SOL to Admin Wallet" }));

    await waitFor(() => expect(mockWithdrawTreasuryTx).toHaveBeenCalledTimes(1));
  });
});
