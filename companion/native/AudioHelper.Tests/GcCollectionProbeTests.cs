using System;
using Xunit;

namespace AudioHelper.Tests;

[Collection("NoParallelGc")]
public class GcCollectionProbeTests
{
    [Fact]
    public void GcSessionMonitor_ActiveAudioHotLoop_HasZeroGen0Gen1Gen2Collections()
    {
        var pool = new ExactFramePool(frameBytes: 42, initialCapacity: 16);
        Span<float> stereoBlock = stackalloc float[1024];

        for (var i = 0; i < stereoBlock.Length; i++)
        {
            stereoBlock[i] = MathF.Sin(i * 0.05f) * 0.25f;
        }

        // Warmup before starting session measurement
        for (var i = 0; i < 64; i++)
        {
            var f = pool.Rent();
            pool.Return(f);
            var pcm = HotPathBytePool.RentZeroed(512);
            HotPathBytePool.Return(pcm);
        }

        var monitor = new GcSessionMonitor();
        monitor.BeginSession();

        var threadAllocatedBefore = GC.GetAllocatedBytesForCurrentThread();
        for (var i = 0; i < 2_000; i++)
        {
            var frame = pool.Rent();
            frame[0] = (byte)(i & 0xFF);
            pool.Return(frame);
            var pcm = HotPathBytePool.RentZeroed(512);
            HotPathBytePool.Return(pcm);
            _ = monitor.SampleDelta();
        }
        var threadAllocatedAfter = GC.GetAllocatedBytesForCurrentThread();

        var delta = monitor.SampleDelta();
        Assert.True(delta.IsZeroCollection, $"Unexpected GC collections: Gen0={delta.Gen0Delta}, Gen1={delta.Gen1Delta}, Gen2={delta.Gen2Delta}");
        Assert.Equal(0, threadAllocatedAfter - threadAllocatedBefore);
    }
}
