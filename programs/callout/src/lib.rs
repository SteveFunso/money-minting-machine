use anchor_lang::prelude::*;
use anchor_lang::system_program;

pub mod errors;
pub mod pyth;
pub mod state;

use errors::CalloutError;
use pyth::{compute_fee_split, compute_winner_payout, read_verified_pyth_price};
use state::{
    Arena, ArenaStatus, Position, ProtocolConfig, Side, MAX_ARENA_DURATION_SECS, MAX_QUESTION_LEN,
    MAX_SYMBOL_LEN, MAX_TOTAL_FEE_BPS, MIN_STAKE_LAMPORTS,
};

declare_id!("64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE");

#[program]
pub mod callout {
    use super::*;

    /// Sets up the CALLOUT protocol for the very first time.
    ///
    /// Plain-English summary:
    /// Runs once right after deployment. It records your wallet as the protocol admin,
    /// sets the fee split (default: 1.5% to your treasury, 0.5% to whoever hosts a Callout),
    /// and creates the empty Treasury Vault where your revenue will automatically collect.
    ///
    /// ONLY CALL THIS FROM YOUR OWN WALLET.
    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
        protocol_fee_bps: u16,
        creator_fee_bps: u16,
        max_oracle_age_secs: u64,
        min_duration_secs: i64,
        expire_grace_secs: i64,
    ) -> Result<()> {
        let total_fee_bps = protocol_fee_bps
            .checked_add(creator_fee_bps)
            .ok_or(CalloutError::MathOverflow)?;
        require!(total_fee_bps <= MAX_TOTAL_FEE_BPS, CalloutError::FeeTooHigh);
        require!(
            (10..=3600).contains(&max_oracle_age_secs),
            CalloutError::InvalidOracleMaxAge
        );
        require!(
            min_duration_secs >= 1 && expire_grace_secs >= 1,
            CalloutError::InvalidDurationConfig
        );

        let config = &mut ctx.accounts.config;
        config.admin = ctx.accounts.admin.key();
        config.protocol_fee_bps = protocol_fee_bps;
        config.creator_fee_bps = creator_fee_bps;
        config.max_oracle_age_secs = max_oracle_age_secs;
        config.min_duration_secs = min_duration_secs;
        config.expire_grace_secs = expire_grace_secs;
        config.arena_count = 0;
        config.total_volume_lamports = 0;
        config.total_protocol_fees = 0;
        config.total_creator_fees = 0;
        config.paused = false;
        config.bump = ctx.bumps.config;
        config.treasury_bump = ctx.bumps.treasury_vault;

        // Seed TreasuryVault with minimum rent-exempt SOL (~0.00089 SOL) so even tiny
        // first-ever protocol fees can safely deposit without failing Solana rent rules.
        let rent_min = Rent::get()?.minimum_balance(0);
        if ctx.accounts.treasury_vault.lamports() < rent_min {
            let needed = rent_min
                .checked_sub(ctx.accounts.treasury_vault.lamports())
                .ok_or(CalloutError::MathOverflow)?;
            system_program::transfer(
                CpiContext::new(
                    ctx.accounts.system_program.key(),
                    system_program::Transfer {
                        from: ctx.accounts.admin.to_account_info(),
                        to: ctx.accounts.treasury_vault.to_account_info(),
                    },
                ),
                needed,
            )?;
        }

        emit!(ConfigInitialized {
            admin: config.admin,
            protocol_fee_bps,
            creator_fee_bps,
            max_oracle_age_secs,
        });

        Ok(())
    }

    /// Creates a brand-new Callout duel (a timed YES vs. NO price prediction pot).
    ///
    /// Plain-English summary:
    /// Anyone can call this to start a match (for example: "SOL closes above $75 in 15 mins").
    /// It locks in the target price, betting cutoff time, settlement time, and creates a
    /// dedicated escrow vault that only this smart contract controls. Whoever creates the
    /// match automatically earns 0.5% of the pot if both sides get bets.
    pub fn create_arena(
        ctx: Context<CreateArena>,
        question: String,
        asset_symbol: String,
        feed_id: [u8; 32],
        target_price: i64,
        lock_ts: i64,
        resolve_ts: i64,
    ) -> Result<()> {
        let config = &mut ctx.accounts.config;
        require!(!config.paused, CalloutError::ProtocolPaused);

        let trimmed_q = question.trim();
        require!(
            !trimmed_q.is_empty() && trimmed_q.len() <= MAX_QUESTION_LEN,
            CalloutError::InvalidQuestion
        );
        let trimmed_sym = asset_symbol.trim();
        require!(
            !trimmed_sym.is_empty() && trimmed_sym.len() <= MAX_SYMBOL_LEN,
            CalloutError::InvalidAssetSymbol
        );
        require!(target_price > 0, CalloutError::InvalidTargetPrice);

        let now = Clock::get()?.unix_timestamp;
        require!(
            lock_ts >= now.saturating_add(config.min_duration_secs),
            CalloutError::InvalidLockTime
        );
        require!(
            resolve_ts >= lock_ts.saturating_add(config.min_duration_secs)
                && resolve_ts <= now.saturating_add(MAX_ARENA_DURATION_SECS),
            CalloutError::InvalidResolveTime
        );

        let arena_id = config.arena_count;
        config.arena_count = config
            .arena_count
            .checked_add(1)
            .ok_or(CalloutError::MathOverflow)?;

        let arena = &mut ctx.accounts.arena;
        arena.arena_id = arena_id;
        arena.creator = ctx.accounts.creator.key();
        arena.asset_symbol = trimmed_sym.to_string();
        arena.feed_id = feed_id;
        arena.question = trimmed_q.to_string();
        arena.target_price = target_price;
        arena.lock_ts = lock_ts;
        arena.resolve_ts = resolve_ts;
        arena.yes_pool = 0;
        arena.no_pool = 0;
        arena.distributable_pool = 0;
        arena.resolved_price = 0;
        arena.status = ArenaStatus::Open;
        arena.winning_side = Side::None;
        arena.creator_fee_pending = 0;
        arena.protocol_fee_bps = config.protocol_fee_bps;
        arena.creator_fee_bps = config.creator_fee_bps;
        arena.bump = ctx.bumps.arena;
        arena.vault_bump = ctx.bumps.arena_vault;

        // Seed this Arena's isolated vault with minimum rent-exempt SOL (~0.00089 SOL)
        // so integer rounding dust can never cause Solana rent-exemption errors on final claims.
        let rent_min = Rent::get()?.minimum_balance(0);
        if ctx.accounts.arena_vault.lamports() < rent_min {
            let needed = rent_min
                .checked_sub(ctx.accounts.arena_vault.lamports())
                .ok_or(CalloutError::MathOverflow)?;
            system_program::transfer(
                CpiContext::new(
                    ctx.accounts.system_program.key(),
                    system_program::Transfer {
                        from: ctx.accounts.creator.to_account_info(),
                        to: ctx.accounts.arena_vault.to_account_info(),
                    },
                ),
                needed,
            )?;
        }

        emit!(ArenaCreated {
            arena_id,
            arena: arena.key(),
            creator: arena.creator,
            target_price,
            lock_ts,
            resolve_ts,
        });

        Ok(())
    }

    /// Stakes SOL on either the YES side or the NO side of an open Callout.
    ///
    /// Plain-English summary:
    /// Transfers SOL from the player's wallet straight into this match's locked escrow vault
    /// and records their ticket on-chain. Players must stake at least 0.01 SOL, can add more
    /// to their chosen side before betting locks, and cannot hedge both sides from the same wallet.
    pub fn place_stake(ctx: Context<PlaceStake>, side: Side, amount_lamports: u64) -> Result<()> {
        require!(!ctx.accounts.config.paused, CalloutError::ProtocolPaused);
        require!(
            side == Side::Yes || side == Side::No,
            CalloutError::InvalidSide
        );
        require!(
            amount_lamports >= MIN_STAKE_LAMPORTS,
            CalloutError::StakeTooSmall
        );

        let arena = &mut ctx.accounts.arena;
        require!(
            arena.status == ArenaStatus::Open,
            CalloutError::ArenaNotOpen
        );

        let now = Clock::get()?.unix_timestamp;
        require!(now < arena.lock_ts, CalloutError::ArenaLocked);

        let position = &mut ctx.accounts.position;
        if position.amount == 0 {
            // Brand-new position for this wallet in this Arena.
            position.arena = arena.key();
            position.owner = ctx.accounts.player.key();
            position.side = side;
            position.amount = amount_lamports;
            position.claimed = false;
            position.bump = ctx.bumps.position;
        } else {
            // Existing position: player can add more SOL, but only to the same side.
            require!(position.side == side, CalloutError::SideMismatch);
            position.amount = position
                .amount
                .checked_add(amount_lamports)
                .ok_or(CalloutError::MathOverflow)?;
        }

        match side {
            Side::Yes => {
                arena.yes_pool = arena
                    .yes_pool
                    .checked_add(amount_lamports)
                    .ok_or(CalloutError::MathOverflow)?;
            }
            Side::No => {
                arena.no_pool = arena
                    .no_pool
                    .checked_add(amount_lamports)
                    .ok_or(CalloutError::MathOverflow)?;
            }
            Side::None => return err!(CalloutError::InvalidSide),
        }

        // Move player's SOL directly into the isolated ArenaVault escrow PDA.
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.key(),
                system_program::Transfer {
                    from: ctx.accounts.player.to_account_info(),
                    to: ctx.accounts.arena_vault.to_account_info(),
                },
            ),
            amount_lamports,
        )?;

        emit!(StakePlaced {
            arena_id: arena.arena_id,
            player: ctx.accounts.player.key(),
            side,
            amount_lamports,
            yes_pool: arena.yes_pool,
            no_pool: arena.no_pool,
        });

        Ok(())
    }

    /// Settles a Callout once its timer ends by reading the official live Pyth price.
    ///
    /// Plain-English summary:
    /// Anyone can press "Settle" after the settlement time. If nobody took the other side
    /// (one-sided or empty pot), the match switches to Refundable with 0% fees so everyone
    /// gets 100% of their money back. If both sides have bets, the contract reads the live
    /// Pyth price feed, picks the winner, automatically sends 1.5% to your Treasury Vault
    /// and 0.5% to the match creator, and unlocks the remaining 98% for winners to claim.
    pub fn resolve_arena(ctx: Context<ResolveArena>) -> Result<()> {
        let arena = &mut ctx.accounts.arena;
        require!(
            arena.status == ArenaStatus::Open,
            CalloutError::ArenaAlreadyFinalized
        );

        let now = Clock::get()?.unix_timestamp;
        require!(now >= arena.resolve_ts, CalloutError::TooEarlyToResolve);

        // Edge case: empty or one-sided pot -> 100% fee-free refund for everyone.
        if arena.yes_pool == 0 || arena.no_pool == 0 {
            arena.status = ArenaStatus::Refundable;
            arena.winning_side = Side::None;
            arena.distributable_pool = arena
                .yes_pool
                .checked_add(arena.no_pool)
                .ok_or(CalloutError::MathOverflow)?;

            emit!(ArenaRefundable {
                arena_id: arena.arena_id,
                reason: "One-sided or empty pool".to_string(),
            });
            return Ok(());
        }

        // Read and cryptographically validate the official Pyth PriceUpdateV2 account.
        let config = &mut ctx.accounts.config;
        let oracle_info = &ctx.accounts.pyth_price_update;
        let oracle_data = oracle_info.try_borrow_data()?;
        let verified = read_verified_pyth_price(
            oracle_info.owner,
            &oracle_data,
            &arena.feed_id,
            now,
            config.max_oracle_age_secs,
        )?;
        drop(oracle_data);

        let winning_side = if verified.normalized_price >= arena.target_price {
            Side::Yes
        } else {
            Side::No
        };

        let total_pool = arena
            .yes_pool
            .checked_add(arena.no_pool)
            .ok_or(CalloutError::MathOverflow)?;

        let (protocol_fee, creator_fee, distributable_pool) =
            compute_fee_split(total_pool, arena.protocol_fee_bps, arena.creator_fee_bps)?;

        arena.resolved_price = verified.normalized_price;
        arena.winning_side = winning_side;
        arena.distributable_pool = distributable_pool;
        arena.status = ArenaStatus::Resolved;

        // Track global lifetime revenue & volume stats.
        config.total_volume_lamports = config
            .total_volume_lamports
            .checked_add(total_pool)
            .ok_or(CalloutError::MathOverflow)?;
        config.total_protocol_fees = config
            .total_protocol_fees
            .checked_add(protocol_fee)
            .ok_or(CalloutError::MathOverflow)?;
        config.total_creator_fees = config
            .total_creator_fees
            .checked_add(creator_fee)
            .ok_or(CalloutError::MathOverflow)?;

        let arena_key = arena.key();
        let vault_seeds: &[&[u8]] = &[b"arena_vault", arena_key.as_ref(), &[arena.vault_bump]];
        let signer_seeds = &[vault_seeds];

        // 1. Automatically route the protocol fee (1.5%) straight into TreasuryVault.
        if protocol_fee > 0 {
            system_program::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.system_program.key(),
                    system_program::Transfer {
                        from: ctx.accounts.arena_vault.to_account_info(),
                        to: ctx.accounts.treasury_vault.to_account_info(),
                    },
                    signer_seeds,
                ),
                protocol_fee,
            )?;
        }

        // 2. Automatically pay the match creator (0.5%) directly to their wallet.
        //    Anti-griefing safeguard: if the creator drained their own wallet to 0 SOL and
        //    creator_fee is below Solana's rent-exempt minimum, hold it safely in
        //    `creator_fee_pending` so settlement never fails.
        if creator_fee > 0 {
            let rent_min = Rent::get()?.minimum_balance(0);
            let creator_after = ctx.accounts.creator.lamports().saturating_add(creator_fee);
            if creator_after >= rent_min {
                system_program::transfer(
                    CpiContext::new_with_signer(
                        ctx.accounts.system_program.key(),
                        system_program::Transfer {
                            from: ctx.accounts.arena_vault.to_account_info(),
                            to: ctx.accounts.creator.to_account_info(),
                        },
                        signer_seeds,
                    ),
                    creator_fee,
                )?;
            } else {
                arena.creator_fee_pending = arena
                    .creator_fee_pending
                    .checked_add(creator_fee)
                    .ok_or(CalloutError::MathOverflow)?;
            }
        }

        emit!(ArenaResolved {
            arena_id: arena.arena_id,
            resolved_price: verified.normalized_price,
            winning_side,
            total_pool,
            protocol_fee,
            creator_fee,
            distributable_pool,
        });

        Ok(())
    }

    /// Emergency anti-stuck-funds escape hatch for any Callout left unresolved past its grace window.
    ///
    /// Plain-English summary:
    /// If an oracle feed ever goes offline and a match still hasn't settled 24 hours after its
    /// deadline, ANY player can call this to mark the match Refundable so everyone can take
    /// 100% of their SOL back with zero fees. User money can never get trapped.
    pub fn cancel_expired_arena(ctx: Context<CancelExpiredArena>) -> Result<()> {
        let arena = &mut ctx.accounts.arena;
        require!(
            arena.status == ArenaStatus::Open,
            CalloutError::ArenaAlreadyFinalized
        );

        let now = Clock::get()?.unix_timestamp;
        let expiry_ts = arena
            .resolve_ts
            .saturating_add(ctx.accounts.config.expire_grace_secs);
        require!(now >= expiry_ts, CalloutError::GraceWindowNotElapsed);

        arena.status = ArenaStatus::Refundable;
        arena.winning_side = Side::None;
        arena.distributable_pool = arena
            .yes_pool
            .checked_add(arena.no_pool)
            .ok_or(CalloutError::MathOverflow)?;

        emit!(ArenaRefundable {
            arena_id: arena.arena_id,
            reason: "Grace window elapsed without oracle settlement".to_string(),
        });

        Ok(())
    }

    /// Lets a winning player claim their share of the pot (or any player claim a 100% refund).
    ///
    /// Plain-English summary:
    /// After a match settles, winners click "Claim" to call this function. It checks that
    /// they backed the winning side and haven't claimed yet, calculates their exact proportional
    /// share of the 98% payout pool, and sends SOL straight to their wallet. If the match was
    /// marked Refundable, every participant gets 100% of their original stake back.
    pub fn claim_payout(ctx: Context<ClaimPayout>) -> Result<()> {
        let arena = &ctx.accounts.arena;
        let position = &mut ctx.accounts.position;

        require!(!position.claimed, CalloutError::AlreadyClaimed);
        require!(
            arena.status == ArenaStatus::Resolved || arena.status == ArenaStatus::Refundable,
            CalloutError::ArenaNotFinalized
        );

        let payout_lamports = if arena.status == ArenaStatus::Refundable {
            position.amount
        } else {
            require!(
                position.side == arena.winning_side,
                CalloutError::NotAWinner
            );
            let winning_pool = match arena.winning_side {
                Side::Yes => arena.yes_pool,
                Side::No => arena.no_pool,
                Side::None => return err!(CalloutError::ArenaNotFinalized),
            };
            compute_winner_payout(position.amount, arena.distributable_pool, winning_pool)?
        };

        position.claimed = true;

        let arena_key = arena.key();
        let vault_seeds: &[&[u8]] = &[b"arena_vault", arena_key.as_ref(), &[arena.vault_bump]];
        let signer_seeds = &[vault_seeds];

        if payout_lamports > 0 {
            system_program::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.system_program.key(),
                    system_program::Transfer {
                        from: ctx.accounts.arena_vault.to_account_info(),
                        to: ctx.accounts.player.to_account_info(),
                    },
                    signer_seeds,
                ),
                payout_lamports,
            )?;
        }

        emit!(PayoutClaimed {
            arena_id: arena.arena_id,
            player: ctx.accounts.player.key(),
            payout_lamports,
            was_refund: arena.status == ArenaStatus::Refundable,
        });

        Ok(())
    }

    /// Lets an arena creator sweep any deferred host fee that couldn't be auto-sent at settlement.
    ///
    /// Plain-English summary:
    /// Normally a match creator's 0.5% cut is paid automatically the instant a match settles.
    /// If their wallet happened to be completely empty at settlement, their fee is held safely
    /// here until they click Claim.
    pub fn claim_creator_fee(ctx: Context<ClaimCreatorFee>) -> Result<()> {
        let arena = &mut ctx.accounts.arena;
        let amount = arena.creator_fee_pending;
        require!(amount > 0, CalloutError::NoCreatorFeePending);

        arena.creator_fee_pending = 0;

        let arena_key = arena.key();
        let vault_seeds: &[&[u8]] = &[b"arena_vault", arena_key.as_ref(), &[arena.vault_bump]];
        let signer_seeds = &[vault_seeds];

        system_program::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.system_program.key(),
                system_program::Transfer {
                    from: ctx.accounts.arena_vault.to_account_info(),
                    to: ctx.accounts.creator.to_account_info(),
                },
                signer_seeds,
            ),
            amount,
        )?;

        Ok(())
    }

    /// Withdraws accumulated protocol revenue from the Treasury Vault to your admin wallet.
    ///
    /// Plain-English summary:
    /// This is how you get paid. It sends the SOL revenue collected from 1.5% match fees out of
    /// the Treasury Vault and directly into your wallet. It can NEVER touch user stakes inside
    /// active Callout vaults, and leaves the tiny 0.00089 SOL rent reserve in the vault.
    ///
    /// ONLY CALL THIS FROM YOUR OWN WALLET.
    pub fn withdraw_treasury(ctx: Context<WithdrawTreasury>, amount_lamports: u64) -> Result<()> {
        require!(amount_lamports > 0, CalloutError::ZeroWithdrawal);

        let rent_min = Rent::get()?.minimum_balance(0);
        let available = ctx
            .accounts
            .treasury_vault
            .lamports()
            .saturating_sub(rent_min);
        require!(
            amount_lamports <= available,
            CalloutError::InsufficientTreasuryBalance
        );

        let treasury_seeds: &[&[u8]] = &[b"treasury", &[ctx.accounts.config.treasury_bump]];
        let signer_seeds = &[treasury_seeds];

        system_program::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.system_program.key(),
                system_program::Transfer {
                    from: ctx.accounts.treasury_vault.to_account_info(),
                    to: ctx.accounts.admin.to_account_info(),
                },
                signer_seeds,
            ),
            amount_lamports,
        )?;

        emit!(TreasuryWithdrawn {
            admin: ctx.accounts.admin.key(),
            amount_lamports,
        });

        Ok(())
    }

    /// Updates protocol fee settings, oracle freshness threshold, or emergency pause switch.
    ///
    /// Plain-English summary:
    /// Lets you tweak future fee splits (still hard-capped at 5% max so users know you can't
    /// rug them), adjust how fresh Pyth prices must be, or pause new matches during maintenance.
    /// Pausing NEVER blocks users from settling or claiming existing pots.
    ///
    /// ONLY CALL THIS FROM YOUR OWN WALLET.
    pub fn update_config(
        ctx: Context<UpdateConfig>,
        protocol_fee_bps: u16,
        creator_fee_bps: u16,
        max_oracle_age_secs: u64,
        paused: bool,
    ) -> Result<()> {
        let total_fee_bps = protocol_fee_bps
            .checked_add(creator_fee_bps)
            .ok_or(CalloutError::MathOverflow)?;
        require!(total_fee_bps <= MAX_TOTAL_FEE_BPS, CalloutError::FeeTooHigh);
        require!(
            (10..=3600).contains(&max_oracle_age_secs),
            CalloutError::InvalidOracleMaxAge
        );

        let config = &mut ctx.accounts.config;
        config.protocol_fee_bps = protocol_fee_bps;
        config.creator_fee_bps = creator_fee_bps;
        config.max_oracle_age_secs = max_oracle_age_secs;
        config.paused = paused;

        emit!(ConfigUpdated {
            admin: config.admin,
            protocol_fee_bps,
            creator_fee_bps,
            max_oracle_age_secs,
            paused,
        });

        Ok(())
    }
}

