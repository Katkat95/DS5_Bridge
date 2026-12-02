using System.Buffers;

internal sealed class ExactFramePool
{
    private readonly object gate = new();
    private readonly byte[][] items;
    private int count;
    private readonly int frameBytes;

    public ExactFramePool(int frameBytes, int initialCapacity)
    {
        this.frameBytes = frameBytes;
        items = new byte[initialCapacity][];
        for (var i = 0; i < initialCapacity; i++)
        {
            items[i] = new byte[frameBytes];
        }
        count = initialCapacity;
    }

    public byte[] Rent()
    {
        lock (gate)
        {
            if (count > 0)
            {
                var buffer = items[--count];
                items[count] = null!;
                return buffer;
            }
        }
        return new byte[frameBytes];
    }

    public void Return(byte[]? buffer)
    {
        if (buffer is null || buffer.Length != frameBytes)
        {
            return;
        }
        lock (gate)
        {
            if (count < items.Length)
            {
                items[count++] = buffer;
            }
        }
    }
}

internal static class HotPathBytePool
{
    public static byte[] RentZeroed(int minimumLength)
    {
        var buffer = ArrayPool<byte>.Shared.Rent(minimumLength);
        Array.Clear(buffer, 0, minimumLength);
        return buffer;
    }

    public static void Return(byte[]? buffer)
    {
        if (buffer is not null)
        {
            ArrayPool<byte>.Shared.Return(buffer, clearArray: false);
        }
    }
}
