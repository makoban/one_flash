"""Render the daily report and submit it through the authorized Resend sender."""

import argparse
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path

ADDRESS = "makotobanno@bantex.jp"


def atomic_json(path, value):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False) + "\n", encoding="utf-8")
    temporary.replace(path)


def brief(value, fallback):
    if isinstance(value, str):
        line = " ".join(value.split())
        if 0 < len(line) <= 100 and not re.match(r"^(>|#+|[-*] )", line):
            return line
    return fallback


def make_report(metrics, decision, signature):
    traffic = metrics.get("traffic")
    lines = []
    if traffic:
        y = traffic["periods"]["yesterday"]
        seven = traffic["periods"]["last7"]
        previous = traffic["periods"]["previous7"]
        lines.append(f'{metrics["trafficDate"]}の流入は{y["visits"]}訪問（{y["pv"]}PV）。CTA {y["cta"]}、入力開始 {y["form"]}、プレビュー完了 {y["previews"]}、決済開始 {y["checkout"]}、購入 {y["purchases"]}。')
        sources = "・".join(f'{row["source"]}{row["visits"]}' for row in traffic["sourcesLast7"][:4])
        lines.append(f'直近7日は{seven["visits"]}訪問（前の7日 {previous["visits"]}）、購入 {seven["purchases"]}。' + (f' 流入元の上位は{sources}。' if sources else ""))
    else:
        lines.append(f'{metrics["trafficDate"]}の流入・購入は計測元から取得できませんでした。')
    search = metrics.get("search")
    if search:
        cur, prev = search["current"], search["previous"]
        lines.append(f'Google検索（{search["startDate"][5:]}〜{search["endDate"][5:]}）は表示 {cur["impressions"]}・クリック {cur["clicks"]}。前の7日は表示 {prev["impressions"]}・クリック {prev["clicks"]}。')
    else:
        lines.append("Google Search Consoleの確定値は取得できませんでした。")

    broken = [entry["path"] for entry in metrics.get("health") or []
              if entry["status"] != 200 or not all(entry["checks"].values())]
    if broken:
        lines.append("公開確認で要対応 " + "、".join(broken) + "。")
    elif not metrics.get("health"):
        lines.append("公開ページの稼働確認は未取得です。")

    action = brief(decision.get("action"), "自動判定を完了できなかったため、確認結果を先に送ります。")
    following = brief(decision.get("next"), "次回は計測とプレビューへの導線を再確認します。")
    lines.extend(["対応　" + action, "次回　" + following])
    body = "\n".join(lines) + "\n\n" + signature
    if not signature.strip() or body.count(signature.rstrip()) != 1 or re.search(r"(?m)^\s*>|<blockquote\b", body, re.I):
        raise ValueError("Invalid plain-text body or signature")
    return {
        "from": f"番野 誠 <{ADDRESS}>",
        "to": [ADDRESS],
        "bcc": [ADDRESS],
        "reply_to": ADDRESS,
        "subject": f'[OnePage-Flash 日次PDCA] {metrics["reportDate"]}',
        "text": body,
        "headers": {"X-OneFlash-Report-ID": f'oneflash-pdca-{metrics["reportDate"]}'},
    }


def submit(payload, report_date):
    if payload["to"] != [ADDRESS] or payload["bcc"] != [ADDRESS] or payload["reply_to"] != ADDRESS or not payload["from"].endswith(f"<{ADDRESS}>"):
        raise ValueError("Unexpected sender or recipients")
    request = urllib.request.Request(
        "https://api.resend.com/emails",
        method="POST",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={
            "Authorization": "Bearer " + os.environ["RESEND_API_KEY"],
            "Content-Type": "application/json",
            "User-Agent": "OnePage-Flash-daily-PDCA/1.0",
            "Idempotency-Key": "oneflash-seo-pdca/" + report_date,
        },
    )
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=15) as response:
                return json.load(response)["id"]
        except urllib.error.HTTPError as error:
            if error.code not in {429, 500, 502, 503, 504}:
                name = json.load(error).get("name", "unknown")
                raise RuntimeError(f"Mail rejected: HTTP {error.code} {name}") from None
        except (urllib.error.URLError, TimeoutError):
            pass
        time.sleep(2 ** attempt)
    raise RuntimeError("Mail provider did not confirm acceptance after retries")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("metrics", type=Path)
    parser.add_argument("decision", type=Path)
    parser.add_argument("outbox", type=Path)
    parser.add_argument("--send", action="store_true")
    args = parser.parse_args()
    metrics = json.loads(args.metrics.read_text(encoding="utf-8"))
    try:
        decision = json.loads(args.decision.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        decision = {}
    decision = decision if isinstance(decision, dict) else {}
    report_date = metrics["reportDate"]
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", report_date):
        raise ValueError("Invalid date")
    args.outbox.mkdir(parents=True, exist_ok=True, mode=0o700)
    receipt = args.outbox / f"{report_date}-receipt.json"
    if args.send and receipt.exists():
        print("Mail already accepted", json.loads(receipt.read_text())["id"])
        return
    if args.send:
        pending = args.outbox / f"{report_date}-pending.json"
    else:
        pending = args.outbox / f"{report_date}-preview.json"
    signature = subprocess.check_output([str(Path.home() / "dev/ai-knowledge/bin/kb"), "email-signature"], text=True)
    payload = make_report(metrics, decision, signature)
    if not args.send:
        atomic_json(pending, payload)
        print("Plain-text report validated", pending)
        return
    if pending.exists():
        payload = json.loads(pending.read_text(encoding="utf-8"))
    else:
        atomic_json(pending, payload)
    message_id = submit(payload, report_date)
    atomic_json(receipt, {"id": message_id, "subject": payload["subject"], "recipient": ADDRESS, "status": "accepted"})
    print("Mail accepted", message_id)


if __name__ == "__main__":
    main()
