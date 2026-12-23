# Basketball court data and mission reports

## Run the classroom demo on Windows

Extract the entire ZIP into a writable folder. Open PowerShell in the folder containing `start_terravigil.py`. Install Python 3.12 and Node.js 24 (or Node 22.12+ in the 22.x line). The first setup downloads Python and npm dependencies.

```powershell
py -3.12 start_terravigil.py --setup
py -3.12 start_terravigil.py
```

On Linux or macOS use `python3.12` in place of `py -3.12`. The launcher opens **Live console** on the simulated mission. The default link is http://127.0.0.1:3000/live?mission=TV-COURT-DEMO. Use `--port 3001` if another app uses port 3000.

Place your existing service-account key at `backend/serviceAccountKey.json` after extracting. The default launcher opens the court survey and starts the Firebase connection without starting a hardware logger. **Live console** shows “Firebase snapshot verified” after the server compares the stored Firebase snapshot with the local records. With no key or network it displays the local source. On Windows, press Ctrl+C and restart if you add the key after startup, or choose Reconnect in Firebase & telemetry.

The console opens with the complete 187-point track and all nine observations. The cyan circle marks a camera reading, the amber cross marks a metal reading, and the purple diamond with a central dot marks camera and metal together. A halo brightens, expands, and contracts around the fixed symbols. Select a marker to inspect its record.

| Map event | Number |
| --- | ---: |
| Camera only | 5 |
| Camera with metal corroboration | 2 |
| Metal only | 2 |
| Unique mapped events | 9 |

Seven of the nine events have a camera reading. Two of those seven also have a metal reading. Each fused event has one marker and both readings in the evidence record. All 187 positions, event times and practice-target readings were generated for this classroom demonstration.

## Court placement and Firebase

The top-level Firebase branches returned 17 camera records and 8 metal records when checked on 25 November 2026. Their most recent timestamps were 13 November 2026 at 11:00:25 UTC and 07:56:19 UTC respectively. Those 25 sensor records contained no GPS fields. The project associates positions using Pixhawk telemetry. The legacy local database also includes two old observations whose source is `demo_injection` in `TV-LIVE-001`.

The court was located from the archived Pixhawk fixes, Esri World Imagery and the matching court in the supplied console screenshot. Its approximate centre is **17.397220° N, 78.489937° E**. The four-corner outline follows the visible painted court. Its coordinates are image estimates. Every simulated observation coincides with a timestamped position inside that outline.

The default court workspace uses `backend/court-demo`. On the first successful Firebase connection the bridge creates the snapshot if its dedicated branch is empty. It verifies an existing snapshot and preserves conflicting data. Connecting again never appends a duplicate flight. Real sensor feeds continue under their configured live mission ID. Firebase holds the court snapshot under `TerraVigil/tests/TV-COURT-DEMO` with the mission, nine observations and 187 telemetry samples. The local copy supports presentations without Firebase connectivity. Satellite tiles require Internet access. The grid and court outline remain available offline.

## Open the predefined court route

Choose **Route planner** while **KMIT basketball court** is selected. Its dashed line shows the first two survey passes and the connecting turn. Choose **Hide predefined route** to see the markers alone. This route illustrates the simulated aircraft path. Ground safety is unassessed.

If your previous Live console bookmark opens `TV-LIVE-001`, choose **Open basketball court survey** or switch missions in the top bar. The original track belongs to that earlier session.

## Generate a PDF and CSV without AI

1. Start court-demo, or start the normal ground station and choose a recorded mission.
2. Open **Reports** in the sidebar. Check the **Report source** name.
3. Under **Edition content**, choose **Factual snapshot · no AI**, then **Generate report**.
4. Open the edition and choose **Download primary PDF** (court), **Download survey PDF** (other missions), or **Download evidence CSV**. Each export preserves the same frozen records. Demo editions are marked synthetic.

The default court workspace includes a factual edition and a live Gemini edition with four source references. You can open either immediately after setup.

## Enable a Gemini narrative

1. Create or select your server-side Gemini API key at https://aistudio.google.com/apikey.
2. After setup, open **backend/.env** in a text editor. Edit the existing lines. Use a model available to your Google project that supports `generateContent`.
3. Save the file and restart the launcher so it reloads the settings.

```dotenv
GEMINI_API_KEY=your_actual_Gemini_key_here
GEMINI_MODEL=gemini-3.5-flash
```

From the project root, check the local embedding model and the provider separately.

```powershell
npm --prefix backend run check:embedding
npm --prefix backend run check:gemini
```

