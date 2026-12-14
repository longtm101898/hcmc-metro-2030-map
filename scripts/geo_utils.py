"""Shared geometry helpers for the static metro data pipeline."""

import math


def distance(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def line_length(points):
    return sum(distance(a, b) for a, b in zip(points, points[1:]))


def perpendicular_distance(point, start, end):
    x, y = point
    x1, y1 = start
    x2, y2 = end
    dx = x2 - x1
    dy = y2 - y1
    if dx == 0 and dy == 0:
        return distance(point, start)
    return abs(dy * x - dx * y + x2 * y1 - y2 * x1) / math.hypot(dx, dy)


def rdp(points, tolerance):
    if len(points) <= 2:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        max_distance = -1
        split = None
        for index in range(first + 1, last):
            d = perpendicular_distance(points[index], points[first], points[last])
            if d > max_distance:
                max_distance = d
                split = index
        if split is not None and max_distance > tolerance:
            keep[split] = True
            stack.append((first, split))
            stack.append((split, last))
    return [point for point, selected in zip(points, keep) if selected]


def round_coordinates(value, digits=5):
    if isinstance(value, (list, tuple)):
        if value and all(isinstance(item, (int, float)) for item in value):
            return [round(item, digits) for item in value]
        return [round_coordinates(item, digits) for item in value]
    return value
