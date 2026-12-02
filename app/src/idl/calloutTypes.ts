/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/callout.json`.
 */
export type Callout = {
  "address": "64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE",
  "metadata": {
    "name": "callout",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "CALLOUT — Permissionless PvP Prediction & Conviction Duels on Solana"
  },
  "instructions": [
    {
      "name": "cancelExpiredArena",
      "docs": [
        "Emergency anti-stuck-funds escape hatch for any Callout left unresolved past its grace window.",
        "",
        "Plain-English summary:",
        "If an oracle feed ever goes offline and a match still hasn't settled 24 hours after its",
        "deadline, ANY player can call this to mark the match Refundable so everyone can take",
        "100% of their SOL back with zero fees. User money can never get trapped."
      ],
      "discriminator": [
        108,
        63,
        179,
        213,
        68,
        138,
        145,
        46
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "arena",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "arena.arenaId",
                "account": "arena"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "claimCreatorFee",
      "docs": [
        "Lets an arena creator sweep any deferred host fee that couldn't be auto-sent at settlement.",
        "",
        "Plain-English summary:",
        "Normally a match creator's 0.5% cut is paid automatically the instant a match settles.",
        "If their wallet happened to be completely empty at settlement, their fee is held safely",
        "here until they click Claim."
      ],
      "discriminator": [
        26,
        97,
        138,
        203,
        132,
        171,
        141,
        252
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true,
          "relations": [
            "arena"
          ]
        },
        {
          "name": "arena",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "arena.arenaId",
                "account": "arena"
              }
            ]
          }
        },
        {
          "name": "arenaVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97,
                  95,
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "claimPayout",
      "docs": [
        "Lets a winning player claim their share of the pot (or any player claim a 100% refund).",
        "",
        "Plain-English summary:",
        "After a match settles, winners click \"Claim\" to call this function. It checks that",
        "they backed the winning side and haven't claimed yet, calculates their exact proportional",
        "share of the 98% payout pool, and sends SOL straight to their wallet. If the match was",
        "marked Refundable, every participant gets 100% of their original stake back."
      ],
      "discriminator": [
        127,
        240,
        132,
        62,
        227,
        198,
        146,
        133
      ],
      "accounts": [
        {
          "name": "player",
          "writable": true,
          "signer": true
        },
        {
          "name": "arena",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "arena.arenaId",
                "account": "arena"
              }
            ]
          }
        },
        {
          "name": "arenaVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97,
                  95,
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              }
            ]
          }
        },
        {
          "name": "position",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  115,
                  105,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              },
              {
                "kind": "account",
                "path": "player"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "createArena",
      "docs": [
        "Creates a brand-new Callout duel (a timed YES vs. NO price prediction pot).",
        "",
        "Plain-English summary:",
        "Anyone can call this to start a match (for example: \"SOL closes above $75 in 15 mins\").",
        "It locks in the target price, betting cutoff time, settlement time, and creates a",
        "dedicated escrow vault that only this smart contract controls. Whoever creates the",
        "match automatically earns 0.5% of the pot if both sides get bets."
      ],
      "discriminator": [
        174,
        236,
        45,
        61,
        197,
        215,
        149,
        169
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "arena",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "config.arenaCount",
                "account": "protocolConfig"
              }
            ]
          }
        },
        {
          "name": "arenaVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97,
                  95,
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "question",
          "type": "string"
        },
        {
          "name": "assetSymbol",
          "type": "string"
        },
        {
          "name": "feedId",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "targetPrice",
          "type": "i64"
        },
        {
          "name": "lockTs",
          "type": "i64"
        },
        {
          "name": "resolveTs",
          "type": "i64"
        }
      ]
    },
    {
      "name": "initializeConfig",
      "docs": [
        "Sets up the CALLOUT protocol for the very first time.",
        "",
        "Plain-English summary:",
        "Runs once right after deployment. It records your wallet as the protocol admin,",
        "sets the fee split (default: 1.5% to your treasury, 0.5% to whoever hosts a Callout),",
        "and creates the empty Treasury Vault where your revenue will automatically collect.",
        "",
        "ONLY CALL THIS FROM YOUR OWN WALLET."
      ],
      "discriminator": [
        208,
        127,
        21,
        1,
        194,
        190,
        196,
        70
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "treasuryVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "protocolFeeBps",
          "type": "u16"
        },
        {
          "name": "creatorFeeBps",
          "type": "u16"
        },
        {
          "name": "maxOracleAgeSecs",
          "type": "u64"
        },
        {
          "name": "minDurationSecs",
          "type": "i64"
        },
        {
          "name": "expireGraceSecs",
          "type": "i64"
        }
      ]
    },
    {
      "name": "placeStake",
      "docs": [
        "Stakes SOL on either the YES side or the NO side of an open Callout.",
        "",
        "Plain-English summary:",
        "Transfers SOL from the player's wallet straight into this match's locked escrow vault",
        "and records their ticket on-chain. Players must stake at least 0.01 SOL, can add more",
        "to their chosen side before betting locks, and cannot hedge both sides from the same wallet."
      ],
      "discriminator": [
        22,
        66,
        171,
        110,
        117,
        28,
        158,
        57
      ],
      "accounts": [
        {
          "name": "player",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "arena",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "arena.arenaId",
                "account": "arena"
              }
            ]
          }
        },
        {
          "name": "arenaVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97,
                  95,
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              }
            ]
          }
        },
        {
          "name": "position",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  115,
                  105,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              },
              {
                "kind": "account",
                "path": "player"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "side",
          "type": {
            "defined": {
              "name": "side"
            }
          }
        },
        {
          "name": "amountLamports",
          "type": "u64"
        }
      ]
    },
    {
      "name": "resolveArena",
      "docs": [
        "Settles a Callout once its timer ends by reading the official live Pyth price.",
        "",
        "Plain-English summary:",
        "Anyone can press \"Settle\" after the settlement time. If nobody took the other side",
        "(one-sided or empty pot), the match switches to Refundable with 0% fees so everyone",
        "gets 100% of their money back. If both sides have bets, the contract reads the live",
        "Pyth price feed, picks the winner, automatically sends 1.5% to your Treasury Vault",
        "and 0.5% to the match creator, and unlocks the remaining 98% for winners to claim."
      ],
      "discriminator": [
        213,
        151,
        76,
        78,
        209,
        87,
        214,
        114
      ],
      "accounts": [
        {
          "name": "resolver",
          "docs": [
            "Anyone can trigger settlement once `resolve_ts` passes (permissionless)."
          ],
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "arena",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "arena.arenaId",
                "account": "arena"
              }
            ]
          }
        },
        {
          "name": "arenaVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97,
                  95,
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              }
            ]
          }
        },
        {
          "name": "treasuryVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "creator",
          "writable": true,
          "relations": [
            "arena"
          ]
        },
        {
          "name": "pythPriceUpdate",
          "docs": [
            "PriceUpdateV2 discriminator, Full verification level, expected feed_id, and freshness."
          ]
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "updateConfig",
      "docs": [
        "Updates protocol fee settings, oracle freshness threshold, or emergency pause switch.",
        "",
        "Plain-English summary:",
        "Lets you tweak future fee splits (still hard-capped at 5% max so users know you can't",
        "rug them), adjust how fresh Pyth prices must be, or pause new matches during maintenance.",
        "Pausing NEVER blocks users from settling or claiming existing pots.",
        "",
        "ONLY CALL THIS FROM YOUR OWN WALLET."
      ],
      "discriminator": [
        29,
        158,
        252,
        191,
        10,
        83,
        219,
        99
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "protocolFeeBps",
          "type": "u16"
        },
        {
          "name": "creatorFeeBps",
          "type": "u16"
        },
        {
          "name": "maxOracleAgeSecs",
          "type": "u64"
        },
        {
          "name": "paused",
          "type": "bool"
        }
      ]
    },
    {
      "name": "withdrawTreasury",
      "docs": [
        "Withdraws accumulated protocol revenue from the Treasury Vault to your admin wallet.",
        "",
        "Plain-English summary:",
        "This is how you get paid. It sends the SOL revenue collected from 1.5% match fees out of",
        "the Treasury Vault and directly into your wallet. It can NEVER touch user stakes inside",
        "active Callout vaults, and leaves the tiny 0.00089 SOL rent reserve in the vault.",
        "",
        "ONLY CALL THIS FROM YOUR OWN WALLET."
      ],
      "discriminator": [
        40,
        63,
        122,
        158,
        144,
        216,
        83,
        96
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "treasuryVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amountLamports",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "arena",
      "discriminator": [
        243,
        215,
        44,
        44,
        231,
        211,
        232,
        168
      ]
    },
    {
      "name": "position",
      "discriminator": [
        170,
        188,
        143,
        228,
        122,
        64,
        247,
        208
      ]
    },
    {
      "name": "protocolConfig",
      "discriminator": [
        207,
        91,
        250,
        28,
        152,
        179,
        215,
        209
      ]
    }
  ],
  "events": [
    {
      "name": "arenaCreated",
      "discriminator": [
        93,
        57,
        84,
        96,
        112,
        3,
        148,
        17
      ]
    },
    {
      "name": "arenaRefundable",
      "discriminator": [
        147,
        107,
        24,
        101,
        244,
        114,
        49,
        47
      ]
    },
    {
      "name": "arenaResolved",
      "discriminator": [
        215,
        134,
        169,
        36,
        117,
        11,
        42,
        218
      ]
    },
    {
      "name": "configInitialized",
      "discriminator": [
        181,
        49,
        200,
        156,
        19,
        167,
        178,
        91
      ]
    },
    {
      "name": "configUpdated",
      "discriminator": [
        40,
        241,
        230,
        122,
        11,
        19,
        198,
        194
      ]
    },
    {
      "name": "payoutClaimed",
      "discriminator": [
        200,
        39,
        105,
        112,
        116,
        63,
        58,
        149
      ]
    },
    {
      "name": "stakePlaced",
      "discriminator": [
        206,
        142,
        193,
        202,
        193,
        255,
        151,
        155
      ]
    },
    {
      "name": "treasuryWithdrawn",
      "discriminator": [
        143,
        181,
        157,
        169,
        87,
        155,
        170,
        46
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "feeTooHigh",
      "msg": "Combined protocol and creator fee cannot exceed 5.00% (500 bps)."
    },
    {
      "code": 6001,
      "name": "invalidOracleMaxAge",
      "msg": "Oracle maximum age must be between 10 seconds and 3600 seconds."
    },
    {
      "code": 6002,
      "name": "invalidDurationConfig",
      "msg": "Minimum duration and grace window must be at least 1 second."
    },
    {
      "code": 6003,
      "name": "protocolPaused",
      "msg": "Protocol is temporarily paused by the admin. Existing pots can still settle and pay out."
    },
    {
      "code": 6004,
      "name": "invalidQuestion",
      "msg": "Question cannot be empty and must be 120 characters or fewer."
    },
    {
      "code": 6005,
      "name": "invalidAssetSymbol",
      "msg": "Asset symbol cannot be empty and must be 8 characters or fewer."
    },
    {
      "code": 6006,
      "name": "invalidTargetPrice",
      "msg": "Target price must be greater than zero."
    },
    {
      "code": 6007,
      "name": "invalidLockTime",
      "msg": "Betting lock time must be in the future (respecting minimum duration)."
    },
    {
      "code": 6008,
      "name": "invalidResolveTime",
      "msg": "Settlement time must be after betting lock time and within 7 days."
    },
    {
      "code": 6009,
      "name": "stakeTooSmall",
      "msg": "Minimum stake is 0.01 SOL (10,000,000 lamports)."
    },
    {
      "code": 6010,
      "name": "arenaLocked",
      "msg": "Betting is closed for this Callout because the lock timer has passed."
    },
    {
      "code": 6011,
      "name": "arenaNotOpen",
      "msg": "This Callout is no longer open for new stakes."
    },
    {
      "code": 6012,
      "name": "sideMismatch",
      "msg": "You already staked on the opposite side of this Callout. One side per wallet per match."
    },
    {
      "code": 6013,
      "name": "invalidSide",
      "msg": "Invalid side selected. Choose YES (1) or NO (2)."
    },
    {
      "code": 6014,
      "name": "tooEarlyToResolve",
      "msg": "Cannot settle yet — wait until the settlement timer finishes."
    },
    {
      "code": 6015,
      "name": "arenaAlreadyFinalized",
      "msg": "This Callout has already been settled or marked refundable."
    },
    {
      "code": 6016,
      "name": "invalidOracleOwner",
      "msg": "Provided price account is not owned by the official Pyth Receiver program."
    },
    {
      "code": 6017,
      "name": "invalidOracleAccount",
      "msg": "Provided price account is not a valid Pyth PriceUpdateV2 account."
    },
    {
      "code": 6018,
      "name": "oracleNotFullyVerified",
      "msg": "Pyth price update is not fully verified."
    },
    {
      "code": 6019,
      "name": "oracleFeedMismatch",
      "msg": "Provided Pyth feed ID does not match this Callout's asset."
    },
    {
      "code": 6020,
      "name": "staleOraclePrice",
      "msg": "Pyth oracle price is stale or out of acceptable clock drift range."
    },
    {
      "code": 6021,
      "name": "invalidOraclePrice",
      "msg": "Pyth oracle returned a non-positive or unnormalizable price."
    },
    {
      "code": 6022,
      "name": "graceWindowNotElapsed",
      "msg": "Cannot cancel yet — the 24-hour grace window after settlement has not elapsed."
    },
    {
      "code": 6023,
      "name": "arenaNotFinalized",
      "msg": "This Callout has not settled yet, so payouts are not available."
    },
    {
      "code": 6024,
      "name": "alreadyClaimed",
      "msg": "You have already claimed your payout or refund for this Callout."
    },
    {
      "code": 6025,
      "name": "notAWinner",
      "msg": "Your side did not win this Callout."
    },
    {
      "code": 6026,
      "name": "noCreatorFeePending",
      "msg": "No unclaimed creator fee is available for this Callout."
    },
    {
      "code": 6027,
      "name": "unauthorizedAdmin",
      "msg": "Only the protocol admin wallet is allowed to call this function."
    },
    {
      "code": 6028,
      "name": "zeroWithdrawal",
      "msg": "Withdrawal amount must be greater than zero."
    },
    {
      "code": 6029,
      "name": "insufficientTreasuryBalance",
      "msg": "Requested withdrawal exceeds available treasury balance (excluding rent reserve)."
    },
    {
      "code": 6030,
      "name": "mathOverflow",
      "msg": "Arithmetic overflow occurred during calculation."
    }
  ],
  "types": [
    {
      "name": "arena",
      "docs": [
        "State for a single PvP prediction duel (\"Callout\").",
        "PDA seeds: [\"arena\", arena_id.to_le_bytes()]"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "arenaId",
            "docs": [
              "Sequential unique ID of this arena."
            ],
            "type": "u64"
          },
          {
            "name": "creator",
            "docs": [
              "Wallet that created this Callout (earns creator_fee_bps when two-sided match settles)."
            ],
            "type": "pubkey"
          },
          {
            "name": "assetSymbol",
            "docs": [
              "Short ticker label, e.g. \"SOL/USD\"."
            ],
            "type": "string"
          },
          {
            "name": "feedId",
            "docs": [
              "32-byte Pyth Network price feed ID (e.g. SOL/USD feed)."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "question",
            "docs": [
              "Plain-English Callout headline, e.g. \"SOL closes above $75 by midnight\"."
            ],
            "type": "string"
          },
          {
            "name": "targetPrice",
            "docs": [
              "Target price scaled to 10^-8 (e.g. $75.00 = 7_500_000_000)."
            ],
            "type": "i64"
          },
          {
            "name": "lockTs",
            "docs": [
              "Unix timestamp (seconds) when betting stops."
            ],
            "type": "i64"
          },
          {
            "name": "resolveTs",
            "docs": [
              "Unix timestamp (seconds) when anyone can trigger settlement via Pyth."
            ],
            "type": "i64"
          },
          {
            "name": "yesPool",
            "docs": [
              "Total lamports staked on YES."
            ],
            "type": "u64"
          },
          {
            "name": "noPool",
            "docs": [
              "Total lamports staked on NO."
            ],
            "type": "u64"
          },
          {
            "name": "distributablePool",
            "docs": [
              "Net lamports reserved for winning claims (total_pool - protocol_fee - creator_fee)."
            ],
            "type": "u64"
          },
          {
            "name": "resolvedPrice",
            "docs": [
              "Final verified Pyth price (scaled to 10^-8) recorded at resolution."
            ],
            "type": "i64"
          },
          {
            "name": "status",
            "docs": [
              "Current lifecycle status."
            ],
            "type": {
              "defined": {
                "name": "arenaStatus"
              }
            }
          },
          {
            "name": "winningSide",
            "docs": [
              "Winning side (Side::None until Resolved)."
            ],
            "type": {
              "defined": {
                "name": "side"
              }
            }
          },
          {
            "name": "creatorFeePending",
            "docs": [
              "Deferred creator fee lamports (used only if direct payout to creator failed rent check)."
            ],
            "type": "u64"
          },
          {
            "name": "protocolFeeBps",
            "docs": [
              "Snapshot of protocol_fee_bps at creation time so admin cannot retroactively change fees."
            ],
            "type": "u16"
          },
          {
            "name": "creatorFeeBps",
            "docs": [
              "Snapshot of creator_fee_bps at creation time so host cut is guaranteed immutable."
            ],
            "type": "u16"
          },
          {
            "name": "bump",
            "docs": [
              "PDA bump for Arena."
            ],
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "docs": [
              "PDA bump for this Arena's isolated ArenaVault."
            ],
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "arenaCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "arenaId",
            "type": "u64"
          },
          {
            "name": "arena",
            "type": "pubkey"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "targetPrice",
            "type": "i64"
          },
          {
            "name": "lockTs",
            "type": "i64"
          },
          {
            "name": "resolveTs",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "arenaRefundable",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "arenaId",
            "type": "u64"
          },
          {
            "name": "reason",
            "type": "string"
          }
        ]
      }
    },
    {
      "name": "arenaResolved",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "arenaId",
            "type": "u64"
          },
          {
            "name": "resolvedPrice",
            "type": "i64"
          },
          {
            "name": "winningSide",
            "type": {
              "defined": {
                "name": "side"
              }
            }
          },
          {
            "name": "totalPool",
            "type": "u64"
          },
          {
            "name": "protocolFee",
            "type": "u64"
          },
          {
            "name": "creatorFee",
            "type": "u64"
          },
          {
            "name": "distributablePool",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "arenaStatus",
      "docs": [
        "Lifecycle state of a single Callout arena."
      ],
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "resolved"
          },
          {
            "name": "refundable"
          }
        ]
      }
    },
    {
      "name": "configInitialized",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "protocolFeeBps",
            "type": "u16"
          },
          {
            "name": "creatorFeeBps",
            "type": "u16"
          },
          {
            "name": "maxOracleAgeSecs",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "configUpdated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "protocolFeeBps",
            "type": "u16"
          },
          {
            "name": "creatorFeeBps",
            "type": "u16"
          },
          {
            "name": "maxOracleAgeSecs",
            "type": "u64"
          },
          {
            "name": "paused",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "payoutClaimed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "arenaId",
            "type": "u64"
          },
          {
            "name": "player",
            "type": "pubkey"
          },
          {
            "name": "payoutLamports",
            "type": "u64"
          },
          {
            "name": "wasRefund",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "position",
      "docs": [
        "One user's committed stake in one specific Arena.",
        "PDA seeds: [\"position\", arena.key(), owner.key()]"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "arena",
            "docs": [
              "The Arena this position belongs to."
            ],
            "type": "pubkey"
          },
          {
            "name": "owner",
            "docs": [
              "The player's wallet address."
            ],
            "type": "pubkey"
          },
          {
            "name": "side",
            "docs": [
              "Which side the player chose (Yes or No)."
            ],
            "type": {
              "defined": {
                "name": "side"
              }
            }
          },
          {
            "name": "amount",
            "docs": [
              "Total lamports staked by this player in this Arena."
            ],
            "type": "u64"
          },
          {
            "name": "claimed",
            "docs": [
              "Whether the player has already claimed their winnings or refund."
            ],
            "type": "bool"
          },
          {
            "name": "bump",
            "docs": [
              "PDA bump for Position."
            ],
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "protocolConfig",
      "docs": [
        "Global singleton settings for the CALLOUT protocol.",
        "PDA seeds: [\"config\"]"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "docs": [
              "The founder/admin wallet allowed to withdraw treasury fees and update config."
            ],
            "type": "pubkey"
          },
          {
            "name": "protocolFeeBps",
            "docs": [
              "Protocol treasury cut in basis points (default 150 = 1.50%)."
            ],
            "type": "u16"
          },
          {
            "name": "creatorFeeBps",
            "docs": [
              "Match host/creator cut in basis points (default 50 = 0.50%)."
            ],
            "type": "u16"
          },
          {
            "name": "maxOracleAgeSecs",
            "docs": [
              "Maximum acceptable age (in seconds) of a Pyth price update during settlement."
            ],
            "type": "u64"
          },
          {
            "name": "minDurationSecs",
            "docs": [
              "Minimum time (in seconds) before lock_ts and between lock_ts & resolve_ts."
            ],
            "type": "i64"
          },
          {
            "name": "expireGraceSecs",
            "docs": [
              "Grace window (in seconds) after resolve_ts before anyone can cancel an unsettled pot."
            ],
            "type": "i64"
          },
          {
            "name": "arenaCount",
            "docs": [
              "Total number of arenas ever created (also used as next arena_id)."
            ],
            "type": "u64"
          },
          {
            "name": "totalVolumeLamports",
            "docs": [
              "Lifetime SOL volume (in lamports) across all resolved two-sided arenas."
            ],
            "type": "u64"
          },
          {
            "name": "totalProtocolFees",
            "docs": [
              "Lifetime protocol fees (in lamports) collected into TreasuryVault."
            ],
            "type": "u64"
          },
          {
            "name": "totalCreatorFees",
            "docs": [
              "Lifetime creator fees (in lamports) earned by match hosts."
            ],
            "type": "u64"
          },
          {
            "name": "paused",
            "docs": [
              "Emergency pause switch: stops new arenas & stakes while keeping settle/claim open."
            ],
            "type": "bool"
          },
          {
            "name": "bump",
            "docs": [
              "PDA bump for ProtocolConfig."
            ],
            "type": "u8"
          },
          {
            "name": "treasuryBump",
            "docs": [
              "PDA bump for TreasuryVault."
            ],
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "side",
      "docs": [
        "Which side a player is backing in a Callout duel."
      ],
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "none"
          },
          {
            "name": "yes"
          },
          {
            "name": "no"
          }
        ]
      }
    },
    {
      "name": "stakePlaced",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "arenaId",
            "type": "u64"
          },
          {
            "name": "player",
            "type": "pubkey"
          },
          {
            "name": "side",
            "type": {
              "defined": {
                "name": "side"
              }
            }
          },
          {
            "name": "amountLamports",
            "type": "u64"
          },
          {
            "name": "yesPool",
            "type": "u64"
          },
          {
            "name": "noPool",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "treasuryWithdrawn",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "amountLamports",
            "type": "u64"
          }
        ]
      }
    }
  ]
};
