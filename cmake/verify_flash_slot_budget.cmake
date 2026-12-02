# Enforce a minimum reserved flash headroom inside each symmetric A/B slot
# (each slot stores a full firmware image including the CYW43439 radio blob).
if(NOT DEFINED BIN OR NOT EXISTS "${BIN}")
    message(FATAL_ERROR "verify_flash_slot_budget: missing binary '${BIN}'")
endif()
if(NOT DEFINED SLOT_BYTES OR SLOT_BYTES LESS_EQUAL 0)
    message(FATAL_ERROR "verify_flash_slot_budget: invalid SLOT_BYTES='${SLOT_BYTES}'")
endif()
if(NOT DEFINED MIN_HEADROOM_BYTES OR MIN_HEADROOM_BYTES LESS 0)
    message(FATAL_ERROR "verify_flash_slot_budget: invalid MIN_HEADROOM_BYTES='${MIN_HEADROOM_BYTES}'")
endif()

file(SIZE "${BIN}" bin_bytes)
set(used_bytes "${bin_bytes}")
set(map_note "")

if(DEFINED MAP AND EXISTS "${MAP}")
    file(READ "${MAP}" map_text)
    if(map_text MATCHES "0x([0-9a-fA-F]+)[ \t]+PROVIDE[ \t]+\\(__flash_binary_end = \\.\\)")
        math(EXPR flash_end_addr "0x${CMAKE_MATCH_1}")
        math(EXPR map_bytes "${flash_end_addr} - 0x10000000")
        set(map_note ", __flash_binary_end=${map_bytes} B")
        if(map_bytes GREATER used_bytes)
            set(used_bytes "${map_bytes}")
        endif()
    endif()
endif()

math(EXPR max_allowed_bytes "${SLOT_BYTES} - ${MIN_HEADROOM_BYTES}")
math(EXPR headroom_bytes "${SLOT_BYTES} - ${used_bytes}")

if(used_bytes GREATER SLOT_BYTES)
    math(EXPR overflow_bytes "${used_bytes} - ${SLOT_BYTES}")
    message(FATAL_ERROR
        "Flash slot overflow: image=${used_bytes} B (bin=${bin_bytes} B${map_note}) exceeds "
        "slot=${SLOT_BYTES} B by ${overflow_bytes} B"
    )
endif()

if(used_bytes GREATER max_allowed_bytes)
    math(EXPR deficit_bytes "${used_bytes} - ${max_allowed_bytes}")
    message(FATAL_ERROR
        "Flash slot budget exceeded: image=${used_bytes} B (bin=${bin_bytes} B${map_note}) leaves only "
        "${headroom_bytes} B headroom in ${SLOT_BYTES} B slot (minimum required: ${MIN_HEADROOM_BYTES} B, "
        "deficit: ${deficit_bytes} B)"
    )
endif()

message(STATUS
    "Verified Flash slot budget: ${used_bytes} B / ${SLOT_BYTES} B "
    "(${headroom_bytes} B headroom >= ${MIN_HEADROOM_BYTES} B required${map_note})"
)
