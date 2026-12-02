param(
    [switch]$DryRun,
    [int]$MaxTasks = 3,
    [string]$AgentCmd = ""
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

$env:PATH = "e:\pico\arm-toolchain\bin;$RepoRoot\build_local\_deps\picotool;$env:PATH"

$ArgsList = @(
    (Join-Path $PSScriptRoot "autonomous_alpha_runner.py"),
    "--repo-root", $RepoRoot,
    "--max-tasks", $MaxTasks.ToString()
)

if ($DryRun) {
    $ArgsList += "--dry-run"
}
if (-not [string]::IsNullOrWhiteSpace($AgentCmd)) {
    $ArgsList += @("--agent-cmd", $AgentCmd)
}

python @ArgsList
exit $LASTEXITCODE
