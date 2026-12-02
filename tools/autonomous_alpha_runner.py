#!/usr/bin/env python3
"""Offline-only autonomous Alpha/Beta batch runner for DS5_Bridge (Zero Big Bang)."""

from __future__ import annotations

import argparse
import datetime as dt
import os
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

TASK_PATTERN = re.compile(
    r"^- `\[(?P<status>[ ~VE])\]` \*\*(?P<id>\d{3})\*\* "
    r"`\[(?P<agent>FW|RADIO|AUDIO|COMP)\]\[(?P<milestone>[^\]]+)\]` "
    r"(?P<desc>.+)$"
)

AGENT_ROLE_MAP = {
    "FW": "FW-Silicon-AntiBrick",
    "RADIO": "Radio-HID-Transport",
    "AUDIO": "Audio-DSP-VCM",
    "COMP": "Companion-Catalog-Guard",
}

# Tasks explicitly gated on physical hardware verification (BOOTSEL / SWD / bench / real controller).
HARDWARE_GATED_IDS = {
    "003",  # BOOTSEL/SWD target verification
    "050",  # Physical PC S3 / Modern Standby USB wake verification
    "058",  # Requires verification on physical DualSense / DualSense Edge revisions
    "095",  # Requires verification on physical DualSense / DualSense Edge revisions
    "169",  # Real hardware bench anti-cheat compliance audit
}
HARDWARE_KEYWORDS_RE = re.compile(
    r"(SWD|BOOTSEL|cible réelle|sur cible|banc physique|banc matériel|banc réel|"
    r"mesure physique|oscilloscope|sonde (?:de )?courant|latence USB/BT réelle|"
    r"haut-parleur/VCM physique|VCM physique|campagne d'endurance|Modern Standby|"
    r"révisions DualSense/Edge|Vanguard|Easy Anti-Cheat|BattlEye|Ricochet)",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class RoadmapTask:
    task_id: str
    agent_code: str
    agent_role: str
    milestone: str
    description: str
    line_index: int


def parse_eligible_tasks(
    roadmap_path: Path, phase: str = "Alpha"
) -> tuple[list[RoadmapTask], list[tuple[RoadmapTask, str]]]:
    lines = roadmap_path.read_text(encoding="utf-8").splitlines()
    eligible: list[RoadmapTask] = []
    skipped: list[tuple[RoadmapTask, str]] = []
    normalized_phase = phase.strip().capitalize()

    for idx, line in enumerate(lines):
        match = TASK_PATTERN.match(line.strip())
        if not match:
            continue
        if match.group("status") != " ":
            continue
        milestone = match.group("milestone")
        if normalized_phase not in milestone:
            continue

        task_id = match.group("id")
        agent_code = match.group("agent")
        desc = match.group("desc")
        task = RoadmapTask(
            task_id=task_id,
            agent_code=agent_code,
            agent_role=AGENT_ROLE_MAP[agent_code],
            milestone=milestone,
            description=desc,
            line_index=idx,
        )

        if task_id in HARDWARE_GATED_IDS:
            skipped.append((task, "hardware-gated task ID (requires physical target/controller/bench verification)"))
            continue
        hw_match = HARDWARE_KEYWORDS_RE.search(desc)
        if hw_match:
            skipped.append((task, f"matches hardware/target keyword '{hw_match.group(0)}'"))
            continue

        eligible.append(task)

    return eligible, skipped


def parse_eligible_alpha_tasks(roadmap_path: Path) -> tuple[list[RoadmapTask], list[tuple[RoadmapTask, str]]]:
    """Backwards-compatible alias for Alpha task parsing."""
    return parse_eligible_tasks(roadmap_path, phase="Alpha")


def build_task_prompt(task: RoadmapTask, retry_error: str | None = None) -> str:
    base = (
        f"Agis en tant que `{task.agent_role}` sous la supervision du `Lead-Integrator` "
        f"sur le dépôt `Katkat95/DS5_Bridge`, en appliquant strictement `@AGENTS.md` et `@ROADMAP_v1.2.0.md`.\n\n"
        f"RÈGLE ZÉRO BIG BANG — CHANTIER {task.task_id} UNIQUEMENT :\n"
        f"- Périmètre strictement limité au chantier **{task.task_id}** (`[{task.agent_code}][{task.milestone}]`) : "
        f"{task.description}\n"
        f"- Interdiction absolue de modifier d'autres chantiers, d'exécuter `git push`, ou de solliciter du matériel Pico/RP2350 (garde le matériel débranché).\n"
        f"- Ne modifie pas `ROADMAP_v1.2.0.md` ni `AUTONOMOUS_LOG.md` (gérés par l'orchestrateur).\n"
        f"- Fournis une implémentation atomique et vérifiable hors ligne (compilation + tests unitaires hôte).\n"
    )
    if retry_error:
        base += (
            "\nCORRECTION CIBLÉE REQUISE (TENTATIVE 2/2) :\n"
            "La vérification précédente a échoué avec la sortie suivante. Corrige uniquement cette erreur :\n"
            f"```\n{retry_error[-3000:]}\n```\n"
        )
    return base


def append_log(log_path: Path, message: str) -> None:
    timestamp = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with log_path.open("a", encoding="utf-8") as handle:
        handle.write(f"- [{timestamp}] {message}\n")


def run_cmd(cmd: list[str] | str, cwd: Path, env: dict[str, str], shell: bool = False) -> tuple[int, str]:
    proc = subprocess.run(
        cmd,
        cwd=str(cwd),
        env=env,
        shell=shell,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    return proc.returncode, proc.stdout


def build_verification_env(repo_root: Path) -> dict[str, str]:
    env = os.environ.copy()
    extra_paths = [
        str(repo_root.parent / "arm-toolchain" / "bin"),
        str(repo_root / "build_local" / "_deps" / "picotool"),
    ]
    dotnet_root = repo_root.parent / "dotnet"
    if dotnet_root.exists() and "DOTNET_ROOT" not in env:
        env["DOTNET_ROOT"] = str(dotnet_root)
        extra_paths.append(str(dotnet_root))
    env["PATH"] = os.pathsep.join(extra_paths + [env.get("PATH", "")])
    return env


def run_offline_verification(repo_root: Path, env: dict[str, str], phase: str = "Alpha") -> tuple[bool, str]:
    checks: list[tuple[str, list[str] | str, bool, Path]] = [
        ("Build 4MB (pico2_w)", ["cmake", "--build", "build_local", "--target", "ds5-bridge"], False, repo_root),
        ("Build 16MB (waveshare_rp2350b_plus_w)", ["cmake", "--build", "build/waveshare", "--target", "ds5-bridge"], False, repo_root),
    ]

    vcvars = r"C:\Program Files\Microsoft Visual Studio\18\Community\VC\Auxiliary\Build\vcvars64.bat"
    if os.name == "nt" and Path(vcvars).exists():
        checks.append((
            "Host unit tests (ctest)",
            f'cmd /c "\"{vcvars}\" > nul && cmake --build build-firmware-tests && ctest --test-dir build-firmware-tests --output-on-failure"',
            True,
            repo_root,
        ))
    else:
        checks.append(("Host unit tests (ctest)", ["ctest", "--test-dir", "build-firmware-tests", "--output-on-failure"], False, repo_root))

    if phase.strip().capitalize() == "Beta":
        companion_dir = repo_root / "companion"
        npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
        checks.extend([
            ("Companion typecheck", [npm_cmd, "run", "typecheck"], False, companion_dir),
            ("Companion vitest", [npm_cmd, "run", "test:companion"], False, companion_dir),
            (".NET AudioHelper tests", [npm_cmd, "run", "test:native"], False, companion_dir),
        ])

    combined_output: list[str] = []
    for label, cmd, use_shell, workdir in checks:
        rc, out = run_cmd(cmd, workdir, env, shell=use_shell)
        combined_output.append(f"=== {label} (rc={rc}) ===\n{out}")
        if rc != 0:
            return False, "\n".join(combined_output)

    rc_git, out_git = run_cmd(["git", "status", "--porcelain"], repo_root, env)
    if rc_git != 0:
        return False, f"git status failed:\n{out_git}"
    dirty_lines = [
        ln for ln in out_git.splitlines()
        if ln.strip() and not ln.strip().endswith("AUTONOMOUS_LOG.md")
    ]
    if not dirty_lines:
        return False, "No modified files detected after agent run; refusing empty commit."

    return True, "\n".join(combined_output)


def mark_task_verified(roadmap_path: Path, task_id: str) -> None:
    content = roadmap_path.read_text(encoding="utf-8")
    updated, count = re.subn(
        rf"^(- `)\[ \](` \*\*{re.escape(task_id)}\*\* )",
        r"\1[V]\2",
        content,
        count=1,
        flags=re.MULTILINE,
    )
    if count != 1:
        raise RuntimeError(f"Failed to mark task {task_id} as [V] in {roadmap_path}")
    roadmap_path.write_text(updated, encoding="utf-8")


def git_rollback(repo_root: Path, env: dict[str, str]) -> None:
    run_cmd(["git", "reset", "--hard", "HEAD"], repo_root, env)
    run_cmd(["git", "clean", "-fd", "--exclude=AUTONOMOUS_LOG.md"], repo_root, env)


def invoke_agent(agent_cmd_template: str, prompt: str, task: RoadmapTask, repo_root: Path, env: dict[str, str]) -> tuple[int, str]:
    with tempfile.NamedTemporaryFile("w", suffix=".txt", encoding="utf-8", delete=False) as tf:
        tf.write(prompt)
        prompt_file = tf.name
    try:
        formatted_cmd = agent_cmd_template.format(
            prompt_file=prompt_file,
            task_id=task.task_id,
            agent_role=task.agent_role,
        )
        return run_cmd(formatted_cmd, repo_root, env, shell=True)
    finally:
        Path(prompt_file).unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Offline autonomous Alpha/Beta runner for DS5_Bridge.")
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument(
        "--phase",
        type=str,
        choices=["Alpha", "Beta", "alpha", "beta"],
        default="Alpha",
        help="Roadmap milestone phase to process (Alpha or Beta, default: Alpha).",
    )
    parser.add_argument("--max-tasks", type=int, default=3, help="Maximum tasks to process per batch (default: 3).")
    parser.add_argument("--agent-cmd", type=str, default="", help="Non-interactive agent CLI command template (supports {prompt_file}, {task_id}, {agent_role}).")
    parser.add_argument("--dry-run", action="store_true", help="List eligible offline tasks and generated prompts without modifying files.")
    args = parser.parse_args()

    phase = args.phase.strip().capitalize()
    phase_slug = phase.lower()
    repo_root: Path = args.repo_root.resolve()
    roadmap_path = repo_root / "ROADMAP_v1.2.0.md"
    log_path = repo_root / "AUTONOMOUS_LOG.md"
    env = build_verification_env(repo_root)

    if not roadmap_path.exists():
        print(f"ERROR: Missing {roadmap_path}", file=sys.stderr)
        return 1

    eligible, skipped = parse_eligible_tasks(roadmap_path, phase=phase)
    selected = eligible[: max(0, args.max_tasks)]

    print(f"Eligible offline [{phase}] tasks: {len(eligible)} (batch limit: {args.max_tasks})")
    display_tasks = eligible if args.dry_run else selected
    selected_ids = {t.task_id for t in selected}
    for task in display_tasks:
        tag = "[QUEUE]" if task.task_id in selected_ids else "[ELIGIBLE]"
        print(f"  {tag:10s} {task.task_id} | {task.agent_role} | {task.description}")
    if skipped:
        print(f"Filtered out (hardware/target required): {len(skipped)}")
        for task, reason in skipped:
            print(f"  [SKIP]     {task.task_id} | {task.agent_role} | {reason}")

    if args.dry_run:
        if selected:
            print("\n--- Sample prompt for next task ---")
            print(build_task_prompt(selected[0]))
        return 0

    if not args.agent_cmd:
        print("ERROR: --agent-cmd is required outside --dry-run mode.", file=sys.stderr)
        return 2

    if not log_path.exists():
        log_path.write_text(f"# AUTONOMOUS_LOG.md — Journal d'exécution autonome\n\n", encoding="utf-8")

    for task in selected:
        append_log(log_path, f"START [{phase}] task {task.task_id} ({task.agent_role})")
        success = False
        last_error = ""

        for attempt in (1, 2):
            prompt = build_task_prompt(task, retry_error=last_error if attempt == 2 else None)
            rc_agent, out_agent = invoke_agent(args.agent_cmd, prompt, task, repo_root, env)
            if rc_agent != 0:
                last_error = f"Agent CLI exited with {rc_agent}:\n{out_agent}"
                continue

            ok_verify, verify_out = run_offline_verification(repo_root, env, phase=phase)
            if ok_verify:
                success = True
                break
            last_error = verify_out

        if not success:
            git_rollback(repo_root, env)
            append_log(log_path, f"FAIL & ROLLBACK [{phase}] task {task.task_id}: {last_error.splitlines()[-1] if last_error else 'unknown error'}")
            print(f"Task {task.task_id} FAILED. Full rollback executed; see AUTONOMOUS_LOG.md.", file=sys.stderr)
            return 1

        mark_task_verified(roadmap_path, task.task_id)
        run_cmd(["git", "add", "-A", "--", ".", ":!AUTONOMOUS_LOG.md"], repo_root, env)
        commit_msg = f"feat({phase_slug}): complete task {task.task_id}"
        rc_commit, out_commit = run_cmd(
            ["git", "commit", "-m", commit_msg],
            repo_root,
            env,
        )
        if rc_commit != 0:
            git_rollback(repo_root, env)
            append_log(log_path, f"COMMIT FAIL & ROLLBACK [{phase}] task {task.task_id}: {out_commit}")
            return 1

        append_log(log_path, f"PASS & COMMIT [{phase}] task {task.task_id} -> {commit_msg}")
        print(f"Task {task.task_id} PASSED and committed locally.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
