cmake_minimum_required(VERSION 3.20)

project(ds5_bridge_firmware_tests LANGUAGES C CXX)

set(CMAKE_C_STANDARD 11)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_executable(firmware_logic_tests
    firmware_logic_tests.cpp
    ../../src/dualsense_input_decoder.cpp
    ../../src/persona/host_persona.cpp
    ../../src/persona/dualsense_persona.cpp
    ../../src/persona/ds4_persona.cpp
    ../../src/persona/xusb360_persona.cpp
    ../../src/controller_output_policy.cpp
    ../../src/controller_output_rumble_state.cpp
    ../../src/controller_output_state.cpp
    ../../src/controller_packet_compositor.cpp
    ../../src/haptics_test_signal.cpp
    ../../src/kitsune_button_gesture.cpp
    ../../src/output_scheduler.cpp
)

target_include_directories(firmware_logic_tests PRIVATE
    ../../src
)

add_executable(usb_descriptor_migration_test
    usb_descriptor_migration_test.cpp
)

target_compile_definitions(usb_descriptor_migration_test PRIVATE
    DS5_SOURCE_ROOT="${CMAKE_CURRENT_LIST_DIR}/../.."
)

add_executable(diagnostics_config_test
    diagnostics_config_test.cpp
)

target_compile_definitions(diagnostics_config_test PRIVATE
    DS5_SOURCE_ROOT="${CMAKE_CURRENT_LIST_DIR}/../.."
)

# The production SRAM memory operations, compiled under renamed symbols so
# they can be compared with the host C library.
add_library(ds5_ram_mem STATIC ../../src/ram_mem.c)
target_include_directories(ds5_ram_mem PRIVATE stubs/ram_mem)
target_compile_definitions(ds5_ram_mem PRIVATE
    memcpy=ds5_ram_memcpy
    memset=ds5_ram_memset
    memmove=ds5_ram_memmove
)
add_executable(ram_mem_test ram_mem_test.cpp)
target_link_libraries(ram_mem_test PRIVATE ds5_ram_mem)

add_executable(bt_output_send_dispatcher_test bt_output_send_dispatcher_test.cpp)
target_include_directories(bt_output_send_dispatcher_test PRIVATE ../../src)
add_executable(speaker_dsp_test speaker_dsp_test.cpp)
target_include_directories(speaker_dsp_test PRIVATE ../../src)
add_executable(hardware_profile_and_battery_test hardware_profile_and_battery_test.cpp)
target_include_directories(hardware_profile_and_battery_test PRIVATE ../../src)
add_executable(bounded_containers_test bounded_containers_test.cpp)
target_include_directories(bounded_containers_test PRIVATE ../../src)
add_executable(trigger_motor_power_test trigger_motor_power_test.cpp)
target_include_directories(trigger_motor_power_test PRIVATE ../../src)
add_executable(home_chord_gate_test home_chord_gate_test.cpp)
target_include_directories(home_chord_gate_test PRIVATE ../../src)
add_executable(controller_input_handoff_test
    controller_input_handoff_test.cpp
    ../../src/dualsense_input_decoder.cpp
    ../../src/persona/dualsense_persona.cpp
)
target_include_directories(controller_input_handoff_test PRIVATE ../../src)
add_executable(keyboard_tap_sequencer_test
    keyboard_tap_sequencer_test.cpp
    ../../src/keyboard_tap_sequencer.cpp
)
target_include_directories(keyboard_tap_sequencer_test PRIVATE ../../src)
add_executable(bootloader_maintenance_test
    bootloader_maintenance_test.cpp
    ../../src/bootloader_maintenance.cpp
)
target_include_directories(bootloader_maintenance_test PRIVATE ../../src)
add_executable(wake_on_lan_test
    wake_on_lan_test.cpp
    ../../src/wake_on_lan_domain.cpp
    ../../src/wake_on_lan_engine.cpp
    ../../src/wake_on_lan_store.cpp
)
target_include_directories(wake_on_lan_test PRIVATE ../../src)
target_compile_definitions(wake_on_lan_test PRIVATE
    DS5_WOL_FIXTURES="${CMAKE_CURRENT_LIST_DIR}/fixtures")
# The exact Wake-on-LAN fragments compiled into the generated CYW43 copies.
add_executable(cyw43_wol_guards_test cyw43_wol_guards_test.c)
add_executable(cyw43_wol_join_test cyw43_wol_join_test.c)

