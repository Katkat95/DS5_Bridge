using System;

internal readonly record struct GcCollectionSnapshot(
    int Gen0,
    int Gen1,
    int Gen2,
    long TotalAllocatedBytes)
{
    public static GcCollectionSnapshot Capture()
    {
        return new GcCollectionSnapshot(
            GC.CollectionCount(0),
            GC.CollectionCount(1),
            GC.CollectionCount(2),
            GC.GetTotalAllocatedBytes(precise: false));
    }
}

internal readonly record struct GcSessionDelta(
    int Gen0Delta,
    int Gen1Delta,
    int Gen2Delta,
    long AllocatedBytesDelta)
{
    public bool IsZeroCollection => Gen0Delta == 0 && Gen1Delta == 0 && Gen2Delta == 0;
}

internal struct GcSessionMonitor
{
    private GcCollectionSnapshot baseline;
    private bool started;

    public void BeginSession()
    {
        baseline = GcCollectionSnapshot.Capture();
        started = true;
    }

    public readonly GcSessionDelta SampleDelta()
    {
        if (!started)
        {
            return default;
        }

        var current = GcCollectionSnapshot.Capture();
        return new GcSessionDelta(
            current.Gen0 - baseline.Gen0,
            current.Gen1 - baseline.Gen1,
            current.Gen2 - baseline.Gen2,
            Math.Max(0L, current.TotalAllocatedBytes - baseline.TotalAllocatedBytes));
    }
}
