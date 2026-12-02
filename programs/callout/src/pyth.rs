use anchor_lang::prelude::*;
use crate::errors::CalloutError;

/// Official Pyth Solana Receiver Program ID (same on Devnet and Mainnet):
/// `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`
pub const PYTH_RECEIVER_PROGRAM_ID: Pubkey =
    pubkey!("rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ");

/// Standard Anchor 8-byte discriminator for `PriceUpdateV2` (`sha256("account:PriceUpdateV2")[..8]`).
pub const PRICE_UPDATE_V2_DISCRIMINATOR: [u8; 8] = [34, 241, 35, 99, 157, 126, 244, 205];

/// Canonical target exponent used by CALLOUT for all target prices (10^-8, i.e., $1.00 = 100_000_000).
pub const TARGET_EXPONENT: i32 = -8;

/// Allowed forward clock drift (in seconds) between Pyth publish_time and Solana cluster Clock.
pub const MAX_FUTURE_DRIFT_SECS: i64 = 30;

/// Verified price payload parsed from an on-chain Pyth `PriceUpdateV2` account.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct VerifiedPythPrice {
    /// Price normalized to 10^-8 USD scale.
    pub normalized_price: i64,
    /// Unix timestamp when Pyth published this price.
    pub publish_time: i64,
}

/// Parses and cryptographically validates a Pyth `PriceUpdateV2` account directly from raw bytes.
///
/// Plain-English summary:
/// Checks that the price account truly belongs to the official Pyth Receiver program,
/// has full Wormhole signature verification, matches the exact asset requested by this Callout,
/// is fresh (not stale or from the future), and converts the price into a standard 8-decimal integer.
pub fn read_verified_pyth_price(
    account_owner: &Pubkey,
    data: &[u8],
    expected_feed_id: &[u8; 32],
    current_unix_ts: i64,
    max_age_secs: u64,
) -> Result<VerifiedPythPrice> {
    // 1. Confirm account is owned by the official Pyth Receiver program.
    require_keys_eq!(
        *account_owner,
        PYTH_RECEIVER_PROGRAM_ID,
        CalloutError::InvalidOracleOwner
    );

    // Minimum size for PriceUpdateV2 with VerificationLevel::Full:
    // 8 (disc) + 32 (write_authority) + 1 (Full tag) + 32 (feed_id) + 8 (price) + 8 (conf) + 4 (expo) + 8 (publish_time) = 101 bytes
    require!(data.len() >= 101, CalloutError::InvalidOracleAccount);

    // 2. Verify Anchor account discriminator matches PriceUpdateV2.
    require!(
        data[0..8] == PRICE_UPDATE_V2_DISCRIMINATOR,
        CalloutError::InvalidOracleAccount
    );

    // 3. Verify VerificationLevel enum tag at byte 40:
    //    0 = Partial { num_signatures: u8 }, 1 = Full
    //    We strictly require Full verification (tag == 1).
    require!(data[40] == 1, CalloutError::OracleNotFullyVerified);

    let msg_offset = 41;

    // 4. Verify the 32-byte feed_id matches the Arena's asset feed.
    let feed_id = &data[msg_offset..msg_offset + 32];
    require!(feed_id == expected_feed_id, CalloutError::OracleFeedMismatch);

    // 5. Read little-endian price, exponent, and publish_time.
    let raw_price = i64::from_le_bytes(
        data[msg_offset + 32..msg_offset + 40]
            .try_into()
            .map_err(|_| CalloutError::InvalidOracleAccount)?,
    );
    let exponent = i32::from_le_bytes(
        data[msg_offset + 48..msg_offset + 52]
            .try_into()
            .map_err(|_| CalloutError::InvalidOracleAccount)?,
    );
    let publish_time = i64::from_le_bytes(
        data[msg_offset + 52..msg_offset + 60]
            .try_into()
            .map_err(|_| CalloutError::InvalidOracleAccount)?,
    );

    // 6. Enforce freshness & protect against clock drift.
    require!(
        publish_time <= current_unix_ts.saturating_add(MAX_FUTURE_DRIFT_SECS),
        CalloutError::StaleOraclePrice
    );
    let age_secs = current_unix_ts.saturating_sub(publish_time);
    require!(
        age_secs <= max_age_secs as i64,
        CalloutError::StaleOraclePrice
    );

    // 7. Require positive price and normalize to canonical 10^-8 scale.
    require!(raw_price > 0, CalloutError::InvalidOraclePrice);
    let normalized_price = normalize_price_to_e8(raw_price, exponent)?;

    Ok(VerifiedPythPrice {
        normalized_price,
        publish_time,
    })
}

