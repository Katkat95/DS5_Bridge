import {
  AUDIO_DEBUG_EVENT,
  type AudioDebugEventPayload,
  type AudioDebugStatsPayload,
  type FeedbackTraceEventPayload,
  type TriggerTraceEventPayload
} from '../shared/protocol';

export function limitedByte(value: number, suffix = '+'): string {
  return value === 255 ? `${value}${suffix}` : String(value);
}

export function hexByte(value: number): string {
  return `0x${value.toString(16).padStart(2, '0')}`;
}

export function hexBytes(values: number[]): string {
  return values.map(hexByte).join(' ');
}

export function scaled100Us(value: number): string {
  return value === 255 ? '25500+us' : `${value * 100}us`;
}

export function formatMicDebugEvent(prefix: string, args: number[]): string {
  const [type, arg1, arg2, arg3, arg4] = args;
  switch (type) {
    case 0:
      return `${prefix} [HostPico] MIC decode-fail code=${arg1} dropped=${arg2}`;
    case 1:
      return `${prefix} [HostPico] MIC usb-short written=${arg1} target=${arg2} dropped=${arg3}`;
    case 2:
      return `${prefix} [HostPico] MIC packet rx=${arg1} raw_fifo=${arg2}`;
    case 3:
      return `${prefix} [HostPico] MIC playout-underrun usb_fifo=${arg1} decoded_fifo=${arg2} dropped=${arg3}`;
    case 4:
      return `${prefix} [HostPico] MIC raw-fifo-overflow raw_fifo=${arg1} dropped=${arg2}`;
    case 5:
      return `${prefix} [HostPico] MIC raw-fifo-add-fail raw_fifo=${arg1} dropped=${arg2}`;
    case 6:
      return `${prefix} [HostPico] MIC short-packet len=${arg1} dropped=${arg2}`;
    case 7:
      return `${prefix} [HostPico] MIC decoded-fifo-overflow decoded_fifo=${arg1} dropped=${arg2}`;
    case 8:
      return `${prefix} [HostPico] MIC decoded-fifo-add-fail decoded_fifo=${arg1} dropped=${arg2}`;
    case 9:
      return `${prefix} [HostPico] MIC plc-fail code=${arg1} dropped=${arg2}`;
    case 10:
      return `${prefix} [HostPico] MIC plc decoded_fifo=${arg1} samples=${arg2}`;
    default:
      return `${prefix} [HostPico] MIC type=${type} arg1=${arg1} arg2=${arg2} arg3=${arg3} arg4=${arg4}`;
  }
}

export function formatUsbDebugEvent(prefix: string, args: number[]): string {
  const [type, arg1, arg2, arg3, arg4] = args;
  switch (type) {
    case 1:
      return `${prefix} [USB] AUDIO_SET_INTERFACE itf=${arg1} alt=${arg2} speakerStreaming=${arg3 === 1 ? 'true' : 'false'} micStreaming=${arg4 === 1 ? 'true' : 'false'}`;
    case 2:
      return `${prefix} [USB] AUDIO_GET entity=${hexByte(arg1)} control=${hexByte(arg2)} request=${hexByte(arg3)} len=${arg4}`;
    case 3:
      return `${prefix} [USB] AUDIO_SET entity=${hexByte(arg1)} control=${hexByte(arg2)} request=${hexByte(arg3)} len=${arg4}`;
    case 4:
      return `${prefix} [USB] AUDIO_DISCARD reads=${arg1} maxReads=${arg2} runtime=${arg3} stillAvailable=${arg4 === 1 ? 'true' : 'false'}`;
    case 8:
      return `${prefix} [USB] BULK_PCM_PARTIAL headerWritten=${arg1} payloadWritten=${arg2} payloadBytes=${arg3}`;
    case 9:
      return `${prefix} [USB] BULK_PCM_DROP countLow=${arg1} available=${arg2} packetBytes=${arg3} sequenceLow=${arg4}`;
    case 10:
      return `${prefix} [USB] BULK_PCM_QUEUE_DROP countLow=${arg1} queue=${arg2}/${arg3} sequenceLow=${arg4}`;
    default:
      return `${prefix} [USB] type=${type} arg1=${arg1} arg2=${arg2} arg3=${arg3} arg4=${arg4}`;
  }
}

export function formatHidDebugEvent(prefix: string, args: number[]): string {
  const [type, reportId, reportType, len, firstByte] = args;
  switch (type) {
    case 1:
      return `${prefix} [HID] GET_REPORT report=${hexByte(reportId)} type=${reportType} len=${limitedByte(len)}`;
    case 2:
      return `${prefix} [HID] SET_REPORT report=${hexByte(reportId)} type=${reportType} len=${limitedByte(len)} first=${hexByte(firstByte)}`;
    case 3:
      return `${prefix} [HID] IN_REPORT report=${hexByte(reportId)} len=${limitedByte(len)} buttonByte=${hexByte(firstByte)}`;
    default:
      return `${prefix} [HID] type=${type} report=${hexByte(reportId)} reportType=${reportType} len=${limitedByte(len)} first=${hexByte(firstByte)}`;
  }
}

