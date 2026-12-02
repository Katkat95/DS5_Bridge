#include "profile_session_isolation.h"

namespace ds5::session {

void ProfileSessionIsolator::reset() noexcept {
    active_profile_id_ = 0u;
    session_generation_ = 1u;
    has_active_profile_ = false;
}

bool ProfileSessionIsolator::begin_profile_session(uint32_t profile_id, bool force_scrub) noexcept {
    if (has_active_profile_ && active_profile_id_ == profile_id && !force_scrub) {
        return false;
    }

    active_profile_id_ = profile_id;
    has_active_profile_ = true;
    ++session_generation_;
    if (session_generation_ == 0u) {
        session_generation_ = 1u;
    }
    return true;
}

} // namespace ds5::session
