using System;
using System.Collections.Generic;
using System.Threading;

internal sealed class LockFreeSpscQueue<T> : IDisposable
{
    private readonly T[] buffer;
    private readonly int mask;
    private readonly AutoResetEvent itemAvailable = new(false);
    private int head;
    private int tail;
    private volatile bool addingCompleted;
    private int disposed;

    public LockFreeSpscQueue(int capacity)
    {
        if (capacity < 2)
        {
            capacity = 2;
        }
        var pow2 = 1;
        while (pow2 < capacity)
        {
            pow2 <<= 1;
        }
        buffer = new T[pow2];
        mask = pow2 - 1;
    }

    public int Capacity => buffer.Length - 1;

    public int Count
    {
        get
        {
            var t = Volatile.Read(ref tail);
            var h = Volatile.Read(ref head);
            return (t - h) & mask;
        }
    }

    public bool IsAddingCompleted => addingCompleted;

    public bool IsCompleted => addingCompleted && Count == 0;

    public void CompleteAdding()
    {
        addingCompleted = true;
        if (Volatile.Read(ref disposed) == 0)
        {
            try
            {
                itemAvailable.Set();
            }
            catch (ObjectDisposedException)
            {
            }
        }
    }

    public bool TryAdd(T item)
    {
        if (addingCompleted)
        {
            return false;
        }

        var currentTail = Volatile.Read(ref tail);
        var nextTail = (currentTail + 1) & mask;
        if (nextTail == Volatile.Read(ref head))
        {
            return false;
        }

        buffer[currentTail] = item;
        Volatile.Write(ref tail, nextTail);

        if (Volatile.Read(ref disposed) == 0)
        {
            try
            {
                itemAvailable.Set();
            }
            catch (ObjectDisposedException)
            {
            }
        }
        return true;
    }

    public bool TryTake(out T item)
    {
        var currentHead = Volatile.Read(ref head);
        if (currentHead == Volatile.Read(ref tail))
        {
            item = default!;
            return false;
        }

        item = buffer[currentHead];
        buffer[currentHead] = default!;
        Volatile.Write(ref head, (currentHead + 1) & mask);
        return true;
    }

    public bool TryTake(out T item, int timeoutMilliseconds)
    {
        if (TryTake(out item))
        {
            return true;
        }
        if (IsCompleted || timeoutMilliseconds <= 0)
        {
            return false;
        }
        if (Volatile.Read(ref disposed) != 0)
        {
            return false;
        }

        try
        {
            _ = itemAvailable.WaitOne(timeoutMilliseconds);
        }
        catch (ObjectDisposedException)
        {
            return false;
        }
        return TryTake(out item);
    }

    public IEnumerable<T> GetConsumingEnumerable()
    {
        while (!IsCompleted)
        {
            if (TryTake(out var item, 50))
            {
                yield return item;
            }
        }
    }

    public void Dispose()
    {
        if (Interlocked.Exchange(ref disposed, 1) == 0)
        {
            addingCompleted = true;
            itemAvailable.Dispose();
        }
    }
}
