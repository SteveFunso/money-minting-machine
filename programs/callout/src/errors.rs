use anchor_lang::prelude::*;

/// Every error the CALLOUT program can return, with a plain-English explanation
/// so the frontend can display clear messages instead of cryptic error codes.
#[error_code]
pub enum CalloutError {
    #[msg("Combined protocol and creator fee cannot exceed 5.00% (500 bps).")]
    FeeTooHigh,

    #[msg("Oracle maximum age must be between 10 seconds and 3600 seconds.")]
    InvalidOracleMaxAge,

    #[msg("Minimum duration and grace window must be at least 1 second.")]
    InvalidDurationConfig,

    #[msg("Protocol is temporarily paused by the admin. Existing pots can still settle and pay out.")]
    ProtocolPaused,

    #[msg("Question cannot be empty and must be 120 characters or fewer.")]
    InvalidQuestion,

    #[msg("Asset symbol cannot be empty and must be 8 characters or fewer.")]
    InvalidAssetSymbol,

    #[msg("Target price must be greater than zero.")]
    InvalidTargetPrice,

    #[msg("Betting lock time must be in the future (respecting minimum duration).")]
    InvalidLockTime,

    #[msg("Settlement time must be after betting lock time and within 7 days.")]
    InvalidResolveTime,

    #[msg("Minimum stake is 0.01 SOL (10,000,000 lamports).")]
    StakeTooSmall,

    #[msg("Betting is closed for this Callout because the lock timer has passed.")]
    ArenaLocked,

    #[msg("This Callout is no longer open for new stakes.")]
    ArenaNotOpen,

    #[msg("You already staked on the opposite side of this Callout. One side per wallet per match.")]
    SideMismatch,

    #[msg("Invalid side selected. Choose YES (1) or NO (2).")]
    InvalidSide,

    #[msg("Cannot settle yet — wait until the settlement timer finishes.")]
    TooEarlyToResolve,

    #[msg("This Callout has already been settled or marked refundable.")]
    ArenaAlreadyFinalized,

    #[msg("Provided price account is not owned by the official Pyth Receiver program.")]
    InvalidOracleOwner,

    #[msg("Provided price account is not a valid Pyth PriceUpdateV2 account.")]
    InvalidOracleAccount,

    #[msg("Pyth price update is not fully verified.")]
    OracleNotFullyVerified,

    #[msg("Provided Pyth feed ID does not match this Callout's asset.")]
    OracleFeedMismatch,

    #[msg("Pyth oracle price is stale or out of acceptable clock drift range.")]
    StaleOraclePrice,

    #[msg("Pyth oracle returned a non-positive or unnormalizable price.")]
    InvalidOraclePrice,

    #[msg("Cannot cancel yet — the 24-hour grace window after settlement has not elapsed.")]
    GraceWindowNotElapsed,

    #[msg("This Callout has not settled yet, so payouts are not available.")]
    ArenaNotFinalized,

    #[msg("You have already claimed your payout or refund for this Callout.")]
    AlreadyClaimed,

    #[msg("Your side did not win this Callout.")]
    NotAWinner,

    #[msg("No unclaimed creator fee is available for this Callout.")]
    NoCreatorFeePending,

    #[msg("Only the protocol admin wallet is allowed to call this function.")]
    UnauthorizedAdmin,

    #[msg("Withdrawal amount must be greater than zero.")]
    ZeroWithdrawal,

    #[msg("Requested withdrawal exceeds available treasury balance (excluding rent reserve).")]
    InsufficientTreasuryBalance,

    #[msg("Arithmetic overflow occurred during calculation.")]
    MathOverflow,
}