Choose **Add AI narrative · RAG** under **Edition content** and select **Generate report**. This sends the selected mission's summary and retrieved evidence to Gemini. The exported edition includes the returned narrative, numbered source references, and the factual tables. The first request can take longer while the backend indexes the mission. If the provider, quota, credentials or embedding model are unavailable, the Reports page saves the factual edition with the reason. A successful Gemini edition includes a separate narrative and source references. A 503 indicates temporary provider unavailability. Check the model with the command above, retry later, or select another available model and restart. For a quota error, check the Gemini project's quota in AI Studio.

## Open your real ground station

Place your private Firebase service-account file at **backend/serviceAccountKey.json**. The Firebase service account and the Gemini API key are separate credentials. Keep both on the backend computer. Supply your own service-account file after extracting this distribution.

```powershell
py -3.12 start_terravigil.py --mode live
```

Live mode uses the original live database and hardware workflow. The court survey is selectable alongside the real mission. Run `py -3.12 start_terravigil.py --mode live --no-telemetry` to open the static court survey in the live database with Firebase connected and the hardware logger off. The two packaged report examples are in the default court workspace. New reports can be generated in either workspace. For a dashboard-only review of the archived database, use `py -3.12 start_terravigil.py --mode live --no-firebase --no-telemetry`. Select **TV-LIVE-001** in the mission selector to review its stored records. Press **Ctrl+C** in the launcher terminal to stop the ground station.

The SRS describes camera and metal observations as candidate evidence. A fusion label represents corroboration between the two sensor channels. The classroom demonstration provides no field-detection or clearance evidence.

## Verification notes

The README setup completed on Python 3.12 and Node 24. Browser checks verify the nine map symbols and the complete track on opening the court view. Court positions and event timestamps were checked against the fixture. Factual PDF/CSV generation was also exercised against a copy of the original TV-LIVE-001 database. The full backend suite ran with the project Python interpreter, and frontend tests passed.

One existing hardware-logger test module, telemetry/tests/test_capture_pipeline.py, imports PositionRecorder from an older version of the logger and fails to load with the uploaded logger implementation. The 45 other discovered telemetry tests passed. The classroom demonstration uses its bundled samples and does not open a MAVLink connection.

## Observation heatmap and photo register

On Risk map the court uses illustrative review priorities: high for both sensors, medium for camera only, low for metal only. Click a band to filter or click again to see all nine readings. The color fades in screen space around each reading. Green indicates a metal observation. Uncolored ground is unassessed. These colors do not establish walking routes.

## Court report editions and linked photos

Open **Reports** with **KMIT basketball court** selected. The latest packaged edition opens with the updated primary and secondary PDFs. Generate a new edition after changing the mission or enabling Gemini. Earlier editions retain their original content.

* **Download primary PDF** gives the mission date and UTC window, duration, observation counts, and a chronological table with separate latitude, longitude, camera confidence and metal signal columns. Coordinates describe the simulated aircraft. The factual court report is one page.
* **Download secondary photo PDF** gives one page per linked photograph. The five visual observations use supplied annotated practice-target images. The two metal-only observations use surface photographs. The two fused observations appear in the primary report only.
* Expand **Observation coordinates** in the on-screen edition preview to read the coordinates without downloading. Use **Download evidence CSV** for the full source dataset, including telemetry.
* In **Live console** select a point, or open a row under **Detections**. The detail view and popup share the same original photo. Click the photo in the popup or the open-image button in the detail view for the original JPEG.

The nine observations in the bundled Firebase court snapshot occurred on 24 November 2026. The supplied WhatsApp files have no embedded capture times. Their filenames carry a later date. Seven photographs were manually associated by observation ID and sensor type. Neither a Jetson capture time nor a match between a photo clock and Firebase has been established. The camera scores printed in the photos can differ from the simulated readings. The other three annotated photos are unused.

The local association manifest is `backend/reports/court-photos/frames.json`. It records the original filename, file hash, observation ID, event UTC and unknown capture time. The ground station checks the observation ID and event timestamp against its court snapshot. When Firebase is configured, the existing bridge separately compares that snapshot with the dedicated Firebase branch. The photos are served locally.

| Record | Observation | Linked photograph |
| --- | --- | --- |
| SIM-01 | CAM-01 | Annotated target |
| SIM-02 | CAM-02 | Annotated target |
| SIM-03 | CAM-03 + MET | None |
| SIM-04 | MET-01 | Court surface |
| SIM-05 | CAM-04 | Annotated target |
| SIM-06 | CAM-05 | Annotated target |
| SIM-07 | CAM-06 + MET | None |
| SIM-08 | MET-02 | Court surface |
| SIM-09 | CAM-07 | Annotated target |
