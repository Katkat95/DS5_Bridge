#pragma once

#include <cstdint>

namespace ds5::quiesce {

enum class QuiesceStep : uint8_t {
    FlushBuffers = 1,
    ShutdownRadio = 2,
    StopDma = 3,
    PauseCore1 = 4,
};

struct QuiescePorts {
    void *context = nullptr;
    bool (*flush_buffers)(void *context) = nullptr;
    bool (*shutdown_radio)(void *context) = nullptr;
    bool (*stop_dma)(void *context) = nullptr;
    bool (*pause_core1)(void *context) = nullptr;
};

struct QuiesceReport {
    bool buffers_flushed = false;
    bool radio_shutdown = false;
    bool dma_stopped = false;
    bool core1_paused = false;
    uint8_t completed_steps = 0;
};

QuiesceReport execute_quiesce_sequence(const QuiescePorts &ports);

} // namespace ds5::quiesce
