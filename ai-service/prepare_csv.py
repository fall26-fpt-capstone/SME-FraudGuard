"""Prepare bounded FG import CSVs from a one-reading-per-line source."""
import argparse
import csv
from datetime import datetime, timedelta, timezone
import json
import math
from pathlib import Path


def make_rows(values, prefix, start, interval_seconds):
    if len(values) < 16 or not all(math.isfinite(x) for x in values):
        raise ValueError("At least 16 finite readings are required")
    if start.tzinfo is None or interval_seconds <= 0 or not prefix or len(prefix) > 100:
        raise ValueError("Use an ID prefix, timezone-aware start and positive sampling interval")
    for i, value in enumerate(values):
        left = max(0, i - 15)
        yield {"reading_id": f"{prefix}-{i:06d}",
               "occurred_at": (start + timedelta(seconds=i * interval_seconds))
                   .astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
               "power_demand": value,
               "power_window": json.dumps(values[left:left + 16], separators=(",", ":")),
               "power_index": i - left}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--prefix", required=True)
    parser.add_argument("--start", required=True, help="Explicit timezone-aware demo timestamp")
    parser.add_argument("--interval-seconds", type=int, required=True)
    parser.add_argument("--offset", type=int, default=0)
    parser.add_argument("--count", type=int, default=200)
    args = parser.parse_args()
    if args.offset < 0 or not 16 <= args.count <= 200:
        parser.error("Use offset >= 0 and count 16-200 (FG import limit)")
    values = [float(line) for line in args.source.read_text().splitlines() if line.strip()]
    selected = values[args.offset:args.offset + args.count]
    if len(selected) != args.count:
        parser.error("Source does not contain the requested readings")
    rows = list(make_rows(selected, args.prefix, datetime.fromisoformat(args.start), args.interval_seconds))
    # Never silently overwrite a previously prepared import with the same identities.
    with args.output.open("x", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print(f"Prepared {len(rows)} readings. Timestamps are supplied demo metadata, not source measurements.")


if __name__ == "__main__":
    main()
