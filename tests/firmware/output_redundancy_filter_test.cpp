#include <cstdint>
#include <cstdio>
#include <cstring>

#include "output_redundancy_filter.h"

#define CHECK(condition)                                                                   \
    do {                                                                                   \
        if (!(condition)) {                                                                \
            std::fprintf(stderr, "output_redundancy_filter check failed at %d: %s\n",      \
                         __LINE__, #condition);                                            \
            return 1;                                                                      \
        }                                                                                  \
    } while (false)

int main() {
    using ds5::output::OutputRedundancyFilter;

    OutputRedundancyFilter filter;
    uint8_t bt_report[78]{};
    bt_report[0] = 0x31u;
    bt_report[1] = 0x10u;
    bt_report[2] = 0x10u;
    bt_report[3 + 1] = 0x04u; // Lightbar control enable
    bt_report[3 + 44] = 0x10u;
    bt_report[3 + 45] = 0x20u;
    bt_report[3 + 46] = 0x30u;

    // Before any frame is acknowledged, nothing is redundant.
    CHECK(!filter.is_redundant_bt_report(bt_report, sizeof(bt_report)));
    CHECK(filter.suppressed_count() == 0u);

    // Record an acknowledged 0xA2 + 0x31 L2CAP frame.
    uint8_t l2cap_packet[79]{};
    l2cap_packet[0] = 0xA2u;
    std::memcpy(l2cap_packet + 1, bt_report, sizeof(bt_report));
    filter.record_acked_report(l2cap_packet, sizeof(l2cap_packet));

    // Identical 0x31 report (even with different sequence nibble) is redundant.
    bt_report[1] = 0x20u;
    CHECK(filter.is_redundant_bt_report(bt_report, sizeof(bt_report)));
    CHECK(filter.suppressed_count() == 1u);

    // Changing LED color makes it non-redundant.
    bt_report[3 + 44] = 0x11u;
    CHECK(!filter.is_redundant_bt_report(bt_report, sizeof(bt_report)));
    CHECK(filter.suppressed_count() == 1u);

    // Reset clears acknowledged baseline.
    filter.reset();
    bt_report[3 + 44] = 0x10u;
    CHECK(!filter.is_redundant_bt_report(bt_report, sizeof(bt_report)));

    std::printf("output_redundancy_filter_test passed\n");
    return 0;
}
