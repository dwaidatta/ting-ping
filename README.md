<div align="center">

<img src="static/ting-ping-icon.svg" width="88" height="88" alt="TingPing logo">

# TingPing

**Network checks on this device, and from this device. No database, no cloud, no bill.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](https://fastapi.tiangolo.com/)

</div>

---

TingPing runs on your own computer and does two jobs:

- **This device:** it reads the network setup of the machine it runs on. This includes the active adapter, IP address, gateway, DNS, Wi‑Fi, traffic and public IP.
- **From this device:** it checks other hosts from this machine with ping, TCP, HTTP and DNS, and shows the results live in your browser.

Every result is this device's point of view. If a host shows down, this device did not get an answer from it.

> [!IMPORTANT]
> TingPing is not a hosted monitoring service. Checks run only while TingPing runs on your machine. History is kept in memory. When TingPing restarts, the history resets. When your computer is off, nobody gets an alert.

## 👥 Who it's for

| Role | What TingPing gives you |
| --- | --- |
| **Sysadmins** | Quick reachability checks of internal servers and services from the machine you are on, without setting up a monitoring stack |
| **Network admins** | Checks on gateways, resolvers and important ports from your desk, plus a view of this machine's own network health |
| **Homelabbers and self-hosters** | A light way to see from your own computer whether a NAS, Pi cluster or home server answers |
| **Small IT teams and freelancers** | Check client sites from your own machine, with no per-monitor fees |

## 🔍 Why it helps

- **Is it me or them?** The device panel shows whether your adapter, gateway and internet connection work, next to the hosts you check.
- **No account, no telemetry:** TingPing sends nothing on its own except one optional public IP lookup, which you can turn off. Checks contact only the hosts you point them at.
- **Small setup:** one process, no database, and nothing to install on the hosts you check.
- **Little on disk:** only your list of monitors is saved. Check history lives in memory.

## ✨ Features

- Monitors: add any number of hosts, each checked from this device on its own interval, updated live in every open tab
- Four check types: **Ping**, **TCP**, **HTTP(S)**, **DNS**
- Failure reasons in plain words: timeouts, refused connections, TLS failures, DNS errors and more
- Uptime ratio and a latency line graph per monitor, from a rolling in-memory history
- Three monitor views: big, small and list
- Drag-and-drop reordering that persists across restarts
- Device status: interface, IP, DHCP, DNS, Wi‑Fi, traffic, gateway and internet reachability, public IP, and a VPN or proxy heuristic
- Tools that run from this device on demand: subnet sweep, port scan, traceroute, name lookup and a speed test (Cloudflare or M-Lab)
- Dark and light themes that follow your system until you pick one
- Roboto and Roboto Mono are served by the app, so the interface works offline
- Cross-platform: Windows and Linux/macOS

## 🚀 Quick start

Run these commands on the machine you want to check from:

```bash
git clone <this-repo-url>
cd ting-ping

python -m venv .venv
# Windows: .venv\Scripts\activate   |   Linux/macOS: source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env   # Windows: copy .env.example .env

python run.py
```

Open `http://127.0.0.1:8420` and click **add monitor**.

Platform launchers are also included: `run_windows.ps1` and `run_windows.bat` on Windows, `run_linux.sh` on Linux/macOS.

## 🏗️ How it's built

```mermaid
flowchart LR
    Browser["Browser<br/>(vanilla JS)"] <-- "WebSocket + REST" --> Server["FastAPI on this device<br/>scheduler + checks"]
    Server -- "save monitors" --> JSON[("targets.json")]
    Server -- "read network state" --> OS[["This device's OS"]]
    Server -- "checks" --> Hosts(["Hosts you choose"])
```

- **Backend (FastAPI):** a `TargetScheduler` runs one `asyncio` loop per monitor. Each loop runs a check from this device, keeps the result, sends it over WebSocket, waits, and repeats. Each check type is its own module that turns OS-level errors into a fixed, readable set of statuses.
- **Frontend:** plain HTML, CSS and JS, with no build step and no framework. One WebSocket connection keeps every card, latency graph and the device panel live.
- **Storage:** only the monitor list is saved, written atomically to `data/targets.json`. Check history and device snapshots live in memory only.

## ⚙️ Configuration

All settings are environment variables, loaded from `.env` (see `.env.example`). Common ones:

| Variable | Default | Purpose |
| --- | --- | --- |
| `TP_HOST` / `TP_PORT` | `127.0.0.1` / `8420` | Where the server listens |
| `TP_BUFFER_SIZE` | `60` | Results kept per monitor |
| `TP_DEFAULT_INTERVAL_S` | `5` | Default check interval in seconds |
| `TP_PUBLIC_IP_LOOKUP` | `1` | Set to `0` to turn off the one call TingPing makes on its own |

Timeouts per check type, interval limits and probe targets are also configurable. See `.env.example` for the full list.

## 📄 License

MIT. See [LICENSE](LICENSE).
