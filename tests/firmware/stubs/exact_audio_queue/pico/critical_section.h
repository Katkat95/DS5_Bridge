#pragma once

#include <cstdint>

struct critical_section_t {
    uint32_t lock_num = 0;
    uint32_t enter_count = 0;
    uint32_t exit_count = 0;
};

static inline void critical_section_init_with_lock_num(
    critical_section_t *cs,
    uint32_t lock_num
) {
    cs->lock_num = lock_num;
    cs->enter_count = 0;
    cs->exit_count = 0;
}

static inline void critical_section_enter_blocking(critical_section_t *cs) {
    cs->enter_count++;
}

static inline void critical_section_exit(critical_section_t *cs) {
    cs->exit_count++;
}