# The exact CYW43 transport fragments compiled into the generated SDK copies,
# exercised against modeled ring, window and receive-loop behavior.
add_executable(cyw43_rx_packet_read_test cyw43_rx_packet_read_test.c)
target_include_directories(cyw43_rx_packet_read_test PRIVATE stubs/cyw43)
add_executable(cyw43_tx_window_write_test cyw43_tx_window_write_test.c)
add_executable(cyw43_hci_receive_continuation_test cyw43_hci_receive_continuation_test.c)
target_compile_definitions(cyw43_hci_receive_continuation_test PRIVATE
    PICO_BTSTACK_CYW43_MAX_HCI_PROCESS_LOOP_COUNT=2)
add_executable(cyw43_hci_receive_unlimited_test cyw43_hci_receive_continuation_test.c)

if(MSVC)
    target_compile_options(firmware_logic_tests PRIVATE /W4)
else()
    target_compile_options(firmware_logic_tests PRIVATE -Wall -Wextra -Wpedantic)
endif()

enable_testing()
add_test(NAME firmware_logic_tests COMMAND firmware_logic_tests)
add_test(NAME usb_descriptor_migration_test COMMAND usb_descriptor_migration_test)
add_test(NAME diagnostics_config_test COMMAND diagnostics_config_test)
add_test(NAME ram_mem_test COMMAND ram_mem_test)
add_test(NAME bt_output_send_dispatcher_test COMMAND bt_output_send_dispatcher_test)
add_test(NAME speaker_dsp_test COMMAND speaker_dsp_test)
add_test(NAME hardware_profile_and_battery_test COMMAND hardware_profile_and_battery_test)
add_test(NAME bounded_containers_test COMMAND bounded_containers_test)
add_test(NAME trigger_motor_power_test COMMAND trigger_motor_power_test)
add_test(NAME home_chord_gate_test COMMAND home_chord_gate_test)
add_test(NAME controller_input_handoff_test COMMAND controller_input_handoff_test)
add_test(NAME keyboard_tap_sequencer_test COMMAND keyboard_tap_sequencer_test)
add_test(NAME bootloader_maintenance_test COMMAND bootloader_maintenance_test)
add_test(NAME wake_on_lan_test COMMAND wake_on_lan_test)
add_test(NAME cyw43_wol_guards_test COMMAND cyw43_wol_guards_test)
add_test(NAME cyw43_wol_inline_join_events_test COMMAND cyw43_wol_join_test events)
add_test(NAME cyw43_wol_reused_event_buffer_test COMMAND cyw43_wol_join_test mask)
# The generated SDK copies need the pinned Pico SDK; skipped without it.
set(DS5_TEST_PICO_SDK_PATH "$ENV{PICO_SDK_PATH}" CACHE PATH "Pinned Pico SDK for the CYW43 patch contract")
if(DS5_TEST_PICO_SDK_PATH AND EXISTS "${DS5_TEST_PICO_SDK_PATH}/lib/cyw43-driver/src/cyw43_ctrl.c")
    add_test(NAME cyw43_wol_patch_contract COMMAND ${CMAKE_COMMAND}
        -DSDK_PATH=${DS5_TEST_PICO_SDK_PATH}
        -DOUTPUT_DIR=${CMAKE_CURRENT_BINARY_DIR}/cyw43-wol-patch-contract
        -DSOURCE_DIR=${CMAKE_CURRENT_LIST_DIR}/../../src
        -P ${CMAKE_CURRENT_LIST_DIR}/cyw43_wol_patch_contract.cmake)
else()
    message(STATUS "PICO_SDK_PATH not set; skipping cyw43_wol_patch_contract")
endif()
add_test(NAME cyw43_rx_packet_read_test COMMAND cyw43_rx_packet_read_test)
add_test(NAME cyw43_tx_window_write_test COMMAND cyw43_tx_window_write_test)
add_test(NAME cyw43_hci_receive_continuation_test COMMAND cyw43_hci_receive_continuation_test)
add_test(NAME cyw43_hci_receive_unlimited_test COMMAND cyw43_hci_receive_unlimited_test)
add_executable(v1_1_firmware_features_test
    v1_1_firmware_features_test.cpp
    ../../src/controller_output_policy.cpp
)
target_include_directories(v1_1_firmware_features_test PRIVATE ../../src)
add_test(NAME v1_1_firmware_features_test COMMAND v1_1_firmware_features_test)

