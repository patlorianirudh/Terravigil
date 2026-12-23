#!/usr/bin/env python3
"""Delete Firebase detection branches so a fresh capture run starts clean.

Removes the configured detection branches (default: detections and
metal_detections) from the Firebase Realtime Database. The branch itself is
removed, so the next capture recreates it with only new records.

This is destructive and irreversible. It requires --yes, and it prints exactly
what it will remove before doing so.

Usage:
    python clear_firebase_detections.py --dry-run
    python clear_firebase_detections.py --yes
    python clear_firebase_detections.py --yes --branch detections
    python clear_firebase_detections.py --yes --include-tests
"""
import argparse
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'telemetry'))
from config import load_environment, setting_path  # noqa: E402


def main():
    load_environment()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--credentials', default=str(setting_path('FIREBASE_SERVICE_ACCOUNT', 'backend/serviceAccountKey.json')))
    parser.add_argument('--database-url', default=os.getenv('FIREBASE_DATABASE_URL', 'https://terravigil-e816d-default-rtdb.asia-southeast1.firebasedatabase.app/'))
    parser.add_argument('--branch', action='append', help='Branch to clear (repeatable). Default: detections and metal_detections.')
    parser.add_argument('--include-tests', action='store_true', help='Also clear the TerraVigil/tests folder.')
    parser.add_argument('--dry-run', action='store_true', help='Report what would be removed without removing it.')
    parser.add_argument('--yes', action='store_true', help='Confirm the deletion. Required unless --dry-run.')
    args = parser.parse_args()

    if not args.dry_run and not args.yes:
        parser.error('Refusing to delete without --yes. Use --dry-run to preview first.')

    branches = args.branch or ['detections', 'metal_detections']
    targets = list(branches)
    if args.include_tests:
        targets.append('TerraVigil/tests')

    import firebase_admin
    from firebase_admin import credentials, db
    app = firebase_admin.initialize_app(
        credentials.Certificate(args.credentials),
        {'databaseURL': args.database_url, 'httpTimeout': 30},
        name='clear-' + str(os.getpid()),
    )
    try:
        for target in targets:
            reference = db.reference(target, app=app)
            snapshot = reference.get()
            count = len(snapshot) if isinstance(snapshot, dict) else (0 if snapshot is None else 1)
            if snapshot is None:
                print(f'{target}: already empty')
                continue
            if args.dry_run:
                print(f'{target}: would remove {count} records')
                continue
            reference.delete()
            print(f'{target}: removed {count} records')
    finally:
        firebase_admin.delete_app(app)

    if args.dry_run:
        print('\nDry run complete. Nothing was deleted.')
    else:
        print('\nDone. The next capture run recreates the branch with fresh records.')
    return 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (ValueError, KeyError) as error:
        print(f'Clear failed: {error}')
        raise SystemExit(1)
    except Exception as error:
        print(f'Clear failed ({type(error).__name__}). Check credentials, permissions, and network.')
        raise SystemExit(1)
