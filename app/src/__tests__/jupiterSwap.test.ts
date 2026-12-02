import { describe, expect, it } from "vitest";
import { WSOL_MINT } from "../lib/constants";
import { computeSwapFeePlan } from "../lib/jupiterSwap";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const BONK_MINT = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

describe("Mainnet Instant Swap fee & rent-guard math", () => {
  it("charges 0.85% on SOL -> USDC swaps above rent minimum even when fee wallet starts at 0 SOL", () => {
    const plan = computeSwapFeePlan({
      inputMint: WSOL_MINT,
      outputMint: USDC_MINT,
      inputAmountAtomic: 1_000_000_000n, // 1 SOL
      feeReceiverCurrentLamports: 0,
    });
    expect(plan.feeMode).toBe("sol-input");
    expect(plan.feeLamports).toBe(8_500_000); // 0.0085 SOL > 0.00089 SOL rent min
    expect(plan.swapAmountAtomic).toBe(991_500_000n);
    expect(plan.feeWaivedForRent).toBe(false);
  });

  it("waives micro-swap fee when fee wallet starts at 0 SOL so transaction never fails rent check", () => {
    const plan = computeSwapFeePlan({
      inputMint: WSOL_MINT,
      outputMint: USDC_MINT,
      inputAmountAtomic: 50_000_000n, // 0.05 SOL -> 0.85% = 425,000 lamports < 890,880 rent min
      feeReceiverCurrentLamports: 0,
    });
    expect(plan.feeLamports).toBe(0);
    expect(plan.feeWaivedForRent).toBe(true);
    expect(plan.swapAmountAtomic).toBe(50_000_000n);
  });

  it("collects micro-swap fees normally once fee wallet is already rent-exempt", () => {
    const plan = computeSwapFeePlan({
      inputMint: WSOL_MINT,
      outputMint: USDC_MINT,
      inputAmountAtomic: 50_000_000n,
      feeReceiverCurrentLamports: 1_000_000,
    });
    expect(plan.feeLamports).toBe(425_000);
    expect(plan.feeWaivedForRent).toBe(false);
  });

  it("charges 0.85% on USDC -> SOL output swaps and 0% on token-to-token swaps", () => {
    const solOut = computeSwapFeePlan({
      inputMint: USDC_MINT,
      outputMint: WSOL_MINT,
      inputAmountAtomic: 100_000_000n,
      estimatedOutputLamports: 2_000_000_000n,
      feeReceiverCurrentLamports: 0,
    });
    expect(solOut.feeMode).toBe("sol-output");
    expect(solOut.feeLamports).toBe(17_000_000);

    const tokenToToken = computeSwapFeePlan({
      inputMint: USDC_MINT,
      outputMint: BONK_MINT,
      inputAmountAtomic: 100_000_000n,
      feeReceiverCurrentLamports: 1_000_000,
    });
    expect(tokenToToken.feeMode).toBe("token-to-token");
    expect(tokenToToken.feeLamports).toBe(0);
  });
});
