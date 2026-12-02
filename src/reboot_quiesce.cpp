#include "reboot_quiesce.h"

namespace ds5::quiesce {

QuiesceReport execute_quiesce_sequence(const QuiescePorts &ports) {
    QuiesceReport report{};

    if (ports.flush_buffers != nullptr) {
        report.buffers_flushed = ports.flush_buffers(ports.context);
        if (report.buffers_flushed) {
            ++report.completed_steps;
        }
    }
    if (ports.shutdown_radio != nullptr) {
        report.radio_shutdown = ports.shutdown_radio(ports.context);
        if (report.radio_shutdown) {
            ++report.completed_steps;
        }
    }
    if (ports.stop_dma != nullptr) {
        report.dma_stopped = ports.stop_dma(ports.context);
        if (report.dma_stopped) {
            ++report.completed_steps;
        }
    }
    if (ports.pause_core1 != nullptr) {
        report.core1_paused = ports.pause_core1(ports.context);
        if (report.core1_paused) {
            ++report.completed_steps;
        }
    }
    return report;
}

} // namespace ds5::quiesce
