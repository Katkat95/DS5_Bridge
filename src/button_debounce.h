#ifndef DS5_BRIDGE_BUTTON_DEBOUNCE_H
#define DS5_BRIDGE_BUTTON_DEBOUNCE_H

#include <algorithm>
#include <array>
#include <cstdint>

namespace ds5::button_debounce {

inline constexpr uint32_t kDefaultReleaseDebounceUs = 500u;
inline constexpr uint32_t kMaxReleaseDebounceUs = 2000u;
inline constexpr uint8_t kButtonCount = 24u;

// Asymmetric sub-millisecond digital button debouncer:
// - Press transitions (0 -> 1) take effect immediately (0 us latency).
// - Release transitions (1 -> 0) are held for release_debounce_us to reject
//   sub-millisecond contact bounce without delaying initial actuation.
class AsymmetricButtonDebouncer {
public:
    void reset() noexcept {
        debounced_mask_ = 0u;
        release_pending_mask_ = 0u;
        release_started_us_.fill(0u);
    }

    void set_release_debounce_us(uint32_t release_debounce_us) noexcept {
        release_debounce_us_ = std::min(release_debounce_us, kMaxReleaseDebounceUs);
    }

    [[nodiscard]] uint32_t release_debounce_us() const noexcept {
        return release_debounce_us_;
    }

    [[nodiscard]] uint32_t filter_mask(uint32_t raw_mask, uint32_t now_us) noexcept {
        if (release_debounce_us_ == 0u) {
            debounced_mask_ = raw_mask;
            release_pending_mask_ = 0u;
            return debounced_mask_;
        }

        for (uint8_t bit = 0; bit < kButtonCount; ++bit) {
            const uint32_t bit_mask = 1u << bit;
            const bool raw_pressed = (raw_mask & bit_mask) != 0u;
            if (raw_pressed) {
                // Immediate press edge; cancel any pending release bounce.
                debounced_mask_ |= bit_mask;
                release_pending_mask_ &= ~bit_mask;
                continue;
            }

            if ((debounced_mask_ & bit_mask) == 0u) {
                release_pending_mask_ &= ~bit_mask;
                continue;
            }

            if ((release_pending_mask_ & bit_mask) == 0u) {
                release_pending_mask_ |= bit_mask;
                release_started_us_[bit] = now_us;
            } else {
                const uint32_t elapsed_us = static_cast<uint32_t>(now_us - release_started_us_[bit]);
                if (elapsed_us >= release_debounce_us_) {
                    debounced_mask_ &= ~bit_mask;
                    release_pending_mask_ &= ~bit_mask;
                }
            }
        }

        return debounced_mask_;
    }

    // Filters digital buttons in a 63-byte DualSense USB input report layout
    // (bytes 7, 8, 9) while leaving analog sticks, triggers, and motion intact.
    void filter_dualsense_report(uint8_t *report, uint16_t len, uint32_t now_us) noexcept {
        if (report == nullptr || len < 10u) {
            return;
        }

        const uint8_t hat = report[7] & 0x0Fu;
        uint32_t dpad_bits = 0u;
        switch (hat) {
            case 0u: dpad_bits = 0x01u; break; // Up
            case 1u: dpad_bits = 0x03u; break; // Up + Right
            case 2u: dpad_bits = 0x02u; break; // Right
            case 3u: dpad_bits = 0x06u; break; // Down + Right
            case 4u: dpad_bits = 0x04u; break; // Down
            case 5u: dpad_bits = 0x0Cu; break; // Down + Left
            case 6u: dpad_bits = 0x08u; break; // Left
            case 7u: dpad_bits = 0x09u; break; // Up + Left
            default: dpad_bits = 0u; break;
        }

        const uint32_t face_bits = static_cast<uint32_t>(report[7] & 0xF0u);
        const uint32_t mid_bits = static_cast<uint32_t>(report[8]) << 8;
        const uint32_t sys_bits = static_cast<uint32_t>(report[9] & 0xF7u) << 16;
        const uint32_t raw_mask = dpad_bits | face_bits | mid_bits | sys_bits;

        const uint32_t filtered = filter_mask(raw_mask, now_us);

        uint8_t out_hat = 8u;
        const uint8_t out_dpad = static_cast<uint8_t>(filtered & 0x0Fu);
        if ((out_dpad & 0x01u) != 0u && (out_dpad & 0x02u) != 0u) {
            out_hat = 1u;
        } else if ((out_dpad & 0x02u) != 0u && (out_dpad & 0x04u) != 0u) {
            out_hat = 3u;
        } else if ((out_dpad & 0x04u) != 0u && (out_dpad & 0x08u) != 0u) {
            out_hat = 5u;
        } else if ((out_dpad & 0x08u) != 0u && (out_dpad & 0x01u) != 0u) {
            out_hat = 7u;
        } else if ((out_dpad & 0x01u) != 0u) {
            out_hat = 0u;
        } else if ((out_dpad & 0x02u) != 0u) {
            out_hat = 2u;
        } else if ((out_dpad & 0x04u) != 0u) {
            out_hat = 4u;
        } else if ((out_dpad & 0x08u) != 0u) {
            out_hat = 6u;
        }

        report[7] = static_cast<uint8_t>((filtered & 0xF0u) | out_hat);
        report[8] = static_cast<uint8_t>((filtered >> 8) & 0xFFu);
        report[9] = static_cast<uint8_t>((report[9] & 0x08u) | ((filtered >> 16) & 0xF7u));
    }

private:
    uint32_t release_debounce_us_ = kDefaultReleaseDebounceUs;
    uint32_t debounced_mask_ = 0u;
    uint32_t release_pending_mask_ = 0u;
    std::array<uint32_t, kButtonCount> release_started_us_{};
};

} // namespace ds5::button_debounce

#endif // DS5_BRIDGE_BUTTON_DEBOUNCE_H
