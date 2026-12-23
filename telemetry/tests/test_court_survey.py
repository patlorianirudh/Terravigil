import unittest
from unittest.mock import Mock
from court_survey import sync_snapshot


class CourtSnapshotTests(unittest.TestCase):
    def test_first_connection_and_repeat(self):
        ref = Mock()
        stored = [None]
        ref.get.side_effect = lambda etag=False: (stored[0], 'version') if etag else stored[0]
        ref.set_if_unchanged.side_effect = lambda version, payload: stored.__setitem__(0, payload)
        self.assertEqual(sync_snapshot(ref), 'verified')
        self.assertEqual(sync_snapshot(ref), 'verified')
        self.assertEqual(ref.set_if_unchanged.call_count, 1)
        self.assertEqual(len(stored[0]['observations']), 9)
        self.assertEqual(len(stored[0]['telemetry']), 187)

    def test_conflicting_branch_preserved(self):
        ref = Mock()
        ref.get.return_value = ({'existing': True}, 'version')
        self.assertEqual(sync_snapshot(ref), 'conflict')
        ref.set_if_unchanged.assert_not_called()

    def test_concurrent_first_write(self):
        ref = Mock()
        ref.get.side_effect = [(None, 'version'), {'concurrent': True}]
        ref.set_if_unchanged.return_value = (False, {'concurrent': True}, 'other')
        self.assertEqual(sync_snapshot(ref), 'conflict')
        ref.set_if_unchanged.assert_called_once()
