import unittest

from geo_utils import round_coordinates


class RoundCoordinatesTest(unittest.TestCase):
    def test_projected_positions_in_multiline_geometry(self):
        coordinates = [
            [(106.7023417, 10.7733461), (106.7057711, 10.7776761)],
            [(106.7067811, 10.7773339), (106.7086589, 10.7794441)],
        ]
        self.assertEqual(round_coordinates(coordinates), [
            [[106.70234, 10.77335], [106.70577, 10.77768]],
            [[106.70678, 10.77733], [106.70866, 10.77944]],
        ])

    def test_geojson_point_with_explicit_precision(self):
        self.assertEqual(round_coordinates([106.7023417, 10.7733461], 3), [106.702, 10.773])