/// Converts a Pyth `(price, exponent)` pair into canonical 10^-8 precision using overflow-safe math.
pub fn normalize_price_to_e8(raw_price: i64, exponent: i32) -> Result<i64> {
    require!(raw_price > 0, CalloutError::InvalidOraclePrice);
    let exp_diff = exponent
        .checked_sub(TARGET_EXPONENT)
        .ok_or(CalloutError::InvalidOraclePrice)?;

    let scaled: i128 = if exp_diff == 0 {
        raw_price as i128
    } else if exp_diff > 0 {
        require!(exp_diff <= 18, CalloutError::InvalidOraclePrice);
        let factor = 10_i128.pow(exp_diff as u32);
        (raw_price as i128)
            .checked_mul(factor)
            .ok_or(CalloutError::InvalidOraclePrice)?
    } else {
        let shift = exp_diff.unsigned_abs();
        require!(shift <= 18, CalloutError::InvalidOraclePrice);
        let divisor = 10_i128.pow(shift);
        (raw_price as i128)
            .checked_div(divisor)
            .ok_or(CalloutError::InvalidOraclePrice)?
    };

    let result = i64::try_from(scaled).map_err(|_| CalloutError::InvalidOraclePrice)?;
    require!(result > 0, CalloutError::InvalidOraclePrice);
    Ok(result)
}

/// Pure math helper: computes `(protocol_fee, creator_fee, distributable_pool)` for a settled pot.
/// Uses u128 intermediates to guarantee zero overflow and zero insolvency.
pub fn compute_fee_split(
    total_pool: u64,
    protocol_fee_bps: u16,
    creator_fee_bps: u16,
) -> Result<(u64, u64, u64)> {
    let total = total_pool as u128;
    let protocol_fee = total
        .checked_mul(protocol_fee_bps as u128)
        .ok_or(CalloutError::MathOverflow)?
        / 10_000;
    let creator_fee = total
        .checked_mul(creator_fee_bps as u128)
        .ok_or(CalloutError::MathOverflow)?
        / 10_000;

    let protocol_fee_u64 = u64::try_from(protocol_fee).map_err(|_| CalloutError::MathOverflow)?;
    let creator_fee_u64 = u64::try_from(creator_fee).map_err(|_| CalloutError::MathOverflow)?;

    let distributable = total_pool
        .checked_sub(protocol_fee_u64)
        .ok_or(CalloutError::MathOverflow)?
        .checked_sub(creator_fee_u64)
        .ok_or(CalloutError::MathOverflow)?;

    Ok((protocol_fee_u64, creator_fee_u64, distributable))
}

