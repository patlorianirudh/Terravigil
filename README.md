<p align="center"><img src="docs/banner.svg" alt="TerraVigil" width="100%"></p>

<p align="center">
<img alt="Jetson Nano" src="https://img.shields.io/badge/edge-Jetson%20Nano-76b900">
<img alt="YOLOv8" src="https://img.shields.io/badge/vision-YOLOv8-111f68">
<img alt="Pixhawk" src="https://img.shields.io/badge/GPS-Pixhawk-2f6f4f">
<img alt="React" src="https://img.shields.io/badge/dashboard-React%20%2B%20TypeScript-3178c6">
<img alt="Node" src="https://img.shields.io/badge/backend-Node.js-339933">
<img alt="Python" src="https://img.shields.io/badge/bridge-Python-3776ab">
</p>

A drone carries a camera and a metal detector over an area. TerraVigil collects what each sensor reports, matches it by time to the drone's GPS, and puts it on a map for a person to review.

> [!IMPORTANT]
> TerraVigil is a student research prototype. It does not certify that any ground is safe or clear. Map points show where the **drone** was, not the surveyed position of an object.

> [!NOTE]
> Every screenshot below shows the **simulated** basketball court demo: positions, times and readings were generated for a classroom demonstration. It is not a recorded flight.

![Live console showing the simulated court survey](docs/screenshots/live-console.png)

## How it works

```mermaid
flowchart LR
  subgraph Drone
    C[Camera] --> J[Jetson Nano<br/>YOLOv8]
    M[Search coil] --> A[ADS1115 + Arduino Uno]
    P[Pixhawk]
  end
  J -- detections --> F[(Firebase)]
  A -- metal_detections --> F
  P -- MAVLink --> MP[Mission Planner] --> CSV[(Telemetry CSV)]
  F --> B[Python bridge<br/>time matching]
  CSV --> B
  B --> S[Node.js API] --> D[React dashboard]
  S --> R[PDF and CSV reports]
```

| Map symbol | Meaning |
| --- | --- |
| Cyan circle | Camera reading only |
| Amber cross | Metal reading only |
| Purple diamond | Camera and metal together |

## Dashboard

| Risk map | Detection register |
| --- | --- |
| ![Risk map](docs/screenshots/risk-map.png) | ![Detections](docs/screenshots/detections.png) |
| **Route planner** | **Reports** |
| ![Route planner](docs/screenshots/route-planner.png) | ![Reports](docs/screenshots/reports.png) |

## Try the demo

Needs Python 3.10 to 3.12 and Node.js 22.12+ or 24. No drone or Firebase key is needed.

```powershell
py -3.12 start_terravigil.py --setup
```

```powershell
py -3.12 start_terravigil.py
```

On Linux or macOS, use `python3.12` in place of `py -3.12`.

## Repository

| Folder | Contents |
| --- | --- |
| [`frontend/`](frontend) | React dashboard |
| [`backend/`](backend) | API, fusion, reports, court demo data |
| [`telemetry/`](telemetry) | Firebase bridge, timestamp matching, GPS logger |
| [`inference/`](inference) | Bundled YOLO weights and runner |
| [`hardware/`](hardware) | Onboard camera and metal detector code, wiring photos |

More: [setup](START_HERE.md) · [court demo](COURT_DEMO.md) · [developer notes](docs/APP_NOTES.md) · [third-party notices](THIRD_PARTY_NOTICES.md) · [paper draft](paper.md)

## Team

Nalam Venkat · Patlori Anirudh Umesh · Keetha Sudheer Kumar · Nomula Anirudh Reddy · Peduru Sunand

Department of Computer Science and Engineering, Keshav Memorial Institute of Technology, Hyderabad.
Mentor: Dr. T. Aditya Kumar.
