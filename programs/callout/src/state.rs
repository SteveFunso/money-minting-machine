use anchor_lang::prelude::*;

/// Hard-coded maximum combined fee (protocol + creator) = 5.00% (500 basis points).
/// Even the admin can never raise total fees above 5%.
pub const MAX_TOTAL_FEE_BPS: u16 = 500;

/// Minimum stake allowed per deposit: 0.01 SOL (10,000,000 lamports).
pub const MIN_STAKE_LAMPORTS: u64 = 10_000_000;

/// Maximum duration from now until resolution: 7 days.
pub const MAX_ARENA_DURATION_SECS: i64 = 7 * 86_400;

/// Maximum question length stored on-chain.
pub const MAX_QUESTION_LEN: usize = 120;

/// Maximum asset symbol length (e.g. "SOL/USD").
pub const MAX_SYMBOL_LEN: usize = 8;

/// Which side a player is backing in a Callout duel.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum Side {
    /// None / unset (used for winning_side before resolution).
    None,
    /// Player bets actual_price >= target_price at settlement.
    Yes,
    /// Player bets actual_price < target_price at settlement.
    No,
}

/// Lifecycle state of a single Callout arena.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum ArenaStatus {
    /// Accepting stakes (until lock_ts) and awaiting settlement (at resolve_ts).
    Open,
    /// Settled via Pyth price feed; winners split distributable_pool.
    Resolved,
    /// One-sided pot OR expired past grace window; 100% fee-free refunds enabled.
    Refundable,
}

/// Global singleton settings for the CALLOUT protocol.
/// PDA seeds: ["config"]
#[account]
#[derive(InitSpace)]
pub struct ProtocolConfig {
    /// The founder/admin wallet allowed to withdraw treasury fees and update config.
    pub admin: Pubkey,
    /// Protocol treasury cut in basis points (default 150 = 1.50%).
    pub protocol_fee_bps: u16,
    /// Match host/creator cut in basis points (default 50 = 0.50%).
    pub creator_fee_bps: u16,
    /// Maximum acceptable age (in seconds) of a Pyth price update during settlement.
    pub max_oracle_age_secs: u64,
    /// Minimum time (in seconds) before lock_ts and between lock_ts & resolve_ts.
    pub min_duration_secs: i64,
    /// Grace window (in seconds) after resolve_ts before anyone can cancel an unsettled pot.
    pub expire_grace_secs: i64,
    /// Total number of arenas ever created (also used as next arena_id).
    pub arena_count: u64,
    /// Lifetime SOL volume (in lamports) across all resolved two-sided arenas.
    pub total_volume_lamports: u64,
    /// Lifetime protocol fees (in lamports) collected into TreasuryVault.
    pub total_protocol_fees: u64,
    /// Lifetime creator fees (in lamports) earned by match hosts.
    pub total_creator_fees: u64,
    /// Emergency pause switch: stops new arenas & stakes while keeping settle/claim open.
    pub paused: bool,
    /// PDA bump for ProtocolConfig.
    pub bump: u8,
    /// PDA bump for TreasuryVault.
    pub treasury_bump: u8,
}

/// State for a single PvP prediction duel ("Callout").
/// PDA seeds: ["arena", arena_id.to_le_bytes()]
#[account]
#[derive(InitSpace)]
pub struct Arena {
    /// Sequential unique ID of this arena.
    pub arena_id: u64,
    /// Wallet that created this Callout (earns creator_fee_bps when two-sided match settles).
    pub creator: Pubkey,
    /// Short ticker label, e.g. "SOL/USD".
    #[max_len(8)]
    pub asset_symbol: String,
    /// 32-byte Pyth Network price feed ID (e.g. SOL/USD feed).
    pub feed_id: [u8; 32],
    /// Plain-English Callout headline, e.g. "SOL closes above $75 by midnight".
    #[max_len(120)]
    pub question: String,
    /// Target price scaled to 10^-8 (e.g. $75.00 = 7_500_000_000).
    pub target_price: i64,
    /// Unix timestamp (seconds) when betting stops.
    pub lock_ts: i64,
    /// Unix timestamp (seconds) when anyone can trigger settlement via Pyth.
    pub resolve_ts: i64,
    /// Total lamports staked on YES.
    pub yes_pool: u64,
    /// Total lamports staked on NO.
    pub no_pool: u64,
    /// Net lamports reserved for winning claims (total_pool - protocol_fee - creator_fee).
    pub distributable_pool: u64,
    /// Final verified Pyth price (scaled to 10^-8) recorded at resolution.
    pub resolved_price: i64,
    /// Current lifecycle status.
    pub status: ArenaStatus,
    /// Winning side (Side::None until Resolved).
    pub winning_side: Side,
    /// Deferred creator fee lamports (used only if direct payout to creator failed rent check).
    pub creator_fee_pending: u64,
    /// Snapshot of protocol_fee_bps at creation time so admin cannot retroactively change fees.
    pub protocol_fee_bps: u16,
    /// Snapshot of creator_fee_bps at creation time so host cut is guaranteed immutable.
    pub creator_fee_bps: u16,
    /// PDA bump for Arena.
    pub bump: u8,
    /// PDA bump for this Arena's isolated ArenaVault.
    pub vault_bump: u8,
}

/// One user's committed stake in one specific Arena.
/// PDA seeds: ["position", arena.key(), owner.key()]
#[account]
#[derive(InitSpace)]
pub struct Position {
    /// The Arena this position belongs to.
    pub arena: Pubkey,
    /// The player's wallet address.
    pub owner: Pubkey,
    /// Which side the player chose (Yes or No).
    pub side: Side,
    /// Total lamports staked by this player in this Arena.
    pub amount: u64,
    /// Whether the player has already claimed their winnings or refund.
    pub claimed: bool,
    /// PDA bump for Position.
    pub bump: u8,
}
