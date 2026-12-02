using Xunit;

namespace AudioHelper.Tests;

public class HelperSingleInstanceGuardTests
{
    [Fact]
    public void BuildMutexName_ScopesByRoleAndTargetDeterministically()
    {
        var a1 = HelperSingleInstanceGuard.BuildMutexName("Haptics-Only", "{1111-AAAA}", null);
        var a2 = HelperSingleInstanceGuard.BuildMutexName("haptics-only", " {1111-aaaa} ", null);
        var b = HelperSingleInstanceGuard.BuildMutexName("audio-bridge", "{1111-aaaa}", null);
        var c = HelperSingleInstanceGuard.BuildMutexName("haptics-only", "{2222-BBBB}", null);

        Assert.StartsWith(@"Local\DS5Bridge.AudioHelper.haptics-only.", a1);
        Assert.Equal(a1, a2);
        Assert.NotEqual(a1, b);
        Assert.NotEqual(a1, c);
    }

    [Fact]
    public void TryAcquire_BlocksConcurrentSameScopeAndReleasesOnDispose()
    {
        var role = $"test-role-{Guid.NewGuid():N}";
        var target = "{test-container-1}";

        Assert.True(HelperSingleInstanceGuard.TryAcquire(role, target, null, out var first));
        Assert.NotNull(first);

        // Second concurrent acquire for same role & target must fail.
        Assert.False(HelperSingleInstanceGuard.TryAcquire(role, target, null, out var second));
        Assert.Null(second);

        // Different role on same target succeeds.
        Assert.True(HelperSingleInstanceGuard.TryAcquire($"{role}-other", target, null, out var otherRole));
        Assert.NotNull(otherRole);
        otherRole!.Dispose();

        // After disposing first guard, same role & target can be acquired again.
        first!.Dispose();
        Assert.True(HelperSingleInstanceGuard.TryAcquire(role, target, null, out var reacquired));
        Assert.NotNull(reacquired);
        reacquired!.Dispose();
    }
}
