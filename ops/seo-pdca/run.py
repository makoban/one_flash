"""Run one OnePage-Flash PDCA cycle on the nominated operations Mac."""

import datetime as dt
import fcntl
import json
import os
import shutil
import signal
import subprocess
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

TOOLS = Path(__file__).resolve().parent
REPO = TOOLS.parent.parent
STATE = REPO.parent / "oneflash-seo-pdca-state"
VAULT = Path.home() / "dev/ai-knowledge/bin/with-secrets"
PROFILE = "render/onepage-flash-sg"
TZ = ZoneInfo("Asia/Tokyo")
SCHEMA = {
    "type": "object",
    "properties": {field: {"type": "string"} for field in ("action", "next", "evidence")},
    "required": ["action", "next", "evidence"],
    "additionalProperties": False,
}


def collect(metrics, run_dir, now):
    names = "GOOGLE_GSC_CLIENT_ID,GOOGLE_GSC_CLIENT_SECRET,GOOGLE_GSC_REFRESH_TOKEN"
    cmd = [str(VAULT), "-p", PROFILE, "--only", names, "--", "/opt/homebrew/bin/node", str(TOOLS / "collect.mjs")]
    # Reuse the external database credential used by the original mini job.
    legacy_credential = Path.home() / ".codex" / "secrets" / "oneflash-database-url"
    collector_env = {**os.environ, "ONEFLASH_TRAFFIC_CREDENTIAL_FILE": str(legacy_credential)}
    with metrics.open("w") as output, (run_dir / "collect.log").open("w") as log:
        check = subprocess.run(cmd, stdout=output, stderr=log, env=collector_env, timeout=65, check=False)
    if check.returncode:
        yesterday = (now.date() - dt.timedelta(days=1)).isoformat()
        metrics.write_text(json.dumps({"reportDate": now.date().isoformat(), "trafficDate": yesterday}))


def examine(metrics, decision, run_dir):
    schema = run_dir / "schema.json"
    schema.write_text(json.dumps(SCHEMA))
    prompt = (
        f"集計ファイルは {metrics} です。前回の判断は存在する場合 {STATE / 'latest-decision.json'} です。\n"
        f"Git作業の起点は {REPO} です。導入初回は公開直後の基準値を記録してください。\n"
        + (TOOLS / "prompt.md").read_text(encoding="utf-8")
    )
    (run_dir / "prompt.md").write_text(prompt, encoding="utf-8")
    args = [
        "codex", "--ask-for-approval", "never", "--sandbox", "danger-full-access",
        "--cd", str(REPO), "exec", "--color", "never", "--output-schema", str(schema),
        "--output-last-message", str(decision), "-",
    ]
    with (run_dir / "prompt.md").open() as request, (run_dir / "codex.log").open("w") as log:
        with subprocess.Popen(args, stdin=request, stdout=log, stderr=log, start_new_session=True) as agent:
            try:
                status = agent.wait(timeout=1500)
            except subprocess.TimeoutExpired:
                os.killpg(agent.pid, signal.SIGTERM)
                try:
                    status = agent.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    os.killpg(agent.pid, signal.SIGKILL)
                    status = agent.wait()
            if status == 0 and decision.is_file():
                shutil.copyfile(decision, STATE / "latest-decision.json")
            else:
                log.write(f"\nCodex evaluation exited with status {status}.\n")


def main():
    os.umask(0o077)
    os.environ["PATH"] = ":".join([str(Path.home() / ".local/bin"), "/opt/homebrew/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"])
    os.environ["TZ"] = "Asia/Tokyo"
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    check_only = sys.argv[1:] == ["--check"]
    with (STATE / "job.lock").open("a+") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return 75
        now = dt.datetime.now(TZ)
        receipt = STATE / "outbox" / f"{now.date().isoformat()}-receipt.json"
        if receipt.is_file() and not check_only:
            return 0
        run_dir = STATE / "runs" / now.strftime("%Y%m%d-%H%M%S-%f")
        run_dir.mkdir(parents=True)
        metrics = run_dir / "metrics.json"
        decision = run_dir / "decision.json"
        try:
            collect(metrics, run_dir, now)
        except subprocess.TimeoutExpired:
            yesterday = (now.date() - dt.timedelta(days=1)).isoformat()
            metrics.write_text(json.dumps({"reportDate": now.date().isoformat(), "trafficDate": yesterday}))
        if not check_only:
            try:
                examine(metrics, decision, run_dir)
            except OSError:
                (run_dir / "agent-unavailable").touch()

        report = [sys.executable, str(TOOLS / "report.py"), str(metrics), str(decision), str(STATE / "outbox")]
        if not check_only:
            report = [str(VAULT), "-p", PROFILE, "--only", "RESEND_API_KEY", "--", *report, "--send"]
        with (run_dir / "mail.log").open("w") as log:
            status = subprocess.run(report, stdout=log, stderr=log, check=False).returncode
        sys.stdout.write(str(run_dir) + "\n")
        return status


if __name__ == "__main__":
    sys.exit(main())
