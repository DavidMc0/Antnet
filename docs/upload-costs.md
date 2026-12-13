# Antnet upload costs on Autonomi mainnet, 11–18 November 2026

All uploads were made with the `ant` CLI, version 0.3.13, using its default payment mode.

- **ANT and ETH amounts are exact, read from the chain.** Every payment from the CLI wallet between 11 and 19 November was found on Arbitrum One (31 transactions) and matched to an upload by its date and its ANT amount. Each matches the amount the CLI reported.
- **Sizes and record counts** come from the project notes (`PROGRESS.md` and `sites/addresses.json`). Sizes are exact in bytes unless marked "~". Records count chunks plus the DataMap, as the CLI reports them.
- **Gas price** was a flat 0.02 gwei in every transaction, so the gas cost depends only on how much work a transaction did.

## USD conversion (approximate)

- **ANT:** about **$0.030** throughout. ANT closed around $0.029 on 7 November and between $0.029 and $0.031 from 14 to 20 November. No figures were found for 11–13 November, so this rate is the main uncertainty.
- **ETH:** about $2,055 on 11 Nov, $2,019 on 12 Nov, $1,929 on 13 Nov, $1,830 on 17 Nov and $1,795 on 18 Nov.
- **ETH %** is the ETH share of the total USD cost.

## How the CLI pays

The CLI's default mode, `Auto`, chooses between two ways of paying, based on the number of chunks that **still need paying for**. Chunks already stored on the network are skipped. The two methods show up on-chain as two functions of the payment vault (`0x9a3ecac6…`): `payForQuotes` (selector `0xb6c2141b`) and `payForMerkleTree` (`0x5460f240`).

- **Under 64 chunks: wave payment.** The whole upload is paid in **one transaction** (`payForQuotes`), with one ANT transfer per chunk. Its gas grows with the chunk count: about **42,000 gas plus 39,000 per chunk**, fitted closely to the 1-, 4-, 7- and 34-chunk payments below. Each chunk is billed once.
- **64 chunks or more: merkle payment.** Each batch of up to 256 chunks is paid in **one transaction** (`payForMerkleTree`), with only `depth` ANT transfers (log₂ of the billed batch size) plus a block of pool data. Its gas is high but grows slowly: **620,000 gas at depth 6** (64 chunks, 8.6 KB of call data) and **about 820,000 at depth 8** (256 chunks, 17 KB). **However, the batch is billed as if its size were rounded up to the next power of two:** the vault charges `median quote × 2^depth`, so a batch of 65 chunks pays for 128.
- **Overrides:** `--merkle` forces merkle for any upload of 2 or more chunks, and `--no-merkle` forces wave payment.
- **Where they cross:** at 0.02 gwei, wave costs about $0.0015 of gas per chunk, so merkle's gas is cheaper above about 15 chunks. That doesn't count the rounding-up, which usually matters more (see below).

These details come from the source code of ant-core 0.15.0 and evmlib 0.10.0, and the chain data agrees with them.

## Website archives

Every site upload was 4 records (3 chunks and a DataMap), so each was paid by wave, in one transaction.

| Date | Upload | Size | ANT | Gas ETH | ANT USD | ETH USD | Total USD | ETH % | Payment |
|---|---|---|---|---|---|---|---|---|---|
| 11 Nov | Library v1 | not recorded | 0.3213 | 0.00000405 | $0.0096 | $0.0083 | $0.0180 | 46% | wave |
| 11 Nov | Start v1 | ~160 KB | 0.3738 | 0.00000404 | $0.0112 | $0.0083 | $0.0195 | 43% | wave |
| 12 Nov | Cinema v1 | ~6.1 MiB | 0.2411 | 0.00000389 | $0.0072 | $0.0079 | $0.0151 | 52% | wave |
| 12 Nov | Start v2 | ~160 KB | 0.2285 | 0.00000389 | $0.0069 | $0.0078 | $0.0147 | 53% | wave |
| 13 Nov | Library v2 | 1,095,168 B | 0.2849 | 0.00000430 | $0.0085 | $0.0083 | $0.0168 | 49% | wave |
| 13 Nov | Cinema v2 | ~6.1 MiB | 0.2306 | 0.00000437 | $0.0069 | $0.0084 | $0.0154 | 55% | wave |
| 13 Nov | Download Button | 6,293,504 B | 0.2665 | 0.00000440 | $0.0080 | $0.0085 | $0.0165 | 52% | wave |
| 13 Nov | Start v3 | ~160 KB | 0.4964 | 0.00000429 | $0.0149 | $0.0083 | $0.0232 | 36% | wave |
| 13 Nov | ColonySim | 92,672 B | 0.3040 | 0.00000403 | $0.0091 | $0.0078 | $0.0169 | 46% | wave |
| 13 Nov | Start v4 | ~160 KB | 0.2650 | 0.00000389 | $0.0080 | $0.0075 | $0.0155 | 49% | wave |
| 13 Nov | Cinema v3 | ~6.1 MiB | 0.3628 | 0.00000417 | $0.0109 | $0.0080 | $0.0189 | 42% | wave |
| 13 Nov | Start v5 | ~160 KB | 0.2598 | 0.00000404 | $0.0078 | $0.0078 | $0.0156 | 50% | wave |
| 13 Nov | Start v6 | 160,256 B | 0.2571 | 0.00000404 | $0.0077 | $0.0078 | $0.0155 | 50% | wave |
| 17 Nov | Cinema v4 | ~6.3 MB | 0.3188 | 0.00000404 | $0.0096 | $0.0074 | $0.0169 | 44% | wave |
| 18 Nov | Cinema v5 | 6,317,056 B | 0.2910 | 0.00000417 | $0.0087 | $0.0075 | $0.0162 | 46% | wave |
| | **Subtotal (15 uploads)** | | **4.5016** | **0.00006161** | **$0.135** | **$0.120** | **$0.255** | **47%** | |

