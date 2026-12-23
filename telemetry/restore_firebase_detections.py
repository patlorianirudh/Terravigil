#!/usr/bin/env python3
"""Restore Firebase detection records from the local TerraVigil database.

The bridge stores every Firebase event locally, including its original Firebase
key. If a Firebase branch is deleted by mistake, this script re-uploads the
stored records so the branch is repopulated with the same keys and payloads.

Reads the local store only; writes to Firebase only. Nothing is deleted.

Usage:
    python restore_firebase_detections.py --dry-run
    python restore_firebase_detections.py --yes
    python restore_firebase_detections.py --yes --branch detections
"""
import argparse
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'telemetry'))
from config import load_environment, setting_path  # noqa: E402

# Fields the bridge adds locally. They are not part of the Firebase record and
# must not be written back.
LOCAL_ONLY_FIELDS = frozenset({
    '_id', 'status', 'fingerprint', 'first_received_at', 'updated_at',
    'match', 'image', 'event_id', 'firebase_id', 'synthetic', 'test_record',
})


def local_events(data_directory):
    """Yield every stored firebase_event from the local collection store."""
    sidecar = Path(data_directory) / 'missions.json.collections' / 'firebase_events.json'
    legacy = Path(data_directory) / 'missions.json'
    if sidecar.is_file():
        return json.loads(sidecar.read_text(encoding='utf8'))
    if legacy.is_file():
        payload = json.loads(legacy.read_text(encoding='utf8'))
        return payload.get('collections', {}).get('firebase_events', [])
    raise SystemExit(f'No local database found under {data_directory}')


def firebase_payload(event):
    """Rebuild the original Firebase record from a stored local event.

    The bridge stores a normalized subset of each Firebase record, so the
    original field names are reconstructed here. Fields the bridge never kept
    (raw ADC values, voltage, source) cannot be recovered and are omitted.
    """
    device = event.get('device')
    timestamp = event.get('timestamp_original')
    if device == 'camera':
        record = {
            'timestamp': timestamp,
            'class_name': event.get('class_name'),
            'confidence': event.get('confidence_score'),
            'image_path': event.get('image_path'),
        }
    elif device == 'metal':
        record = {
            'timestamp': timestamp,
            'device': 'metal_detector',
            'type': 'metal',
            'metal_detected': True,
            'status': 'METAL_DETECTED',
        }
    else:
        record = {'timestamp': timestamp}
    # Drop empty values so the restored record matches the original shape.
    return {key: value for key, value in record.items() if value is not None and value != ''}


def main():
    load_environment()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--credentials', default=str(setting_path('FIREBASE_SERVICE_ACCOUNT', 'backend/serviceAccountKey.json')))
    parser.add_argument('--database-url', default=os.getenv('FIREBASE_DATABASE_URL', 'https://terravigil-e816d-default-rtdb.asia-southeast1.firebasedatabase.app/'))
    parser.add_argument('--data-dir', default=str(setting_path('TERRAVIGIL_DATA_DIR', 'backend/data')))
    parser.add_argument('--branch', action='append', help='Branch to restore (repeatable). Default: detections and metal_detections.')
    parser.add_argument('--dry-run', action='store_true', help='Report what would be written without writing.')
    parser.add_argument('--yes', action='store_true', help='Confirm the restore. Required unless --dry-run.')
    args = parser.parse_args()

    if not args.dry_run and not args.yes:
        parser.error('Refusing to write without --yes. Use --dry-run to preview first.')

    branches = args.branch or ['detections', 'metal_detections']
    events = local_events(args.data_dir)

    # Group the stored events by their original Firebase branch.
    grouped = {branch: {} for branch in branches}
    for event in events:
        firebase_id = event.get('firebase_id')
        if not isinstance(firebase_id, str) or ':' not in firebase_id:
            continue
        branch, _, key = firebase_id.partition(':')
        if branch in grouped and key:
            grouped[branch][key] = firebase_payload(event)

    for branch in branches:
        print(f'{branch}: {len(grouped[branch])} stored records to restore')

    if args.dry_run:
        for branch in branches:
            sample = list(grouped[branch].items())[:2]
            for key, record in sample:
                print(f'  {branch}/{key} -> {json.dumps(record)[:160]}')
        print('\nDry run complete. No data was written.')
        return 0

    import firebase_admin
    from firebase_admin import credentials, db
    app = firebase_admin.initialize_app(
        credentials.Certificate(args.credentials),
        {'databaseURL': args.database_url, 'httpTimeout': 30},
        name='restore-' + str(os.getpid()),
    )
    try:
        for branch in branches:
            records = grouped[branch]
            if not records:
                print(f'{branch}: nothing to restore')
                continue
            # One update call writes the whole branch in a single request.
            db.reference(branch, app=app).update(records)
            print(f'{branch}: restored {len(records)} records')
    finally:
        firebase_admin.delete_app(app)
    print('\nRestore complete. Reload the Firebase console to see the branch.')
    return 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (ValueError, KeyError) as error:
        print(f'Restore failed: {error}')
        raise SystemExit(1)
    except Exception as error:
        print(f'Restore failed ({type(error).__name__}). Check credentials, permissions, and network.')
        raise SystemExit(1)