// ============================================================================
// Account Validation Structs
// ============================================================================

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = 8 + ProtocolConfig::INIT_SPACE,
        seeds = [b"config"],
        bump,
    )]
    pub config: Account<'info, ProtocolConfig>,

    /// CHECK: Dedicated System-owned SOL vault PDA derived from `["treasury"]`.
    #[account(
        mut,
        seeds = [b"treasury"],
        bump,
    )]
    pub treasury_vault: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CreateArena<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,

    #[account(
        mut,
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        init,
        payer = creator,
        space = 8 + Arena::INIT_SPACE,
        seeds = [b"arena", config.arena_count.to_le_bytes().as_ref()],
        bump,
    )]
    pub arena: Account<'info, Arena>,

    /// CHECK: Isolated System-owned SOL escrow PDA for this Arena.
    #[account(
        mut,
        seeds = [b"arena_vault", arena.key().as_ref()],
        bump,
    )]
    pub arena_vault: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PlaceStake<'info> {
    #[account(mut)]
    pub player: Signer<'info>,

    #[account(
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [b"arena", arena.arena_id.to_le_bytes().as_ref()],
        bump = arena.bump,
    )]
    pub arena: Account<'info, Arena>,

    /// CHECK: Isolated System-owned SOL escrow PDA for this Arena.
    #[account(
        mut,
        seeds = [b"arena_vault", arena.key().as_ref()],
        bump = arena.vault_bump,
    )]
    pub arena_vault: UncheckedAccount<'info>,

    #[account(
        init_if_needed,
        payer = player,
        space = 8 + Position::INIT_SPACE,
        seeds = [b"position", arena.key().as_ref(), player.key().as_ref()],
        bump,
    )]
    pub position: Account<'info, Position>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ResolveArena<'info> {
    /// Anyone can trigger settlement once `resolve_ts` passes (permissionless).
    pub resolver: Signer<'info>,

    #[account(
        mut,
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [b"arena", arena.arena_id.to_le_bytes().as_ref()],
        bump = arena.bump,
        has_one = creator,
    )]
    pub arena: Account<'info, Arena>,

    /// CHECK: Isolated System-owned SOL escrow PDA for this Arena.
    #[account(
        mut,
        seeds = [b"arena_vault", arena.key().as_ref()],
        bump = arena.vault_bump,
    )]
    pub arena_vault: UncheckedAccount<'info>,

    /// CHECK: Protocol Treasury Vault PDA verified by seeds & config bump.
    #[account(
        mut,
        seeds = [b"treasury"],
        bump = config.treasury_bump,
    )]
    pub treasury_vault: UncheckedAccount<'info>,

    /// CHECK: Verified via `has_one = creator` on `arena`; receives 0.5% host fee.
    #[account(mut)]
    pub creator: UncheckedAccount<'info>,

    /// CHECK: Verified inside `read_verified_pyth_price` against official Pyth Receiver program ID,
    /// PriceUpdateV2 discriminator, Full verification level, expected feed_id, and freshness.
    pub pyth_price_update: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CancelExpiredArena<'info> {
    pub caller: Signer<'info>,

    #[account(
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [b"arena", arena.arena_id.to_le_bytes().as_ref()],
        bump = arena.bump,
    )]
    pub arena: Account<'info, Arena>,
}