Later uploads, as the CLI reported them (not yet checked on-chain; no USD rate looked up):

| Date | Upload | Size | Records | ANT | Gas ETH | Upload time | Payment |
|---|---|---|---|---|---|---|---|
| 8 Dec | Photonomi | 6,563,328 B | 4 | 0.3937 | ~0.000004 | 44.8 s | wave (by chunk count) |
| 8 Dec | Start v7, earlier build (`f2abe33b…`, not used) | 161,280 B | 4 | 0.3943 | ~0.000004 | 45.4 s | wave (by chunk count) |
| 8 Dec | Start v7 (`f41d384a…`) | 161,280 B | 4 | 0.3616 | ~0.000004 | 37.5 s | wave (by chunk count) |
| 9 Dec | Photonomi v2, demo album link (`22cb7de9…`) | 6,563,328 B | 4 | 0.3966 | ~0.000004 | 76.2 s | wave (by chunk count) |

- **Size didn't matter:** every site from 90 KB to 6.3 MB cost about 0.23–0.50 ANT (around 1 cent).
- **Gas was about half the cost:** 0.0000039–0.0000044 ETH (about $0.008) each, 36–55% of the total.

## Video files (Big Buck Bunny)

| Date | File | Bytes | Records | Chunks paid | ANT | Gas ETH | ANT USD | ETH USD | Total USD | ETH % | Payment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 12 Nov | 1080p H.264 | 251,070,017 | 64 | 64 | 3.4305 | 0.00001241 | $0.1029 | $0.0250 | $0.1280 | 20% | **merkle**, depth 6 |
| 17 Nov | 720p H.264 | 123,705,804 | 34 | 34 | 2.8853 | 0.00002758 | $0.0866 | $0.0505 | $0.1370 | 37% | wave |
| 17 Nov | 4K 30 fps (Blender original) | 633,016,449 | 156 | 256 billed | 21.6676 | 0.00001650 | $0.6500 | $0.0302 | $0.6802 | 4% | **merkle**, depth 8 |
| 17 Nov | 4K 60 fps (Blender original) | 673,223,862 | 165 | **7** | 0.5789 | 0.00000648 | $0.0174 | $0.0119 | $0.0292 | 41% | **wave** |
| 17 Nov | 4K 30 fps (re-muxed copy) | 607,951,519 | 150 | 256 billed | 27.2053 | 0.00001639 | $0.8162 | $0.0300 | $0.8462 | 4% | **merkle**, depth 8 |
| | **Subtotal** | | | | **55.7676** | **0.00007936** | **$1.673** | **$0.148** | **$1.820** | **8%** | |

"Chunks paid" is the number of ANT transfers for a wave payment, and 2^depth for a merkle one.

**Two corrections to the earlier version of this note:**

- **The 1080p file was paid by merkle, not wave.** Its 64 records reached the 64-chunk threshold. That's exactly 2^6, so nothing was padded.
- **The 4K 60 fps file was paid by wave, for only 7 chunks.** That confirms why it was almost free: 158 of its 165 records were already on the network and were skipped. Autonomi's encryption is convergent, so identical files produce identical chunks, and this Blender file is a common test upload. With only 7 chunks to pay for, `Auto` chose wave.

