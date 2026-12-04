"""RB4011(RouterOS 6,沒有 REST API)改用唯讀帳號 noc 走 SSH 讀取。
環境變數:YC_CCR_SSH=noc@主機[:埠]、YC_CCR_SSH_KEY=私鑰路徑。輸出格式與 collect_ccr() 相同。"""
import os, subprocess

CCR_SSH = os.environ.get("YC_CCR_SSH", "")
CCR_SSH_KEY = os.path.expanduser(os.environ.get("YC_CCR_SSH_KEY", "~/.ssh/cio_noc_rsa"))
WAN_LABEL = {"pppoe-out1": "HiNet", "ether2": "5G"}

SCRIPT = r'''
:put ("board=" . [/system resource get board-name])
:put ("version=" . [/system resource get version])
:put ("cpu=" . [/system resource get cpu-load])
:put ("uptime=" . [/system resource get uptime])
:do { :put ("temp=" . [/system health get temperature]) } on-error={}
:foreach r in=[/ip route find where dst-address=0.0.0.0/0 and active=yes] do={ :put ("gw=" . [:tostr [/ip route get $r gateway]]) }
:foreach i in={"pppoe-out1";"ether2"} do={ :put ("run=" . $i . "," . [/interface get $i running]) }
/interface monitor-traffic pppoe-out1 once do={ :put ("traffic=pppoe-out1," . $"rx-bits-per-second" . "," . $"tx-bits-per-second") }
/interface monitor-traffic ether2 once do={ :put ("traffic=ether2," . $"rx-bits-per-second" . "," . $"tx-bits-per-second") }
:put ("pool=" . [:tostr [/ip pool get [find name=dhcp] ranges]])
:foreach l in=[/ip dhcp-server lease find where status=bound] do={ :put ("lease=" . [/ip dhcp-server lease get $l mac-address]) }
'''


def _ip(s):
    a = [int(x) for x in s.split(".")]
    return (a[0] << 24) | (a[1] << 16) | (a[2] << 8) | a[3]


def _capacity(ranges):
    n = 0
    for part in ranges.replace(";", ",").split(","):
        part = part.strip()
        if "-" in part:
            a, b = part.split("-")
            n += _ip(b) - _ip(a) + 1
        elif part:
            n += 1
    return n


def collect_ccr_ssh(infra_macs):
    if not CCR_SSH:
        return None
    target, _, port = CCR_SSH.partition(":")
    cmd = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10",
           "-o", "HostKeyAlgorithms=+ssh-rsa", "-o", "PubkeyAcceptedAlgorithms=+ssh-rsa",
           "-i", CCR_SSH_KEY, "-p", port or "2233", target, SCRIPT]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=40).stdout.replace("\r", "")
    kv, run, traffic, leases, gws = {}, {}, {}, [], []
    for line in out.splitlines():
        k, sep, v = line.partition("=")
        if not sep:
            continue
        k, v = k.strip(), v.strip()
        if k == "run":
            n, r = v.split(",")
            run[n] = r == "true"
        elif k == "traffic":
            n, rx, tx = v.split(",")
            traffic[n] = (int(rx or 0), int(tx or 0))
        elif k == "lease":
            leases.append(v.lower())
        elif k == "gw":
            gws.append(v)
        else:
            kv[k] = v
    if "cpu" not in kv:
        return None
    gw = gws[0] if gws else None
    wan = "pppoe-out1" if gw == "pppoe-out1" else ("ether2" if gw else None)
    rx, tx = traffic.get(wan, (0, 0)) if wan else (0, 0)
    infra = sum(1 for m in leases if m in infra_macs)
    cap = _capacity(kv.get("pool", ""))
    return {
        "ok": True,
        "board": kv.get("board"), "version": kv.get("version"),
        "cpu": int(kv.get("cpu") or 0), "uptime": kv.get("uptime"),
        "cpu_temp": int(kv.get("temp") or 0) if (kv.get("temp") or "").isdigit() else 0,
        "psu_fail": [],
        "wan_name": f"{WAN_LABEL.get(wan, wan)}({wan})" if wan else None,
        "wan_running": bool(wan and run.get(wan)),
        "wan_members": list(run),
        "wans": [{"name": f"{WAN_LABEL[n]}({n})", "running": run.get(n, False), "active": n == wan} for n in WAN_LABEL],
        "down_mbps": round(rx / 1e6, 2) if wan else None,
        "up_mbps": round(tx / 1e6, 2) if wan else None,
        "leases_bound": len(leases), "clients": len(leases) - infra, "infra": infra,
        "pool_range": kv.get("pool", ""), "pool_capacity": cap,
        "pool_used_pct": round(len(leases) / cap * 100, 1) if cap else None,
    }


if __name__ == "__main__":
    import json
    print(json.dumps(collect_ccr_ssh(set()), ensure_ascii=False, indent=1))
