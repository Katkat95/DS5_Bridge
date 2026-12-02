#include <cassert>
#include <vector>

#include "reboot_quiesce.h"

using ds5::quiesce::QuiescePorts;
using ds5::quiesce::QuiesceReport;
using ds5::quiesce::QuiesceStep;
using ds5::quiesce::execute_quiesce_sequence;

namespace {

struct Trace {
    std::vector<QuiesceStep> order;
    bool fail_dma = false;
};

bool trace_flush(void *ctx) {
    static_cast<Trace *>(ctx)->order.push_back(QuiesceStep::FlushBuffers);
    return true;
}

bool trace_radio(void *ctx) {
    static_cast<Trace *>(ctx)->order.push_back(QuiesceStep::ShutdownRadio);
    return true;
}

bool trace_dma(void *ctx) {
    auto *t = static_cast<Trace *>(ctx);
    t->order.push_back(QuiesceStep::StopDma);
    return !t->fail_dma;
}

bool trace_core1(void *ctx) {
    static_cast<Trace *>(ctx)->order.push_back(QuiesceStep::PauseCore1);
    return true;
}

} // namespace

int main() {
    Trace trace;
    QuiescePorts ports{
        .context = &trace,
        .flush_buffers = trace_flush,
        .shutdown_radio = trace_radio,
        .stop_dma = trace_dma,
        .pause_core1 = trace_core1,
    };

    const QuiesceReport ok = execute_quiesce_sequence(ports);
    assert(ok.buffers_flushed);
    assert(ok.radio_shutdown);
    assert(ok.dma_stopped);
    assert(ok.core1_paused);
    assert(ok.completed_steps == 4u);
    assert(trace.order.size() == 4u);
    assert(trace.order[0] == QuiesceStep::FlushBuffers);
    assert(trace.order[1] == QuiesceStep::ShutdownRadio);
    assert(trace.order[2] == QuiesceStep::StopDma);
    assert(trace.order[3] == QuiesceStep::PauseCore1);

    Trace partial_trace;
    partial_trace.fail_dma = true;
    ports.context = &partial_trace;
    const QuiesceReport partial = execute_quiesce_sequence(ports);
    assert(!partial.dma_stopped);
    assert(partial.core1_paused);
    assert(partial.completed_steps == 3u);
    return 0;
}
