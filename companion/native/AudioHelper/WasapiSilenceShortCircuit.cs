using System;
using NAudio.CoreAudioApi;

internal struct WasapiSilenceShortCircuit
{
    private bool inSilence;
    private long shortCircuitedPackets;
    private long shortCircuitedFrames;

    public readonly bool IsInSilence => inSilence;
    public readonly long ShortCircuitedPackets => shortCircuitedPackets;
    public readonly long ShortCircuitedFrames => shortCircuitedFrames;

    public bool TryShortCircuit(AudioClientBufferFlags flags, int frameCount, Action? onEnterSilence = null)
    {
        if ((flags & AudioClientBufferFlags.Silent) == AudioClientBufferFlags.Silent)
        {
            if (!inSilence)
            {
                inSilence = true;
                onEnterSilence?.Invoke();
            }

            shortCircuitedPackets++;
            if (frameCount > 0)
            {
                shortCircuitedFrames += frameCount;
            }
            return true;
        }

        inSilence = false;
        return false;
    }

    public void Reset()
    {
        inSilence = false;
        shortCircuitedPackets = 0;
        shortCircuitedFrames = 0;
    }
}
