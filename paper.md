---
title: 'TerraVigil: An Evidence-Preserving UAV-Assisted Multimodal Landmine Survey and Geospatial Review Platform'
tags:
  - Python
  - TypeScript
  - JavaScript
  - UAV
  - geospatial
  - computer vision
  - humanitarian demining
authors:
  - name: Nalam Venkat
    orcid: 0000-0000-0000-0000
    corresponding: true
    affiliation: 1
  - name: Patlori Anirudh Umesh
    affiliation: 1
  - name: Keetha Sudheer Kumar
    affiliation: 1
  - name: Nomula Anirudh Reddy
    affiliation: 1
  - name: Peduru Sunand
    affiliation: 1
affiliations:
  - name: Department of Computer Science and Engineering, Keshav Memorial Institute of Technology, Hyderabad, Telangana, India
    index: 1
date: 25 November 2026
bibliography: paper.bib
---

# Summary

Technical landmine surveys rely on auditable records that let human specialists verify which sensor triggered an alert, when the reading occurred, and where the survey platform was positioned at capture time [@imas0820]. TerraVigil (v3.4.2) is an open-source ground-station software platform and edge-sensing workflow built for unmanned aerial vehicle (UAV) hazard surveys. Rather than collapsing heterogeneous sensor outputs into a single opaque alarm, TerraVigil preserves optical detections and inductive metal readings on separate branches from capture through export.

On the airborne side, a Raspberry Pi Camera Module 2 streams RGB frames to an NVIDIA Jetson Nano running an Ultralytics YOLOv8n detector [@ultralytics_yolov8], saving timestamped frames locally and publishing compact metadata to Firebase Realtime Database under `/detections`. Independently, a search coil wired through an ADS1115 16-bit analog-to-digital converter to an Arduino Uno tracks baseline-referenced voltage shifts and publishes readings to `/metal_detections`. Each stream applies its own 10-second repeat-log cooldown while sensing continues. Aircraft GPS telemetry from a Pixhawk controller is logged separately through Mission Planner into a local CSV file. At the ground station, TerraVigil launches a read-only Python bridge, a Node.js/Express backend, and a React dashboard that pair sensor timestamps against valid GPS fixes, retain unmatched records in a pending inbox, and export reproducible PDF and CSV mission snapshots.

# Statement of need

Recent UAV landmine research has demonstrated strong image-level classification accuracy using thermal infrared cameras and lightweight convolutional backbones [@heuschmid2025]. Yet field survey teams and student robotics groups experimenting with low-cost RGB cameras and close-range metal coils face a recurring software gap: prototype scripts rarely preserve raw evidentiary provenance or handle asynchronous telemetry cleanly.

Two practical failure modes motivate TerraVigil's design:

1. **Loss of modality provenance:** Hard-gated fusion rules that store only simultaneous visual-and-metal triggers discard legitimate single-sensor clues, such as plastic-cased surface mines invisible to a metal coil or shallow buried metal invisible to RGB optics.
2. **Unverified geolocation and dropped events:** Onboard GPS measures aircraft position rather than surveyed ground-target coordinates, and telemetry rows often lag behind cloud event writes. Silently dropping unmatched records or fabricating coordinates corrupts post-flight review.

TerraVigil addresses both issues in a lightweight local web application that keeps camera confidence scores, image references, ADC baselines, and aircraft GPS match status explicit. The software is strictly an evidence-review and reporting tool for qualified analysts; it does not command the aircraft or certify ground clearance.

# Software architecture and key features

A single launcher (`start_terravigil.py`) coordinates the ground-station stack on Linux or Windows:

* **Read-only Firebase-to-GPS bridge (Python 3.12):** Reads `/detections` and `/metal_detections` via the Firebase Admin SDK without mutating source records, normalizes timestamps, resolves detector class identifiers against a model manifest (`model.json`), and matches each event to the nearest valid Pixhawk CSV row within a configurable 2-second window. Partial CSV rows are ignored until complete, and events without a valid fix remain visible in a pending inbox.
* **Mission store and REST API (Node.js 24 / Express):** Persists imported missions in local JSON by default (with optional MongoDB support) and keeps Firebase credentials strictly on the backend host.
* **Interactive review dashboard (React / TypeScript):** Polls mission updates every 3 seconds so newly matched observations appear on the map automatically without reloading. Map pins are explicitly labeled as aircraft capture positions rather than ground-target estimates.
* **Snapshot-based reporting:** Exports versioned mission editions consisting of a multi-page PDF report, a companion CSV file, a frozen mission snapshot, and a file manifest. Factual report generation operates independently of optional MiniLM or Gemini narrative services.

# Quality control and verification

TerraVigil's ground-station software ships with automated test suites across its frontend, backend, and Python bridge components. In the version 3.4 verification run on Linux (Python 3.12, Node.js 24), 288 automated tests passed (146 frontend, 112 backend, and 30 Python tests) alongside a TypeScript typecheck and production frontend build. Revision 3.4.2 added 42 focused Python tests covering class normalization, timestamp/CSV matching, and publisher metadata validation, plus 12 backend bridge tests. Six end-to-end integration cases against an isolated Firebase branch and fixture telemetry verified missing-GPS inbox retention (48 records), cached image retrieval, automatic map updates upon delayed telemetry arrival, replay idempotency, MAVLink attitude-message filtering, and rejection of unresolvable class metadata. Offline evaluation of the bundled 13-class YOLOv8n checkpoint (`best.pt`) is documented separately as a validation baseline (`land_mines` AP@0.5 of 0.956; all-classes mAP@0.5 of 0.67223 at epoch 96), while live flight trials, Jetson runtime profiling, and metal-coil calibration remain active future work.

# Acknowledgements

We thank Dr. T. Aditya Kumar, Assistant Professor and project mentor in the Department of Computer Science and Engineering at Keshav Memorial Institute of Technology (KMIT), Hyderabad, along with the KMIT leadership and Skill Development Course-2 coordinators for their guidance and laboratory support.

# References
