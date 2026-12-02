#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace ds5::slot_verify {

constexpr uint32_t kMinSlotImageBytes = 256u;

enum class SlotVerifyStatus : uint8_t {
    Ok = 0,
    SizeInvalid = 1,
    NoDigestConfigured = 2,
    ReadError = 3,
    Crc32Mismatch = 4,
    Sha256Mismatch = 5,
};

struct SlotImageExpectation {
    uint32_t image_size_bytes = 0;
    uint32_t slot_size_bytes = 0;
    uint32_t min_headroom_bytes = 0;
    bool check_crc32 = false;
    uint32_t expected_crc32 = 0;
    bool check_sha256 = false;
    std::array<uint8_t, 32> expected_sha256{};
};

using SlotReadFn = bool (*)(uint32_t offset_in_slot, uint8_t *out, size_t len, void *context);

SlotVerifyStatus validate_slot_image_size(const SlotImageExpectation &expectation);

SlotVerifyStatus verify_slot_before_switch(
    const SlotImageExpectation &expectation,
    SlotReadFn read_fn,
    void *context
);

void compute_sha256(const uint8_t *data, size_t len, std::array<uint8_t, 32> &out_digest);

} // namespace ds5::slot_verify