#[derive(Accounts)]
pub struct ClaimPayout<'info> {
    #[account(mut)]
    pub player: Signer<'info>,

    #[account(
        seeds = [b"arena", arena.arena_id.to_le_bytes().as_ref()],
        bump = arena.bump,
    )]
    pub arena: Account<'info, Arena>,

    /// CHECK: Isolated System-owned SOL escrow PDA for this Arena.
    #[account(
        mut,
        seeds = [b"arena_vault", arena.key().as_ref()],
        bump = arena.vault_bump,
    )]
    pub arena_vault: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [b"position", arena.key().as_ref(), player.key().as_ref()],
        bump = position.bump,
        constraint = position.owner == player.key(),
        constraint = position.arena == arena.key(),
    )]
    pub position: Account<'info, Position>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimCreatorFee<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,

    #[account(
        mut,
        seeds = [b"arena", arena.arena_id.to_le_bytes().as_ref()],
        bump = arena.bump,
        has_one = creator,
    )]
    pub arena: Account<'info, Arena>,

    /// CHECK: Isolated System-owned SOL escrow PDA for this Arena.
    #[account(
        mut,
        seeds = [b"arena_vault", arena.key().as_ref()],
        bump = arena.vault_bump,
    )]
    pub arena_vault: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct WithdrawTreasury<'info> {
    #[account(
        mut,
        constraint = admin.key() == config.admin @ CalloutError::UnauthorizedAdmin
    )]
    pub admin: Signer<'info>,

    #[account(
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, ProtocolConfig>,

    /// CHECK: Dedicated TreasuryVault PDA holding protocol revenue.
    #[account(
        mut,
        seeds = [b"treasury"],
        bump = config.treasury_bump,
    )]
    pub treasury_vault: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    #[account(
        constraint = admin.key() == config.admin @ CalloutError::UnauthorizedAdmin
    )]
    pub admin: Signer<'info>,

    #[account(
        mut,
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, ProtocolConfig>,
}