/// Pure math helper: computes one winner's proportional payout (floored so the vault can never run dry).
pub fn compute_winner_payout(
    stake_amount: u64,
    distributable_pool: u64,
    winning_pool: u64,
) -> Result<u64> {
    require!(winning_pool > 0, CalloutError::MathOverflow);
    let payout = (stake_amount as u128)
        .checked_mul(distributable_pool as u128)
        .ok_or(CalloutError::MathOverflow)?
        / (winning_pool as u128);
    u64::try_from(payout).map_err(|_| CalloutError::MathOverflow.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn build_mock_pyth_bytes(
        disc: [u8; 8],
        verification_tag: u8,
        feed_id: [u8; 32],
        price: i64,
        expo: i32,
        publish_time: i64,
    ) -> Vec<u8> {
        let mut buf = vec![0u8; 134];
        buf[0..8].copy_from_slice(&disc);
        buf[40] = verification_tag;
        let off = 41;
        buf[off..off + 32].copy_from_slice(&feed_id);
        buf[off + 32..off + 40].copy_from_slice(&price.to_le_bytes());
        buf[off + 40..off + 48].copy_from_slice(&50_000_u64.to_le_bytes());
        buf[off + 48..off + 52].copy_from_slice(&expo.to_le_bytes());
        buf[off + 52..off + 60].copy_from_slice(&publish_time.to_le_bytes());
        buf
    }

    #[test]
    fn parses_valid_pyth_price_update_v2() {
        let feed_id = [7u8; 32];
        let now = 1_796_220_000;
        let bytes = build_mock_pyth_bytes(
            PRICE_UPDATE_V2_DISCRIMINATOR,
            1,
            feed_id,
            7_525_000_000, // $75.25 at -8
            -8,
            now - 15,
        );
        let parsed =
            read_verified_pyth_price(&PYTH_RECEIVER_PROGRAM_ID, &bytes, &feed_id, now, 300)
                .expect("valid pyth payload should parse");
        assert_eq!(parsed.normalized_price, 7_525_000_000);
        assert_eq!(parsed.publish_time, now - 15);
    }

    #[test]
    fn rejects_spoofed_owner_and_stale_price_and_wrong_feed() {
        let feed_id = [7u8; 32];
        let now = 1_796_220_000;
        let bytes = build_mock_pyth_bytes(
            PRICE_UPDATE_V2_DISCRIMINATOR,
            1,
            feed_id,
            7_525_000_000,
            -8,
            now - 10,
        );

        // Wrong program owner
        let fake_owner = Pubkey::new_unique();
        assert!(read_verified_pyth_price(&fake_owner, &bytes, &feed_id, now, 300).is_err());

        // Wrong feed ID
        let other_feed = [9u8; 32];
        assert!(
            read_verified_pyth_price(&PYTH_RECEIVER_PROGRAM_ID, &bytes, &other_feed, now, 300)
                .is_err()
        );

        // Stale price (> 300s old)
        let stale = build_mock_pyth_bytes(
            PRICE_UPDATE_V2_DISCRIMINATOR,
            1,
            feed_id,
            7_525_000_000,
            -8,
            now - 500,
        );
        assert!(
            read_verified_pyth_price(&PYTH_RECEIVER_PROGRAM_ID, &stale, &feed_id, now, 300)
                .is_err()
        );

        // Partial verification (tag = 0) rejected
        let partial = build_mock_pyth_bytes(
            PRICE_UPDATE_V2_DISCRIMINATOR,
            0,
            feed_id,
            7_525_000_000,
            -8,
            now - 5,
        );
        assert!(
            read_verified_pyth_price(&PYTH_RECEIVER_PROGRAM_ID, &partial, &feed_id, now, 300)
                .is_err()
        );
    }

    #[test]
    fn normalizes_different_exponents_cleanly() {
        // $75.00 at exponent -6 -> 7_500_000_000 at -8
        assert_eq!(normalize_price_to_e8(75_000_000, -6).unwrap(), 7_500_000_000);
        // $75.00 at exponent -10 -> 7_500_000_000 at -8
        assert_eq!(
            normalize_price_to_e8(750_000_000_000, -10).unwrap(),
            7_500_000_000
        );
    }

    #[test]
    fn fee_split_and_winner_payout_never_overpay() {
        let total = 3_000_000_000_u64; // 3 SOL
        let (proto, creator, dist) = compute_fee_split(total, 150, 50).unwrap();
        assert_eq!(proto, 45_000_000); // 1.5% = 0.045 SOL
        assert_eq!(creator, 15_000_000); // 0.5% = 0.015 SOL
        assert_eq!(dist, 2_940_000_000); // 98% = 2.94 SOL

        // Three equal winners splitting 2.94 SOL (divisible by 3 -> 0.98 SOL each)
        let p1 = compute_winner_payout(1_000_000_000, dist, 3_000_000_000).unwrap();
        assert_eq!(p1, 980_000_000);

        // Odd split: 3 winners splitting 100 lamports -> floor(33) * 3 = 99 <= 100 (never insolvent)
        let odd = compute_winner_payout(1, 100, 3).unwrap();
        assert_eq!(odd * 3, 99);
        assert!(odd * 3 <= 100);
    }
}
