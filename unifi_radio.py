#!/usr/bin/env python3
"""全國資訊主管聯誼會 UniFi AP 無線電調整（在 Mac mini 上跑，用 cio.env 的 API 金鑰）。
用法：
  python3 unifi_radio.py show                 # 列出每顆 AP 每個 radio 的頻道/功率/RSSI/人數
  python3 unifi_radio.py backup               # 備份 radio_table 到 backup/
  python3 unifi_radio.py apply '<json>'        # 套用變更，格式：{"<mac>": {"na": {...}, "6e": {...}}}
"""
import os, sys, json, ssl, time, urllib.request, urllib.error

B = "https://m09829.hostifi.com:11443/proxy/network/api/s/f04wf7tj"
K = os.environ["YC_UNIFI_API_KEY"]
CTX = ssl.create_default_context()


def call(path, method="GET", body=None):
    req = urllib.request.Request(
        B + path, method=method,
        headers={"X-API-KEY": K, "Accept": "application/json", "Content-Type": "application/json"},
        data=json.dumps(body).encode() if body is not None else None)
    return json.load(urllib.request.urlopen(req, context=CTX, timeout=30))


def devices():
    return [d for d in call("/stat/device")["data"] if d.get("type") == "uap"]


def show():
    for a in devices():
        print(f"== {a.get('name')} {a.get('ip')} {a.get('mac')} {a.get('model')} sta={a.get('num_sta')} state={a.get('state')}")
        cfg = {x["radio"]: x for x in a.get("radio_table", [])}
        for s in a.get("radio_table_stats", []):
            c = cfg.get(s["radio"], {})
            print(f"   {s['radio']:3} ch={s.get('channel')} bw={c.get('ht')} tx={s.get('tx_power')}dBm "
                  f"mode={c.get('tx_power_mode')} cfg_tx={c.get('tx_power')} "
                  f"minrssi={c.get('min_rssi_enabled')}/{c.get('min_rssi')} sta={s.get('num_sta')} cu={s.get('cu_total')}%")


def backup():
    ts = time.strftime("%Y%m%d-%H%M%S")
    os.makedirs("backup", exist_ok=True)
    p = f"backup/radios-before-{ts}.json"
    json.dump([{k: d.get(k) for k in ("_id", "mac", "name", "ip", "radio_table")} for d in devices()],
              open(p, "w"), ensure_ascii=False, indent=1)
    print("backup", p)


def apply(spec):
    devs = {d["mac"]: d for d in devices()}
    for mac, radios in spec.items():
        d = devs[mac]
        rt = d["radio_table"]
        for r in rt:
            if r["radio"] in radios:
                r.update(radios[r["radio"]])
        try:
            res = call("/rest/device/" + d["_id"], "PUT", {"radio_table": rt})
            print("OK  ", d.get("name"), d.get("ip"), res.get("meta", {}).get("rc"))
        except urllib.error.HTTPError as e:
            print("FAIL", d.get("name"), d.get("ip"), e.code, e.read()[:300])


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "show"
    if cmd == "show":
        show()
    elif cmd == "backup":
        backup()
    elif cmd == "apply":
        apply(json.loads(sys.argv[2]))
