"""Compare a WALTZ_PROFILE export against the public 4C height profile.

Usage: python3 verify_waltz.py profile.json .terrain/resort.json
Requires pyproj. See WALTZ.md for the data versions and interpretation.
"""
import argparse
from bisect import bisect_left
import json
from math import hypot, sqrt
from pathlib import Path
from statistics import mean

from pyproj import Transformer


def compare(profile, reference):
    # Use unexaggerated elevations, never the Y values of the display model.
    projection = reference["projection"]
    to_lonlat = Transformer.from_crs(32650, 4326, always_xy=True)
    if reference["id"] != "thaiwoo" or projection["utmZone"] != 50:
        raise ValueError("Expected the Thaiwoo UTM 50N dataset")
    route = next(r for r in reference["runs"] if r["code"] == "4C")
    bounds = profile["controls"]
    segments = [[] for _ in bounds[1:]]
    for east, _, south, altitude, *_ in route["segments"][0]["points"]:
        lon, lat = to_lonlat.transform(
            projection["originE"] + east, projection["originN"] - south
        )
        x, z = (lon - 115.44) * 84283.7872, (40.883 - lat) * 111051.647

        def distance(point):
            return hypot(x - point[0], z - point[1])

        q = min(profile["samples"], key=distance)
        if distance(q) > 10:
            raise ValueError("4C reference is outside the matching corridor")
        i = max(1, bisect_left(bounds, q[3]))
        segments[i - 1].append(q[2] - altitude)
    if any(not values for values in segments):
        raise ValueError("Reference does not cover every map segment")
    return segments


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("profile", type=Path)
    parser.add_argument("reference", type=Path)
    args = parser.parse_args()
    segments = compare(json.loads(args.profile.read_text(encoding="utf-8")),
                       json.loads(args.reference.read_text(encoding="utf-8")))
    print("区间    样点    平均高差(m)    最大绝对高差(m)")
    for i, values in enumerate(segments, start=1):
        print(f"{i:02}→{i+1:02}   {len(values):3}     {mean(values):+7.2f}         {max(map(abs, values)):5.2f}")
    gaps = [x for group in segments for x in group]
    print(f"{len(gaps)} points    MAE {mean(map(abs, gaps)):.2f} m    "
          f"RMSE {sqrt(mean(x*x for x in gaps)):.2f} m    Max {max(map(abs, gaps)):.2f} m")
