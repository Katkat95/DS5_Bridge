#include <array>
#include <cassert>
#include <cstdint>
#include <cstring>

#include "slot_image_verifier.h"
#include "wake_on_lan_crc32.h"

using ds5::slot_verify::SlotImageExpectation;
using ds5::slot_verify::SlotVerifyStatus;
using ds5::slot_verify::compute_sha256;
using ds5::slot_verify::validate_slot_image_size;
using ds5::slot_verify::verify_slot_before_switch;

namespace {

bool read_from_vec(uint32_t offset, uint8_t *out, size_t len, void *ctx) {
    const auto &buf = *static_cast<const std::array<uint8_t, 1024> *>(ctx);
    if (offset > buf.size() || len > buf.size() - offset) {
        return false;
    }
    std::memcpy(out, buf.data() + offset, len);
    return true;
}

void test_sha256_known_vector() {
    // SHA-256("abc") = ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
    const uint8_t msg[3] = {'a', 'b', 'c'};
    std::array<uint8_t, 32> digest{};
    compute_sha256(msg, sizeof(msg), digest);
    const std::array<uint8_t, 32> expected = {
        0xba, 0x78, 0x16, 0xbf, 0x8f, 0x01, 0xcf, 0xea,
        0x41, 0x41, 0x40, 0xde, 0x5d, 0xae, 0x22, 0x23,
        0xb0, 0x03, 0x61, 0xa3, 0x96, 0x17, 0x7a, 0x9c,
        0xb4, 0x10, 0xff, 0x61, 0xf2, 0x00, 0x15, 0xad,
    };
    assert(digest == expected);
}

void test_size_and_digest_verification() {
    std::array<uint8_t, 1024> slot_buf{};
    for (size_t i = 0; i < slot_buf.size(); ++i) {
        slot_buf[i] = static_cast<uint8_t>((i * 37u) ^ 0x5au);
    }

    SlotImageExpectation exp{};
    exp.image_size_bytes = 700u; // non-multiple of 256 to test tail chunking
    exp.slot_size_bytes = 2031616u;
    exp.min_headroom_bytes = 262144u;
    exp.check_crc32 = true;
    exp.expected_crc32 = ds5::wake_on_lan::crc32_seeded(slot_buf.data(), exp.image_size_bytes, 0u);
    exp.check_sha256 = true;
    compute_sha256(slot_buf.data(), exp.image_size_bytes, exp.expected_sha256);

    assert(validate_slot_image_size(exp) == SlotVerifyStatus::Ok);
    assert(verify_slot_before_switch(exp, read_from_vec, &slot_buf) == SlotVerifyStatus::Ok);

    // Oversized image violates headroom/slot budget.
    SlotImageExpectation too_big = exp;
    too_big.image_size_bytes = exp.slot_size_bytes - exp.min_headroom_bytes + 1u;
    assert(validate_slot_image_size(too_big) == SlotVerifyStatus::SizeInvalid);
    assert(verify_slot_before_switch(too_big, read_from_vec, &slot_buf) == SlotVerifyStatus::SizeInvalid);

    // Corrupt a byte -> CRC-32 mismatch.
    slot_buf[513] ^= 0x01u;
    assert(verify_slot_before_switch(exp, read_from_vec, &slot_buf) == SlotVerifyStatus::Crc32Mismatch);

    // Fix CRC expectation -> SHA-256 mismatch still catches it.
    exp.expected_crc32 = ds5::wake_on_lan::crc32_seeded(slot_buf.data(), exp.image_size_bytes, 0u);
    assert(verify_slot_before_switch(exp, read_from_vec, &slot_buf) == SlotVerifyStatus::Sha256Mismatch);
}

} // namespace

int main() {
    test_sha256_known_vector();
    test_size_and_digest_verification();
    return 0;
}
