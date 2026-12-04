#!/bin/zsh
# 全國總會IT RB4011 狀態快照（唯讀，Mac mini 版，用 noc 唯讀帳號）。
# 輸出：
#   logs/check-YYYYMMDD.log       每次快照全文
#   logs/stats-YYYYMMDD.csv       趨勢數字（人數、速度、CPU…）
#   logs/mikrotik-YYYYMMDD.log    MikroTik 完整 log（只附加新行）
cd "$(dirname "$0")"
mkdir -p logs/monitor
cd logs/monitor
D=$(date +%Y%m%d)
LOG="check-$D.log"; CSV="stats-$D.csv"; MLOG="mikrotik-$D.log"


OUT=$(ssh -o BatchMode=yes -o ConnectTimeout=10 -o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa -i ~/.ssh/cio_noc_rsa -p 2233 noc@d4450c808ac6.sn.mynetname.net '
:put ("cpu=" . [/system resource get cpu-load] . " freemem_mib=" . ([/system resource get free-memory] / 1048576) . " uptime=" . [/system resource get uptime])
:foreach a in=[/ip route find where dst-address=0.0.0.0/0 and active=yes] do={ :put ("active_wan=" . [:tostr [/ip route get $a gateway]]) }
:put ("pppoe_running=" . [/interface get pppoe-out1 running] . " 5g_dhcp=" . [/ip dhcp-client get [find interface=ether2] status])
:put ("leases=" . [:len [/ip dhcp-server lease find where status=bound]])
:put ("conntrack=" . [/ip firewall connection tracking get total-entries])
:put ("dns53=" . [:len [/ip firewall connection find where dst-address~":53\$"]])
/interface monitor-traffic pppoe-out1 once do={ :put ("hinet_rx_kbps=" . ($"rx-bits-per-second" / 1000) . " hinet_tx_kbps=" . ($"tx-bits-per-second" / 1000)) }
/interface monitor-traffic ether2 once do={ :put ("5g_rx_kbps=" . ($"rx-bits-per-second" / 1000) . " 5g_tx_kbps=" . ($"tx-bits-per-second" / 1000)) }
:foreach f in=[/ip firewall filter find where action=drop and disabled=no] do={ :put ("drop[" . [/ip firewall filter get $f comment] . "]=" . [/ip firewall filter get $f packets]) }
:put ("pptp_fail=" . [:len [/log find where message~"authentication failed"]])
:put ("wan_switch=" . [:len [/log find where message~"WAN:"]])
:put "#LOG"
:foreach l in=[/log find] do={ :put ([/log get $l time] . " " . [:tostr [/log get $l topics]] . " " . [/log get $l message]) }
' 2>&1 | tr -d '\r')

STAT=$(echo "$OUT" | sed '/^#LOG$/,$d' | grep -v '^ ' | grep -v '^$')
FULL=$(echo "$OUT" | sed '1,/^#LOG$/d')

# 完整 log：只附加還沒記過的行
touch "$MLOG"
echo "$FULL" | grep -vxF -f "$MLOG" >> "$MLOG"

{ echo "===== $(date '+%F %T')"; echo "$STAT"; } >> "$LOG"

v() { echo "$STAT" | tr ' ' '\n' | grep "^$1=" | head -1 | cut -d= -f2; }
[ -f "$CSV" ] || echo "time,active_wan,cpu,leases,conntrack,dns53,hinet_rx_kbps,hinet_tx_kbps,5g_rx_kbps,5g_tx_kbps,pptp_fail,wan_switch" > "$CSV"
echo "$(date +%T),$(v active_wan),$(v cpu),$(v leases),$(v conntrack),$(v dns53),$(v hinet_rx_kbps),$(v hinet_tx_kbps),$(v 5g_rx_kbps),$(v 5g_tx_kbps),$(v pptp_fail),$(v wan_switch)" >> "$CSV"

echo "$(date +%T)"
echo "$STAT"
echo "--- 最近重要 log"
echo "$FULL" | grep -E "WAN:|critical|link down|error" | grep -v "pptp,ppp,error" | tail -5

# UniFi：每顆 AP 人數（API）
cd ../..
set -a; . ~/.config/zonetech/cio.env; set +a
python3 - <<'PY' >> "logs/monitor/unifi-$D.csv"
import unifi_radio as u, time, os
devs=sorted(u.devices(), key=lambda d:d.get("ip",""))
sta=[x for x in u.call("/stat/sta")["data"] if not x.get("is_wired")]
f="logs/monitor/unifi-"+time.strftime("%Y%m%d")+".csv"
if os.path.getsize(f)==0:
    print("time,ap_online,wifi_clients,5ghz,6ghz,"+",".join(d.get("ip","") for d in devs))
print(",".join([time.strftime("%H:%M:%S"), str(sum(1 for d in devs if d.get("state")==1)), str(len(sta)),
    str(sum(1 for x in sta if x.get("radio")=="na")), str(sum(1 for x in sta if x.get("radio")=="6e"))]
    + [str(d.get("num_sta",0)) for d in devs]))
PY
tail -1 "logs/monitor/unifi-$D.csv"