export function formatBtDebugEvent(prefix: string, args: number[]): string {
  const [type, arg1, arg2, arg3, arg4] = args;
  switch (type) {
    case 1:
      return `${prefix} [BT] AUDIO_LATE age=${scaled100Us(arg1)} gap=${scaled100Us(arg2)} nonAudioBefore=${arg3} audioQueueAfter=${arg4}`;
    case 2:
      return `${prefix} [BT] NON_AUDIO_WITH_AUDIO_QUEUED reason=${arg1} queuedAudioAge=${scaled100Us(arg2)} criticalQ=${arg3} statePending=${arg4 === 1 ? 'true' : 'false'}`;
    case 3:
      return `${prefix} [BT] CONTROL_SEND op=${hexByte(arg1)} report=${hexByte(arg2)} age=${scaled100Us(arg3)} controlQ=${arg4}`;
    case 4:
      return `${prefix} [BT] CONTROL_SUPPRESSED op=${hexByte(arg1)} report=${hexByte(arg2)} cached=${arg3 === 1 ? 'true' : 'false'}`;
    default:
      return `${prefix} [BT] type=${type} arg1=${arg1} arg2=${arg2} arg3=${arg3} arg4=${arg4}`;
  }
}

function routeSourceLabel(source: number): string {
  switch (source) {
    case 0:
      return 'persistent';
    case 1:
      return 'headset-change';
    case 2:
      return 'route-primer';
    default:
      return String(source);
  }
}

export function formatAudioDebugEvent(event: AudioDebugEventPayload): string {
  const [arg0, arg1, arg2, arg3, arg4] = event.args;
  const prefix = `#${event.sequence} t=${event.timeUs}us`;
  switch (event.eventCode) {
    case AUDIO_DEBUG_EVENT.AUDIO_START:
      return `${prefix} [Audio] START: local audio audio_fifo=${arg0} opus_ready=${arg1} frames=${arg2} packet=${arg3} reportSeq=${arg4}`;
    case AUDIO_DEBUG_EVENT.RESET_GAP:
      return `${prefix} [Audio] RESET: gap detected audio_fifo=${arg0} opus_ready=${arg1} gap_ms=${limitedByte(arg2)} packet=${arg3} skip=${arg4}`;
    case AUDIO_DEBUG_EVENT.CORE1_RESET:
      return `${prefix} [Audio] CORE1: reset encoder opus_fifo_before=${arg0} opus_fifo_after=${arg1} reset_ran=${arg2 === 1 ? 'true' : 'false'} audio_fifo=${arg3}`;
    case AUDIO_DEBUG_EVENT.SKIP_OPUS_PACKET:
      return `${prefix} [Audio] SKIP opus pkt skip_before=${arg0} skip_after=${arg1} opus_fifo=${arg2} packet=${arg3} reportSeq=${arg4}`;
    case AUDIO_DEBUG_EVENT.SEND_SPEAKER_PACKET:
      return `${prefix} [Audio] SEND: speaker opus included audio_fifo=${arg0} opus_ready=${arg1} packet=${arg2} reportSeq=${arg3} headset=${(arg4 & 0x01) !== 0 ? 'true' : 'false'} silence=${(arg4 & 0x02) !== 0 ? 'true' : 'false'}`;
    case AUDIO_DEBUG_EVENT.NO_OPUS_PACKET:
      return `${prefix} [Audio] SUPPRESS: no opus packet audio_fifo=${arg0} opus_ready=${arg1} packet=${arg2} reportSeq=${arg3}`;
    case AUDIO_DEBUG_EVENT.AUDIO_FIFO_DROP:
      return `${prefix} [Audio] DROP: audio_fifo full audio_fifo=${arg0} opus_ready=${arg1} packet=${arg2} reportSeq=${arg3}`;
    case AUDIO_DEBUG_EVENT.AUDIO_FIFO_ADD_FAIL:
      return `${prefix} [Audio] ERROR: audio_fifo add failed audio_fifo=${arg0} opus_ready=${arg1} packet=${arg2} reportSeq=${arg3}`;
    case AUDIO_DEBUG_EVENT.OPUS_FIFO_DROP:
      return `${prefix} [Audio] DROP: opus_fifo full audio_fifo=${arg0} opus_fifo=${arg1}`;
    case AUDIO_DEBUG_EVENT.OPUS_FIFO_ADD_FAIL:
      return `${prefix} [Audio] ERROR: opus_fifo add failed audio_fifo=${arg0} opus_fifo=${arg1}`;
    case AUDIO_DEBUG_EVENT.TEST_HAPTICS_START:
      return `${prefix} [Audio] TEST HAPTICS: start audio_fifo=${arg0} opus_ready=${arg1} haptics_gain=${arg2}%`;
    case AUDIO_DEBUG_EVENT.TEST_HAPTICS_STOP:
      return `${prefix} [Audio] TEST HAPTICS: stop reason=${arg0 === 1 ? 'complete' : 'disconnected'} audio_fifo=${arg1} opus_ready=${arg2}`;
    case AUDIO_DEBUG_EVENT.SPEAKER_ROUTE:
      return `${prefix} [Audio] ROUTE: speaker ${arg0 === 1 ? 'enabled' : 'disabled'} volume=${arg1}% quiet=${arg2 === 1 ? 'true' : 'false'} headset=${arg3 === 1 ? 'true' : 'false'} source=${routeSourceLabel(arg4)}`;
    case AUDIO_DEBUG_EVENT.QUIET_MODE:
      return `${prefix} [Audio] QUIET: ${arg0 === 1 ? 'enabled' : 'disabled'} audio_fifo=${arg1} opus_fifo=${arg2}`;
    case AUDIO_DEBUG_EVENT.SILENCE_PREROLL:
      return `${prefix} [Audio] PREROLL: encoded silence requested=${arg0} queued=${arg1} opus_fifo=${arg2} skip=${arg3}`;
    case AUDIO_DEBUG_EVENT.USB_SILENCE_TAIL:
      return `${prefix} [Audio] TAIL: forwarding USB silence frames=${arg0} audio_fifo=${arg1} opus_ready=${arg2} packet=${arg3} reportSeq=${arg4}`;
    case AUDIO_DEBUG_EVENT.MIC_PACKET:
      return formatMicDebugEvent(prefix, event.args);
    case AUDIO_DEBUG_EVENT.USB_EVENT:
      return formatUsbDebugEvent(prefix, event.args);
    case AUDIO_DEBUG_EVENT.HID_EVENT:
      return formatHidDebugEvent(prefix, event.args);
    case AUDIO_DEBUG_EVENT.BT_EVENT:
      return formatBtDebugEvent(prefix, event.args);
    case AUDIO_DEBUG_EVENT.CPU_LOAD:
      return `${prefix} [CPU] core1Busy=${arg0}% core1Speaker=${arg1}% core1Mic=${arg2}% audioLoopMax=${scaled100Us(arg3)} audioLoopGapMax=${scaled100Us(arg4)}`;
    default:
      return `${prefix} [Audio] UNKNOWN code=${event.eventCode} args=${event.args.join(',')}`;
  }
}