add_executable(flash_bounds_guard_test
    flash_bounds_guard_test.cpp
)
target_include_directories(flash_bounds_guard_test PRIVATE ../../src)
target_compile_definitions(flash_bounds_guard_test PRIVATE
    DS5_SOURCE_ROOT="${CMAKE_CURRENT_LIST_DIR}/../.."
)
add_test(NAME flash_bounds_guard_test COMMAND flash_bounds_guard_test)

add_executable(trigger_mode_transition_test
    trigger_mode_transition_test.cpp
    ../../src/trigger_mode_transition.cpp
)
target_include_directories(trigger_mode_transition_test PRIVATE ../../src)
add_test(NAME trigger_mode_transition_test COMMAND trigger_mode_transition_test)

add_executable(led_current_limiter_test
    led_current_limiter_test.cpp
    ../../src/controller_output_policy.cpp
)
target_include_directories(led_current_limiter_test PRIVATE ../../src)
add_test(NAME led_current_limiter_test COMMAND led_current_limiter_test)

add_executable(output_redundancy_filter_test
    output_redundancy_filter_test.cpp
    ../../src/output_redundancy_filter.cpp
)
target_include_directories(output_redundancy_filter_test PRIVATE ../../src)
add_test(NAME output_redundancy_filter_test COMMAND output_redundancy_filter_test)

add_executable(ab_boot_journal_test
    ab_boot_journal_test.cpp
    ../../src/ab_boot_journal.cpp
)
target_include_directories(ab_boot_journal_test PRIVATE ../../src)
add_test(NAME ab_boot_journal_test COMMAND ab_boot_journal_test)

add_executable(ab_auto_rollback_test
    ab_auto_rollback_test.cpp
    ../../src/ab_auto_rollback.cpp
    ../../src/ab_boot_journal.cpp
)
target_include_directories(ab_auto_rollback_test PRIVATE ../../src)
add_test(NAME ab_auto_rollback_test COMMAND ab_auto_rollback_test)

add_executable(firmware_identity_abi_test
    firmware_identity_abi_test.cpp
)
target_include_directories(firmware_identity_abi_test PRIVATE ../../src)
add_test(NAME firmware_identity_abi_test COMMAND firmware_identity_abi_test)

add_executable(preflash_image_validator_test
    preflash_image_validator_test.cpp
    ../../src/preflash_image_validator.cpp
)
target_include_directories(preflash_image_validator_test PRIVATE ../../src)
add_test(NAME preflash_image_validator_test COMMAND preflash_image_validator_test)

add_executable(slot_image_verifier_test
    slot_image_verifier_test.cpp
    ../../src/slot_image_verifier.cpp
)
target_include_directories(slot_image_verifier_test PRIVATE ../../src)
add_test(NAME slot_image_verifier_test COMMAND slot_image_verifier_test)

add_executable(reboot_quiesce_test
    reboot_quiesce_test.cpp
    ../../src/reboot_quiesce.cpp
)
target_include_directories(reboot_quiesce_test PRIVATE ../../src)
add_test(NAME reboot_quiesce_test COMMAND reboot_quiesce_test)

add_executable(nvs_wear_ring_test
    nvs_wear_ring_test.cpp
    ../../src/nvs_wear_ring.cpp
)
target_include_directories(nvs_wear_ring_test PRIVATE ../../src)
add_test(NAME nvs_wear_ring_test COMMAND nvs_wear_ring_test)

add_executable(stack_guard_m33_test
    stack_guard_m33_test.cpp
)
target_include_directories(stack_guard_m33_test PRIVATE ../../src)
add_test(NAME stack_guard_m33_test COMMAND stack_guard_m33_test)

add_executable(mpu_xn_policy_test
    mpu_xn_policy_test.cpp
)
target_include_directories(mpu_xn_policy_test PRIVATE ../../src)
add_test(NAME mpu_xn_policy_test COMMAND mpu_xn_policy_test)

add_executable(fault_crumb_noinit_test
    fault_crumb_noinit_test.cpp
    ../../src/fault_crumb_noinit.cpp
)
target_include_directories(fault_crumb_noinit_test PRIVATE ../../src)
add_test(NAME fault_crumb_noinit_test COMMAND fault_crumb_noinit_test)

