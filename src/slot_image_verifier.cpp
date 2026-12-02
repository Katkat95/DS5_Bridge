#include "slot_image_verifier.h"

#include <algorithm>
#include <cstring>

#include "wake_on_lan_crc32.h"

namespace ds5::slot_verify {
namespace {

constexpr uint32_t kChunkBytes = 256u;

constexpr std::array<uint32_t, 64> kSha256K = {
    0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u, 0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
    0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u, 0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
    0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu, 0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
    0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u, 0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
    0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u, 0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
    0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u, 0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
    0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u, 0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
    0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u, 0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u,
};

constexpr uint32_t rotr(uint32_t x, uint32_t n) {
    return (x >> n) | (x << (32u - n));
}

struct Sha256Ctx {
    std::array<uint32_t, 8> state = {
        0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u, 0xa54ff53au,
        0x510e527fu, 0x9b05688cu, 0x1f83d9abu, 0x5be0cd19u,
    };
    uint64_t bitlen = 0;
    std::array<uint8_t, 64> buf{};
    size_t buf_len = 0;

    void transform(const uint8_t block[64]) {
        std::array<uint32_t, 64> w{};
        for (size_t i = 0; i < 16; ++i) {
            w[i] = (static_cast<uint32_t>(block[i * 4u]) << 24) |
                   (static_cast<uint32_t>(block[i * 4u + 1u]) << 16) |
                   (static_cast<uint32_t>(block[i * 4u + 2u]) << 8) |
                   static_cast<uint32_t>(block[i * 4u + 3u]);
        }
        for (size_t i = 16; i < 64; ++i) {
            const uint32_t s0 = rotr(w[i - 15], 7u) ^ rotr(w[i - 15], 18u) ^ (w[i - 15] >> 3);
            const uint32_t s1 = rotr(w[i - 2], 17u) ^ rotr(w[i - 2], 19u) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;
        }

        uint32_t a = state[0], b = state[1], c = state[2], d = state[3];
        uint32_t e = state[4], f = state[5], g = state[6], h = state[7];
        for (size_t i = 0; i < 64; ++i) {
            const uint32_t s1 = rotr(e, 6u) ^ rotr(e, 11u) ^ rotr(e, 25u);
            const uint32_t ch = (e & f) ^ ((~e) & g);
            const uint32_t temp1 = h + s1 + ch + kSha256K[i] + w[i];
            const uint32_t s0 = rotr(a, 2u) ^ rotr(a, 13u) ^ rotr(a, 22u);
            const uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
            const uint32_t temp2 = s0 + maj;
            h = g; g = f; f = e; e = d + temp1;
            d = c; c = b; b = a; a = temp1 + temp2;
        }
        state[0] += a; state[1] += b; state[2] += c; state[3] += d;
        state[4] += e; state[5] += f; state[6] += g; state[7] += h;
    }

    void update(const uint8_t *data, size_t len) {
        for (size_t i = 0; i < len; ++i) {
            buf[buf_len++] = data[i];
            if (buf_len == 64u) {
                transform(buf.data());
                bitlen += 512u;
                buf_len = 0u;
            }
        }
    }

    void finish(std::array<uint8_t, 32> &out) {
        size_t i = buf_len;
        if (buf_len < 56u) {
            buf[i++] = 0x80u;
            while (i < 56u) {
                buf[i++] = 0x00u;
            }
        } else {
            buf[i++] = 0x80u;
            while (i < 64u) {
                buf[i++] = 0x00u;
            }
            transform(buf.data());
            buf.fill(0x00u);
        }
        bitlen += static_cast<uint64_t>(buf_len) * 8u;
        for (int shift = 56, idx = 56; shift >= 0; shift -= 8, ++idx) {
            buf[idx] = static_cast<uint8_t>((bitlen >> shift) & 0xffu);
        }
        transform(buf.data());
        for (size_t j = 0; j < 8; ++j) {
            out[j * 4u + 0u] = static_cast<uint8_t>((state[j] >> 24) & 0xffu);
            out[j * 4u + 1u] = static_cast<uint8_t>((state[j] >> 16) & 0xffu);
            out[j * 4u + 2u] = static_cast<uint8_t>((state[j] >> 8) & 0xffu);
            out[j * 4u + 3u] = static_cast<uint8_t>(state[j] & 0xffu);
        }
    }
};

bool ct_equal_32(const std::array<uint8_t, 32> &a, const std::array<uint8_t, 32> &b) {
    uint8_t diff = 0u;
    for (size_t i = 0; i < 32u; ++i) {
        diff |= static_cast<uint8_t>(a[i] ^ b[i]);
    }
    return diff == 0u;
}

} // namespace

void compute_sha256(const uint8_t *data, size_t len, std::array<uint8_t, 32> &out_digest) {
    Sha256Ctx ctx;
    if (data != nullptr && len > 0u) {
        ctx.update(data, len);
    }
    ctx.finish(out_digest);
}

SlotVerifyStatus validate_slot_image_size(const SlotImageExpectation &expectation) {
    if (expectation.slot_size_bytes < kMinSlotImageBytes ||
        expectation.image_size_bytes < kMinSlotImageBytes ||
        expectation.min_headroom_bytes >= expectation.slot_size_bytes) {
        return SlotVerifyStatus::SizeInvalid;
    }
    const uint32_t max_allowed = expectation.slot_size_bytes - expectation.min_headroom_bytes;
    if (expectation.image_size_bytes > max_allowed) {
        return SlotVerifyStatus::SizeInvalid;
    }
    return SlotVerifyStatus::Ok;
}

SlotVerifyStatus verify_slot_before_switch(
    const SlotImageExpectation &expectation,
    SlotReadFn read_fn,
    void *context
) {
    const SlotVerifyStatus size_status = validate_slot_image_size(expectation);
    if (size_status != SlotVerifyStatus::Ok) {
        return size_status;
    }
    if (!expectation.check_crc32 && !expectation.check_sha256) {
        return SlotVerifyStatus::NoDigestConfigured;
    }
    if (read_fn == nullptr) {
        return SlotVerifyStatus::ReadError;
    }

    Sha256Ctx sha_ctx;
    uint32_t crc = 0u;
    std::array<uint8_t, kChunkBytes> chunk{};
    uint32_t offset = 0u;

    while (offset < expectation.image_size_bytes) {
        const uint32_t todo = std::min(kChunkBytes, expectation.image_size_bytes - offset);
        if (!read_fn(offset, chunk.data(), todo, context)) {
            return SlotVerifyStatus::ReadError;
        }
        if (expectation.check_crc32) {
            crc = ds5::wake_on_lan::crc32_seeded(chunk.data(), todo, crc);
        }
        if (expectation.check_sha256) {
            sha_ctx.update(chunk.data(), todo);
        }
        offset += todo;
    }

    if (expectation.check_crc32 && crc != expectation.expected_crc32) {
        return SlotVerifyStatus::Crc32Mismatch;
    }
    if (expectation.check_sha256) {
        std::array<uint8_t, 32> actual_sha{};
        sha_ctx.finish(actual_sha);
        if (!ct_equal_32(actual_sha, expectation.expected_sha256)) {
            return SlotVerifyStatus::Sha256Mismatch;
        }
    }
    return SlotVerifyStatus::Ok;
}

} // namespace ds5::slot_verify
