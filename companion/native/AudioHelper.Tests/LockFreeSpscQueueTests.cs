using System;
using System.Threading;
using System.Threading.Tasks;
using Xunit;

namespace AudioHelper.Tests;

public class LockFreeSpscQueueTests
{
    [Fact]
    public void TryAddAndTryTake_PreserveFifoOrderAndBounds()
    {
        using var queue = new LockFreeSpscQueue<int>(capacity: 4);
        Assert.True(queue.TryAdd(10));
        Assert.True(queue.TryAdd(20));
        Assert.True(queue.TryAdd(30));
        Assert.Equal(3, queue.Count);

        Assert.True(queue.TryTake(out var a));
        Assert.True(queue.TryTake(out var b));
        Assert.True(queue.TryTake(out var c));
        Assert.Equal((10, 20, 30), (a, b, c));
        Assert.False(queue.TryTake(out _));
    }

    [Fact]
    public void CompleteAdding_DrainsRemainingItemsThenMarksCompleted()
    {
        using var queue = new LockFreeSpscQueue<int>(capacity: 8);
        Assert.True(queue.TryAdd(1));
        Assert.True(queue.TryAdd(2));
        queue.CompleteAdding();

        Assert.False(queue.TryAdd(3));
        Assert.False(queue.IsCompleted);

        var drained = 0;
        foreach (var item in queue.GetConsumingEnumerable())
        {
            drained += item;
        }
        Assert.Equal(3, drained);
        Assert.True(queue.IsCompleted);
    }

    [Fact]
    public async Task ConcurrentProducerConsumer_TransfersAllItemsWithoutLocks()
    {
        using var queue = new LockFreeSpscQueue<int>(capacity: 64);
        const int total = 10_000;
        long sum = 0;

        var consumer = Task.Run(() =>
        {
            foreach (var item in queue.GetConsumingEnumerable())
            {
                sum += item;
            }
        });

        for (var i = 1; i <= total; i++)
        {
            while (!queue.TryAdd(i))
            {
                Thread.SpinWait(10);
            }
        }
        queue.CompleteAdding();
        await consumer.WaitAsync(TimeSpan.FromSeconds(5));

        Assert.Equal((long)total * (total + 1) / 2, sum);
    }
}
