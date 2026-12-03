using DS5Bridge.AudioHelper;
using NAudio.CoreAudioApi;
using Xunit;

namespace AudioHelper.Tests;

public class HapticsDspDiscontinuityTests
{
    [Fact]
    public void ResetIfDiscontinuous_ResetsFilterStatesOnDataDiscontinuityFlag()
    {
        var pipeline = new HapticsDspPipeline();

        // Prime IIR filter state with a DC/step signal
        float[] prime = [0.6f, -0.6f, 0.6f, -0.6f, 0.6f, -0.6f];
        pipeline.ProcessStereoInPlace(prime);

        Assert.False(pipeline.ResetIfDiscontinuous(AudioClientBufferFlags.None));
        Assert.Equal(0, pipeline.DiscontinuityResetCount);

        // Now signal DATA_DISCONTINUITY (including combined flags)
        bool reset = pipeline.ResetIfDiscontinuous(
            AudioClientBufferFlags.DataDiscontinuity | AudioClientBufferFlags.TimestampError);

        Assert.True(reset);
        Assert.Equal(1, pipeline.DiscontinuityResetCount);

        // After reset, processing a fresh step should match a brand-new pipeline
        var fresh = new HapticsDspPipeline();
        float[] afterReset = [0.4f, -0.4f];
        float[] fromFresh = [0.4f, -0.4f];

        pipeline.ProcessStereoInPlace(afterReset);
        fresh.ProcessStereoInPlace(fromFresh);

        Assert.Equal(fromFresh[0], afterReset[0]);
        Assert.Equal(fromFresh[1], afterReset[1]);
    }
}