The two 4K 30 fps payments are confirmed as merkle at depth 8, so each was billed for 256 chunks.

## Other payments from the same wallet

These weren't in the notes with a cost. Matching them is by date and amount, so it's likely but not certain.

| Date | What (probably) | Transactions | ANT | Gas ETH | Total USD |
|---|---|---|---|---|---|
| 13 Nov | The four EPUB books (4 records each), uploaded just before Library v2 | 4 | 1.3076 | 0.00001691 | $0.072 |
| 11 and 13 Nov | One-record payments of 0.05–0.08 ANT: the Start pointer (1 create and its updates) and two on 11 Nov, perhaps pointer tests | 7 | 0.4794 | 0.00001143 | $0.037 |

`spa-v1.tar`, `spa-v2.tar` and `not-a-site.txt` on 11 November were uploaded through ant-gui with a different wallet. Its history records 0.247–0.357 ANT and 0.000023–0.000025 ETH for each.

## Total (31 transactions, 11–18 November)

- **ANT:** 62.0562 ANT, about **$1.86**.
- **ETH gas:** 0.00016930 ETH, about **$0.32**.
- **All together:** about **$2.18**.

The two 4K 30 fps uploads make up 48.87 ANT of the total, about 79%.

## Was merkle the right choice?

Merkle saves gas whenever more than about 15 chunks are paid for. The cost is the rounding-up: on 17 November each padded chunk cost about 0.085 ANT ($0.0025), against about $0.0015 of gas per chunk for wave. So **merkle pays off only when the chunk count is at or just under a power of two.**

Estimates for the other method use the gas fit above, at 0.02 gwei, and assume the same quote per chunk.

| Upload | Actual | The other way | Gas saved by merkle | ANT added by padding | Verdict |
|---|---|---|---|---|---|
| Sites (4 chunks) | wave, ~200,000 gas | merkle | probably none: wave's 200,000 gas is well under the 620,000 of the smallest merkle payment seen (depth 6; depth 2 wasn't measured) | 0 | wave was right |
| 1080p (64) | merkle, $0.025 gas | wave: ~2.54M gas, ~$0.103 | **~$0.08** | 0 (64 = 2^6) | **merkle was right** |
| 720p (34) | wave, $0.050 gas | merkle at depth 6: ~$0.023 | ~$0.028 | 30 chunks, ~2.55 ANT, ~$0.076 | wave was right, by ~$0.05 |
| 4K 30 fps original (155) | merkle, $0.030 gas | wave in 3 transactions: ~6.17M gas, ~$0.226 | ~$0.196 | 101 chunks, ~8.55 ANT, ~$0.256 | wave would have saved ~$0.06 |
| 4K 30 fps re-muxed (149) | merkle, $0.030 gas | wave in 3 transactions: ~5.94M gas, ~$0.217 | ~$0.187 | 107 chunks, ~11.37 ANT, ~$0.341 | wave would have saved ~$0.15 |
| 4K 60 fps (7 paid) | wave, $0.012 gas | — | — | — | wave was right |

The billing per chunk confirms the padding:

| Upload | Chunks billed | ANT per billed chunk |
|---|---|---|
| 1080p on 12 Nov, merkle | 64 | 0.054 |
| 720p on 17 Nov, wave | 34 | 0.085 |
| 4K 60 fps on 17 Nov, wave | 7 | 0.083 |
| 4K 30 fps original on 17 Nov, merkle | 256 | **0.085** |
| 4K 30 fps re-muxed on 17 Nov, merkle | 256 | 0.106 |

The original 4K 30 fps file costs the same per chunk as the two wave uploads on the same day, once divided by 256 rather than the 155 chunks it stored.

This also explains the 4K files' higher price per MB (0.034–0.045 ANT/MB, against 0.0137 for the 1080p file): the file is about 2.5 times as expensive per MB, and two causes of about the same size multiply to explain it. Rounding up to 256 chunks makes it about 1.6 times as expensive, and the quoted price per chunk rose by a similar 1.6 times between 12 and 17 November (from 0.054 to 0.085 ANT).

### In short

- **Wave's gas grows with the chunk count**, about $0.0015 per chunk at these prices. That made it 37% of the 720p file's cost.
- **Merkle's gas is nearly flat**, $0.025–0.030 per batch, but the padding to a power of two can cost more ANT than the gas it saves.
- **For a file just over a power of two, pass `--no-merkle`.** For one at or just under it (like the 1080p file at exactly 64), merkle is cheaper.
- **Gas is about half the cost of a small upload** (under 1 cent), and **4–8% of a large one**, where ANT dominates.
