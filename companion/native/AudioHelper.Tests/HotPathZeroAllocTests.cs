using System;
using NAudio.CoreAudioApi;
using NAudio.Wave;
using Xunit;

namespace AudioHelper.Tests;

public class HotPathZeroAllocTests
{
    [Fact]
    public void PcmCaptureChunk_IsValueType()
    {
        Assert.True(typeof(PcmCaptureChunk).IsValueType);
    }

    [Fact]
    public void ExactFramePool_SteadyState_ProducesZeroGcCollections()
    {
        var pool = new ExactFramePool(frameBytes: 42, initialCapacity: 8);
        // Warm up
        for (var i = 0; i < 16; i++)
        {
            var b = pool.Rent();
            pool.Return(b);
        }

        var allocatedBefore = GC.GetAllocatedBytesForCurrentThread();

        for (var i = 0; i < 10_000; i++)
        {
            var frame = pool.Rent();
            if (frame.Length != 42)
            {
                throw new InvalidOperationException("Unexpected frame length.");
            }
            frame[0] = (byte)(i & 0xFF);
            pool.Return(frame);
        }

        var allocatedAfter = GC.GetAllocatedBytesForCurrentThread();
        Assert.Equal(0, allocatedAfter - allocatedBefore);
    }

    [Fact]
    public void PooledPcmChunk_RentZeroedAndReturn_WorksAndClears()
    {
        var format = WaveFormat.CreateIeeeFloatWaveFormat(48000, 2);
        var buf = HotPathBytePool.RentZeroed(256);
        for (var i = 0; i < 256; i++)
        {
            Assert.Equal(0, buf[i]);
        }

        var chunk = new PcmCaptureChunk(buf, 256, format, 32, AudioClientBufferFlags.Silent, IsPooled: true);
        chunk.Return();
    }
}
