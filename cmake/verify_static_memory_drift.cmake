# Chantier 040: Automated ELF + .map static memory drift gate.
# Verifies static RAM (.data + .bss) stays within budget, no single static
# symbol exceeds the per-object ceiling, no mutable symbol is placed in Flash,
# and no-init SRAM (g_noinit_crumb) remains in SRAM outside CRT0 .bss zeroing.

foreach(required_value NM ELF MAP MAX_STATIC_RAM_BYTES MAX_SINGLE_SYMBOL_BYTES)
    if(NOT DEFINED ${required_value})
        message(FATAL_ERROR "verify_static_memory_drift: missing required -D${required_value}")
    endif()
endforeach()

if(NOT EXISTS "${MAP}")
    message(FATAL_ERROR "verify_static_memory_drift: map file not found: ${MAP}")
endif()

file(READ "${MAP}" map_contents)

if(NOT map_contents MATCHES "(^|\n)\\.data[ \t]+0x([0-9a-fA-F]+)[ \t]+0x([0-9a-fA-F]+)")
    message(FATAL_ERROR "verify_static_memory_drift: .data section summary not found in ${MAP}")
endif()
math(EXPR data_addr "0x${CMAKE_MATCH_2}")
math(EXPR data_bytes "0x${CMAKE_MATCH_3}")

if(NOT map_contents MATCHES "(^|\n)\\.bss[ \t]+0x([0-9a-fA-F]+)[ \t]+0x([0-9a-fA-F]+)")
    message(FATAL_ERROR "verify_static_memory_drift: .bss section summary not found in ${MAP}")
endif()
math(EXPR bss_addr "0x${CMAKE_MATCH_2}")
math(EXPR bss_bytes "0x${CMAKE_MATCH_3}")
math(EXPR bss_end "${bss_addr} + ${bss_bytes}")

if(NOT map_contents MATCHES "\\.uninitialized_data")
    message(FATAL_ERROR "verify_static_memory_drift: .uninitialized_data section not found in ${MAP}")
endif()

math(EXPR total_static_ram_bytes "${data_bytes} + ${bss_bytes}")
if(total_static_ram_bytes GREATER MAX_STATIC_RAM_BYTES)
    message(FATAL_ERROR
        "verify_static_memory_drift: static RAM drift detected! "
        "total=${total_static_ram_bytes} B (data=${data_bytes} B, bss=${bss_bytes} B) "
        "> MAX_STATIC_RAM_BYTES=${MAX_STATIC_RAM_BYTES} B"
    )
endif()

execute_process(
    COMMAND "${NM}" --format=posix --size-sort --radix=d "${ELF}"
    RESULT_VARIABLE nm_rc
    OUTPUT_VARIABLE nm_out
    ERROR_VARIABLE nm_err
)
if(NOT nm_rc EQUAL 0)
    message(FATAL_ERROR "verify_static_memory_drift: nm failed (rc=${nm_rc}): ${nm_err}")
endif()

set(RAM_START 536870912) # 0x20000000
set(RAM_END   537403392) # 0x20082000
set(noinit_crumb_addr "")
set(max_symbol_seen 0)
set(max_symbol_name "<none>")

string(REPLACE "\r\n" "\n" nm_lines "${nm_out}")
string(REPLACE "\n" ";" nm_list "${nm_lines}")

foreach(line IN LISTS nm_list)
    if(line MATCHES "^([^ ]+) ([dDbB]) ([0-9]+)( ([0-9-]+))?$")
        set(sym_name "${CMAKE_MATCH_1}")
        set(sym_type "${CMAKE_MATCH_2}")
        set(sym_addr "${CMAKE_MATCH_3}")
        set(sym_size "${CMAKE_MATCH_5}")

        if(sym_name MATCHES "g_noinit_crumb")
            set(noinit_crumb_addr "${sym_addr}")
        endif()

        if(NOT sym_name MATCHES "^__")
            if(sym_addr LESS RAM_START OR sym_addr GREATER RAM_END)
                message(FATAL_ERROR
                    "verify_static_memory_drift: mutable symbol ${sym_name} (${sym_type}) "
                    "at ${sym_addr} is outside RP2350 SRAM [${RAM_START}, ${RAM_END}]"
                )
            endif()
            if(NOT sym_size STREQUAL "" AND NOT sym_size MATCHES "^-")
                if(sym_size GREATER MAX_SINGLE_SYMBOL_BYTES)
                    message(FATAL_ERROR
                        "verify_static_memory_drift: symbol ${sym_name} size=${sym_size} B "
                        "exceeds MAX_SINGLE_SYMBOL_BYTES=${MAX_SINGLE_SYMBOL_BYTES} B"
                    )
                endif()
                if(sym_size GREATER max_symbol_seen)
                    set(max_symbol_seen "${sym_size}")
                    set(max_symbol_name "${sym_name}")
                endif()
            endif()
        endif()
    endif()
endforeach()

if(NOT noinit_crumb_addr STREQUAL "")
    if(NOT (noinit_crumb_addr LESS bss_addr OR NOT (noinit_crumb_addr LESS bss_end)))
        message(FATAL_ERROR
            "verify_static_memory_drift: g_noinit_crumb (${noinit_crumb_addr}) "
            "overlaps CRT0 .bss [${bss_addr}, ${bss_end})"
        )
    endif()
endif()

file(WRITE "${MAP}.static_memory.txt"
    "data_bytes=${data_bytes}\n"
    "bss_bytes=${bss_bytes}\n"
    "total_static_ram_bytes=${total_static_ram_bytes}\n"
    "max_static_ram_bytes=${MAX_STATIC_RAM_BYTES}\n"
    "largest_symbol=${max_symbol_name} (${max_symbol_seen} B)\n"
    "g_noinit_crumb_addr=${noinit_crumb_addr}\n"
)

message(STATUS
    "Static memory drift gate OK: total=${total_static_ram_bytes}/${MAX_STATIC_RAM_BYTES} B "
    "(data=${data_bytes} B, bss=${bss_bytes} B, largest=${max_symbol_name}:${max_symbol_seen} B)"
)