// ============================================================================
// On-Chain Events (Indexed cleanly by explorers & future indexers)
// ============================================================================

#[event]
pub struct ConfigInitialized {
    pub admin: Pubkey,
    pub protocol_fee_bps: u16,
    pub creator_fee_bps: u16,
    pub max_oracle_age_secs: u64,
}

#[event]
pub struct ConfigUpdated {
    pub admin: Pubkey,
    pub protocol_fee_bps: u16,
    pub creator_fee_bps: u16,
    pub max_oracle_age_secs: u64,
    pub paused: bool,
}

#[event]
pub struct ArenaCreated {
    pub arena_id: u64,
    pub arena: Pubkey,
    pub creator: Pubkey,
    pub target_price: i64,
    pub lock_ts: i64,
    pub resolve_ts: i64,
}

#[event]
pub struct StakePlaced {
    pub arena_id: u64,
    pub player: Pubkey,
    pub side: Side,
    pub amount_lamports: u64,
    pub yes_pool: u64,
    pub no_pool: u64,
}

#[event]
pub struct ArenaResolved {
    pub arena_id: u64,
    pub resolved_price: i64,
    pub winning_side: Side,
    pub total_pool: u64,
    pub protocol_fee: u64,
    pub creator_fee: u64,
    pub distributable_pool: u64,
}

#[event]
pub struct ArenaRefundable {
    pub arena_id: u64,
    pub reason: String,
}

#[event]
pub struct PayoutClaimed {
    pub arena_id: u64,
    pub player: Pubkey,
    pub payout_lamports: u64,
    pub was_refund: bool,
}

#[event]
pub struct TreasuryWithdrawn {
    pub admin: Pubkey,
    pub amount_lamports: u64,
}