add_executable(runtime_heap_lock_test
    runtime_heap_lock_test.cpp
    ../../src/runtime_heap_lock.cpp
)
target_include_directories(runtime_heap_lock_test PRIVATE ../../src)
add_test(NAME runtime_heap_lock_test COMMAND runtime_heap_lock_test)

add_executable(dma_pio_bounds_test
    dma_pio_bounds_test.cpp
)
target_include_directories(dma_pio_bounds_test PRIVATE ../../src)
add_test(NAME dma_pio_bounds_test COMMAND dma_pio_bounds_test)

add_executable(intercore_scratch_descriptors_test
    intercore_scratch_descriptors_test.cpp
    ../../src/intercore_scratch_descriptors.cpp
)
target_include_directories(intercore_scratch_descriptors_test PRIVATE ../../src)
add_test(NAME intercore_scratch_descriptors_test COMMAND intercore_scratch_descriptors_test)

add_executable(dma_pio_ring_drain_test
    dma_pio_ring_drain_test.cpp
    ../../src/dma_pio_ring_drain.cpp
)
target_include_directories(dma_pio_ring_drain_test PRIVATE ../../src)
add_test(NAME dma_pio_ring_drain_test COMMAND dma_pio_ring_drain_test)

add_executable(spsc_lockfree_ring_test
    spsc_lockfree_ring_test.cpp
)
target_include_directories(spsc_lockfree_ring_test PRIVATE ../../src)
add_test(NAME spsc_lockfree_ring_test COMMAND spsc_lockfree_ring_test)

add_executable(usb_sof_discipline_test
    usb_sof_discipline_test.cpp
)
target_include_directories(usb_sof_discipline_test PRIVATE ../../src)
add_test(NAME usb_sof_discipline_test COMMAND usb_sof_discipline_test)

add_executable(usb_endpoint_recovery_test
    usb_endpoint_recovery_test.cpp
    ../../src/usb_endpoint_recovery.cpp
)
target_include_directories(usb_endpoint_recovery_test PRIVATE ../../src)
add_test(NAME usb_endpoint_recovery_test COMMAND usb_endpoint_recovery_test)

add_executable(usb_disconnect_purge_test
    usb_disconnect_purge_test.cpp
    ../../src/usb_disconnect_purge.cpp
)
target_include_directories(usb_disconnect_purge_test PRIVATE ../../src)
add_test(NAME usb_disconnect_purge_test COMMAND usb_disconnect_purge_test)

add_executable(thermal_guard_test
    thermal_guard_test.cpp
    ../../src/thermal_guard.cpp
)
target_include_directories(thermal_guard_test PRIVATE ../../src)
add_test(NAME thermal_guard_test COMMAND thermal_guard_test)

add_executable(brownout_guard_test
    brownout_guard_test.cpp
    ../../src/brownout_guard.cpp
)
target_include_directories(brownout_guard_test PRIVATE ../../src)
add_test(NAME brownout_guard_test COMMAND brownout_guard_test)

add_executable(hid_report_validator_test
    hid_report_validator_test.cpp
    ../../src/hid_report_validator.cpp
)
target_include_directories(hid_report_validator_test PRIVATE ../../src)
add_test(NAME hid_report_validator_test COMMAND hid_report_validator_test)

add_executable(volatile_purge_test
    volatile_purge_test.cpp
    ../../src/volatile_purge.cpp
)
target_include_directories(volatile_purge_test PRIVATE ../../src)
add_test(NAME volatile_purge_test COMMAND volatile_purge_test)

add_executable(usb_control_report_isolation_test
    usb_control_report_isolation_test.cpp
    ../../src/usb_control_report_isolation.cpp
)
target_include_directories(usb_control_report_isolation_test PRIVATE ../../src)
add_test(NAME usb_control_report_isolation_test COMMAND usb_control_report_isolation_test)

add_executable(bt_link_key_purge_test
    bt_link_key_purge_test.cpp
    ../../src/bt_link_key_purge.cpp
)
target_include_directories(bt_link_key_purge_test PRIVATE ../../src)
add_test(NAME bt_link_key_purge_test COMMAND bt_link_key_purge_test)

add_executable(bt_inquiry_filter_test
    bt_inquiry_filter_test.cpp
    ../../src/bt_inquiry_filter.cpp
)
target_include_directories(bt_inquiry_filter_test PRIVATE ../../src)
add_test(NAME bt_inquiry_filter_test COMMAND bt_inquiry_filter_test)