export function formatAudioStats(stats: AudioDebugStatsPayload): string {
  return [
    '[AudioStats]',
    `version=${stats.statsVersion}`,
    `usbAudioGapMaxUs=${stats.usbAudioGapMaxUs}`,
    `usbAudioGapOver1500Count=${stats.usbAudioGapOver1500Count}`,
    `opusEncodeMaxUs=${stats.opusEncodeMaxUs}`,
    `opusEncodeOverBudgetCount=${stats.opusEncodeOverBudgetCount}`,
    `audio0x36EnqueueToSendMaxUs=${stats.audio0x36EnqueueToSendMaxUs}`,
    `audio0x36SendGapMaxUs=${stats.audio0x36SendGapMaxUs}`,
    `audio0x36LateCountOver12000Us=${stats.audio0x36LateCountOver12000Us}`,
    `audio0x36DropOldestCount=${stats.audio0x36DropOldestCount}`,
    `audioGenerationDropCount=${stats.audioGenerationDropCount}`,
    `nonAudioReportsBetweenAudioMax=${stats.nonAudioReportsBetweenAudioMax}`,
    `btAudioQueueDepthMax=${stats.btAudioQueueDepthMax}`,
    `audio0x36EnqueuedCount=${stats.audio0x36EnqueuedCount}`,
    `audio0x36SentCount=${stats.audio0x36SentCount}`,
    `criticalStarvingAudioCount=${stats.criticalStarvingAudioCount}`
  ].join(' ');
}

function triggerTraceStageLabel(stage: number): string {
  switch (stage) {
    case 1:
      return 'HOST';
    case 2:
      return 'BRIDGE-IN';
    case 3:
      return 'BRIDGE-OUT';
    case 4:
      return 'BT';
    case 5:
      return 'DROP';
    default:
      return `stage-${stage}`;
  }
}

