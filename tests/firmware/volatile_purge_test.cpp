#include <array>
#include <cassert>
#include <cstdint>

#include "volatile_purge.h"

using ds5::volatile_purge::PurgePorts;
using ds5::volatile_purge::PurgeReason;
using ds5::volatile_purge::PurgeReport;
using ds5::volatile_purge::execute_volatile_purge;
using ds5::volatile_purge::is_full_reset_reason;
using ds5::volatile_purge::secure_zero;

namespace {

struct FakeSecretState {
    std::array<uint8_t, 16> bt_link_key{};
    std::array<uint8_t, 32> auth_secret{};
    std::array<uint8_t, 32> wol_secret{};
    bool bt_full_reset_seen = false;
    bool auth_full_reset_seen = false;
    bool fail_wol = false;
};

bool fake_purge_bt(void *ctx, bool full_reset) {
    auto *state = static_cast<FakeSecretState *>(ctx);
    state->bt_full_reset_seen = full_reset;
    secure_zero(state->bt_link_key.data(), state->bt_link_key.size());
    return true;
}

bool fake_purge_auth(void *ctx, bool full_reset) {
    auto *state = static_cast<FakeSecretState *>(ctx);
    state->auth_full_reset_seen = full_reset;
    secure_zero(state->auth_secret.data(), state->auth_secret.size());
    return true;
}

bool fake_purge_wol(void *ctx, bool) {
    auto *state = static_cast<FakeSecretState *>(ctx);
    if (state->fail_wol) {
        return false;
    }
    secure_zero(state->wol_secret.data(), state->wol_secret.size());
    return true;
}

} // namespace

int main() {
    // 1. secure_zero wipes non-zero buffer and handles nullptr/zero-length safely.
    std::array<uint8_t, 32> buf{};
    buf.fill(0xA5u);
    secure_zero(buf.data(), buf.size());
    for (uint8_t b : buf) {
        assert(b == 0u);
    }
    secure_zero(nullptr, 16u);
    secure_zero(buf.data(), 0u);

    // 2. Reason classification: UsbSuspend is partial; reset/reboot reasons are full reset.
    assert(!is_full_reset_reason(PurgeReason::UsbSuspend));
    assert(is_full_reset_reason(PurgeReason::SoftwareReset));
    assert(is_full_reset_reason(PurgeReason::BootloaderReboot));
    assert(is_full_reset_reason(PurgeReason::RollbackReboot));

    // 3. UsbSuspend purge passes full_reset=false and zeroes all registered ports.
    FakeSecretState state{};
    state.bt_link_key.fill(0x11u);
    state.auth_secret.fill(0x22u);
    state.wol_secret.fill(0x33u);

    PurgePorts ports{
        .context = &state,
        .purge_bt_volatile_keys = fake_purge_bt,
        .purge_auth_secrets = fake_purge_auth,
        .purge_wol_secrets = fake_purge_wol,
    };

    const PurgeReport suspend_report = execute_volatile_purge(PurgeReason::UsbSuspend, ports);
    assert(suspend_report.reason == PurgeReason::UsbSuspend);
    assert(suspend_report.bt_volatile_keys_purged);
    assert(suspend_report.auth_secrets_purged);
    assert(suspend_report.wol_secrets_purged);
    assert(suspend_report.completed_steps == 3u);
    assert(suspend_report.all_succeeded);
    assert(!state.bt_full_reset_seen);
    assert(!state.auth_full_reset_seen);
    for (uint8_t b : state.bt_link_key) assert(b == 0u);
    for (uint8_t b : state.auth_secret) assert(b == 0u);
    for (uint8_t b : state.wol_secret) assert(b == 0u);

    // 4. SoftwareReset passes full_reset=true and reports partial failure accurately.
    state.bt_link_key.fill(0x44u);
    state.auth_secret.fill(0x55u);
    state.wol_secret.fill(0x66u);
    state.fail_wol = true;

    const PurgeReport reset_report = execute_volatile_purge(PurgeReason::SoftwareReset, ports);
    assert(reset_report.reason == PurgeReason::SoftwareReset);
    assert(reset_report.bt_volatile_keys_purged);
    assert(reset_report.auth_secrets_purged);
    assert(!reset_report.wol_secrets_purged);
    assert(reset_report.completed_steps == 2u);
    assert(!reset_report.all_succeeded);
    assert(state.bt_full_reset_seen);
    assert(state.auth_full_reset_seen);

    return 0;
}