add_executable(bt_afh_monitor_test
    bt_afh_monitor_test.cpp
    ../../src/bt_afh_monitor.cpp
)
target_include_directories(bt_afh_monitor_test PRIVATE ../../src)
add_test(NAME bt_afh_monitor_test COMMAND bt_afh_monitor_test)

add_executable(bt_output_cadence_test
    bt_output_cadence_test.cpp
    ../../src/bt_output_cadence.cpp
)
target_include_directories(bt_output_cadence_test PRIVATE ../../src)
add_test(NAME bt_output_cadence_test COMMAND bt_output_cadence_test)

add_executable(bt_l2cap_watchdog_test
    bt_l2cap_watchdog_test.cpp
    ../../src/bt_l2cap_watchdog.cpp
)
target_include_directories(bt_l2cap_watchdog_test PRIVATE ../../src)
add_test(NAME bt_l2cap_watchdog_test COMMAND bt_l2cap_watchdog_test)

add_executable(bt_acl_credits_test
    bt_acl_credits_test.cpp
    ../../src/bt_acl_credits.cpp
)
target_include_directories(bt_acl_credits_test PRIVATE ../../src)
add_test(NAME bt_acl_credits_test COMMAND bt_acl_credits_test)

add_executable(bt_range_reconnect_test
    bt_range_reconnect_test.cpp
    ../../src/bt_range_reconnect.cpp
)
target_include_directories(bt_range_reconnect_test PRIVATE ../../src)
add_test(NAME bt_range_reconnect_test COMMAND bt_range_reconnect_test)

add_executable(bt_input_sequence_filter_test
    bt_input_sequence_filter_test.cpp
    ../../src/bt_input_sequence_filter.cpp
)
target_include_directories(bt_input_sequence_filter_test PRIVATE ../../src)
add_test(NAME bt_input_sequence_filter_test COMMAND bt_input_sequence_filter_test)

add_executable(bt_reconnect_backoff_test
    bt_reconnect_backoff_test.cpp
    ../../src/bt_reconnect_backoff.cpp
)
target_include_directories(bt_reconnect_backoff_test PRIVATE ../../src)
add_test(NAME bt_reconnect_backoff_test COMMAND bt_reconnect_backoff_test)

add_executable(bt_radio_telemetry_test
    bt_radio_telemetry_test.cpp
    ../../src/bt_radio_telemetry.cpp
    ../../src/bt_afh_monitor.cpp
    ../../src/bt_output_cadence.cpp
)
target_include_directories(bt_radio_telemetry_test PRIVATE ../../src)
add_test(NAME bt_radio_telemetry_test COMMAND bt_radio_telemetry_test)

add_executable(dualsense_battery_hysteresis_test
    dualsense_battery_hysteresis_test.cpp
)
target_include_directories(dualsense_battery_hysteresis_test PRIVATE ../../src)
add_test(NAME dualsense_battery_hysteresis_test COMMAND dualsense_battery_hysteresis_test)

add_executable(profile_session_isolation_test
    profile_session_isolation_test.cpp
    ../../src/profile_session_isolation.cpp
    ../../src/controller_output_state.cpp
    ../../src/controller_output_policy.cpp
)
target_include_directories(profile_session_isolation_test PRIVATE ../../src)
add_test(NAME profile_session_isolation_test COMMAND profile_session_isolation_test)

add_executable(hid_frame_budget_test
    hid_frame_budget_test.cpp
)
target_include_directories(hid_frame_budget_test PRIVATE ../../src)
add_test(NAME hid_frame_budget_test COMMAND hid_frame_budget_test)

add_executable(trigger_mechanical_telemetry_test
    trigger_mechanical_telemetry_test.cpp
)
target_include_directories(trigger_mechanical_telemetry_test PRIVATE ../../src)
add_test(NAME trigger_mechanical_telemetry_test COMMAND trigger_mechanical_telemetry_test)

add_executable(exact_audio_queue_test
    exact_audio_queue_test.cpp
)
target_include_directories(exact_audio_queue_test PRIVATE
    stubs/exact_audio_queue
    ../../src
)
add_test(NAME exact_audio_queue_test COMMAND exact_audio_queue_test)

add_test(NAME opus_section_placement_test COMMAND ${CMAKE_COMMAND}
    -DOUTPUT_DIR=${CMAKE_CURRENT_BINARY_DIR}/opus-section-placement-test
    -P ${CMAKE_CURRENT_LIST_DIR}/opus_section_placement_test.cmake)