function outputDecisionLabel(decision: number): string {
  switch (decision) {
    case 0:
      return 'raw';
    case 1:
      return 'critical-direct';
    case 2:
      return 'audio';
    case 3:
      return 'state-only';
    case 4:
      return 'critical-flags';
    case 5:
      return 'critical-payload';
    case 6:
      return 'noop';
    default:
      return String(decision);
  }
}

export function formatTriggerTraceEvent(event: TriggerTraceEventPayload): string {
  return [
    `#${event.sequence}`,
    `t=${event.timeMs}ms`,
    triggerTraceStageLabel(event.stage),
    `report=${hexByte(event.reportId)}`,
    `len=${limitedByte(event.length)}`,
    `seq=${hexByte(event.sequenceTag)}`,
    `flags=${hexByte(event.flag0)}/${hexByte(event.flag1)}/${hexByte(event.flag2)}`,
    `power=${hexByte(event.motorPower)}`,
    `decision=${outputDecisionLabel(event.decision)}`,
    `R=[${hexBytes(event.rightTrigger)}]`,
    `L=[${hexBytes(event.leftTrigger)}]`
  ].join(' ');
}

function feedbackTraceStageLabel(stage: number): string {
  switch (stage) {
    case 1:
      return 'HOST';
    case 2:
      return 'BRIDGE-IN';
    case 3:
      return 'BRIDGE-OUT';
    case 4:
      return 'BT';
    case 5:
      return 'DROP';
    case 6:
      return 'RESERVED-6';
    case 7:
      return 'RESERVED-7';
    case 8:
      return 'AUDIO-ENQUEUE';
    case 9:
      return 'AUDIO-DROP';
    case 10:
      return 'LOCAL-AUDIO';
    default:
      return `stage-${stage}`;
  }
}

function outputTraceRouteLabels(flags: number): string {
  const labels: string[] = [];
  if ((flags & 0x01) !== 0) {
    labels.push('state-pending');
  }
  if ((flags & 0x02) !== 0) {
    labels.push('protected');
  }
  if ((flags & 0x04) !== 0) {
    labels.push('audio-recent');
  }
  if ((flags & 0x08) !== 0) {
    labels.push('route-primed');
  }
  if ((flags & 0x10) !== 0) {
    labels.push('usb-speaker');
  }
  if ((flags & 0x20) !== 0) {
    labels.push('classic-active');
  }
  if ((flags & 0x40) !== 0) {
    labels.push('send-audio');
  }
  if ((flags & 0x80) !== 0) {
    labels.push('send-output');
  }
  return labels.length === 0 ? '-' : labels.join(',');
}

function outputTraceTransformLabels(flags: number): string {
  const labels: string[] = [];
  if ((flags & 0x01) !== 0) {
    labels.push('strip-zero-rumble');
  }
  if ((flags & 0x02) !== 0) {
    labels.push('split-state');
  }
  if ((flags & 0x04) !== 0) {
    labels.push('protected');
  }
  if ((flags & 0x08) !== 0) {
    labels.push('classic-rumble');
  }
  if ((flags & 0x10) !== 0) {
    labels.push('feedback-state');
  }
  if ((flags & 0x20) !== 0) {
    labels.push('state');
  }
  return labels.length === 0 ? '-' : labels.join(',');
}

function feedbackTraceDetailFields(event: FeedbackTraceEventPayload): string[] {
  const fields = [`detail=${event.detail0}/${event.detail1}/${event.detail2}/${event.detail3}`];
  if (![2, 3, 4, 5, 8, 9].includes(event.stage)) {
    return fields;
  }

  fields.push(`q=C${event.detail0}/A${event.detail1}`);
  fields.push(`route=${outputTraceRouteLabels(event.detail2)}`);
  if (event.stage === 3 || event.stage === 5) {
    fields.push(`xf=${outputTraceTransformLabels(event.detail3)}`);
  } else if (event.stage === 4 || event.stage === 9) {
    fields.push(`age=${event.detail3}ms`);
  }
  return fields;
}

export function formatFeedbackTraceEvent(event: FeedbackTraceEventPayload): string {
  return [
    `#${event.sequence}`,
    `t=${event.timeMs}ms`,
    feedbackTraceStageLabel(event.stage),
    `report=${hexByte(event.reportId)}`,
    `len=${limitedByte(event.length)}`,
    `seq=${hexByte(event.sequenceTag)}`,
    `flags=${hexByte(event.flag0)}/${hexByte(event.flag1)}/${hexByte(event.flag2)}`,
    `motors=R${hexByte(event.motorRight)} L${hexByte(event.motorLeft)}`,
    `haptic=peak${event.hapticPeak} mean${event.hapticMean} nz${event.hapticNonZero}`,
    `decision=${outputDecisionLabel(event.decision)}`,
    ...feedbackTraceDetailFields(event)
  ].join(' ');
}
