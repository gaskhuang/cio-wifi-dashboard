#!/usr/bin/env python3
"""單一裝置追蹤:不管漫遊到哪台 AP 都跟著,每分鐘記錄、狀態變化寫事件

用法:python3 client_watch.py aa:e9:ff:b6:7d:60 [顯示名稱]
  - 快照 → logs/client-<mac 末 5 碼>-日期.jsonl(隨 logs/ 同步 NAS)
  - 事件 → logs/client-<mac 末 5 碼>-events.log(斷線/重連、換 AP 或頻段、出狀況/恢復;每 3 分鐘摘要)
"""
import json, os, sys, time
from ap_watch import Client, problems, now, LOGDIR, SITE, EVERY, SUMMARY_EVERY

MAC = sys.argv[1].lower()
NAME = sys.argv[2] if len(sys.argv) > 2 else MAC[-5:]
TAG = MAC.replace(":", "")[-4:]
EVENTS = os.path.join(LOGDIR, f"client-{TAG}-events.log")


def event(msg):
    with open(EVENTS, "a") as f:
        f.write(f"{now():%H:%M:%S} {NAME} {msg}\n")


def main():
    os.makedirs(LOGDIR, exist_ok=True)
    api = Client()
    api.login()
    last, was_bad, last_summary = None, False, 0
    event("開始追蹤")
    while True:
        try:
            aps = {d["mac"]: d for d in api.get(f"/api/s/{SITE}/stat/device")}
            s = next((x for x in api.get(f"/api/s/{SITE}/stat/sta") if x["mac"] == MAC), None)
            if s is None:
                if last is not False:
                    event("⚠ 目前沒有連線(離線或不在 Wi-Fi 上)")
                last = False
            else:
                ap = aps.get(s.get("ap_mac"), {})
                rad = next((x for x in ap.get("radio_table_stats", []) if x["radio"] == s.get("radio")), {})
                where = (ap.get("name"), s.get("radio"), s.get("channel"))
                if last is False:
                    event(f"重新連上 AP {where[0]} {where[1]} ch{where[2]}")
                elif last and last != where:
                    event(f"換到 AP {where[0]} {where[1]} ch{where[2]}(原 AP {last[0]} {last[1]} ch{last[2]})")
                last = where
                p = problems(s)
                if p and not was_bad:
                    event("⚠ " + "、".join(p))
                elif not p and was_bad:
                    event(f"✓ 恢復(訊號 {s.get('signal')} 滿意度 {s.get('satisfaction')})")
                was_bad = bool(p)
                rec = {k: s.get(k) for k in ("essid", "ip", "radio", "channel", "signal", "noise", "tx_rate", "rx_rate",
                                             "satisfaction", "tx_retries", "wifi_tx_attempts", "tx_bytes-r", "rx_bytes-r",
                                             "roam_count", "uptime")}
                rec.update({"ts": f"{now():%Y-%m-%d %H:%M:%S}", "ap": ap.get("name"),
                            "ap_airtime": rad.get("cu_total"), "ap_retry": rad.get("tx_retries_pct"), "ap_sta": rad.get("num_sta")})
                with open(os.path.join(LOGDIR, f"client-{TAG}-{now():%Y-%m-%d}.jsonl"), "a") as f:
                    f.write(json.dumps(rec, ensure_ascii=False, separators=(",", ":")) + "\n")
                if time.time() - last_summary >= SUMMARY_EVERY:
                    event(f"摘要:AP {rec['ap']} {rec['radio']} ch{rec['channel']} 訊號 {rec['signal']}dBm "
                          f"速率 {(rec['tx_rate'] or 0)//1000}/{(rec['rx_rate'] or 0)//1000}M 滿意度 {rec['satisfaction']} "
                          f"流量 下{8*(rec['tx_bytes-r'] or 0)/1e6:.1f}M 上{8*(rec['rx_bytes-r'] or 0)/1e6:.1f}M | "
                          f"AP 空中 {rec['ap_airtime']}% 重送 {rec['ap_retry']}% {rec['ap_sta']} 人"
                          + (" | ⚠ " + "、".join(p) if p else ""))
                    last_summary = time.time()
        except Exception as e:
            event(f"讀取失敗:{type(e).__name__} {str(e)[:80]}")
            try:
                api.login()
            except Exception:
                pass
        time.sleep(EVERY)


if __name__ == "__main__":
    main()
