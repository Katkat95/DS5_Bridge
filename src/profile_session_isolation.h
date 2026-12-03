#pragma once

#include <cstdint>

namespace ds5::session {

// Tracks active profile session identity and generation so that on-the-fly
// profile switches scrub stale trigger/LED/rumble state and reject late
// updates belonging to a superseded profile session.
class ProfileSessionIsolator {
public:
    void reset() noexcept;

    // Transitions to `profile_id`. Returns true if a profile boundary occurred
    // (either profile_id changed or force_scrub is true) and session-scoped
    // trigger/LED state must be scrubbed.
    bool begin_profile_session(uint32_t profile_id, bool force_scrub = false) noexcept;

    uint32_t active_profile_id() const noexcept { return active_profile_id_; }
    uint32_t session_generation() const noexcept { return session_generation_; }
    bool is_current_generation(uint32_t generation) const noexcept {
        return generation == session_generation_;
    }

private:
    uint32_t active_profile_id_ = 0u;
    uint32_t session_generation_ = 1u;
    bool has_active_profile_ = false;
};

} // namespace ds5::session
