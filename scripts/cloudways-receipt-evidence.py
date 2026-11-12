"""Offline read-only evidence, run by authorized receiver administrator.
No network, uploads, secrets, CSV contents printed, or inventory writes.
Caller must supply the confirmed absolute file path; no guessed live path.
"""
import argparse
import hashlib
import json
import os
import stat

MAX_BYTES = 15 * 1024 * 1024

def evidence(path):
    if not os.path.isabs(path) or os.path.basename(path) != "dealersync-dealeriq.csv":
        raise ValueError("Supply the confirmed absolute path to dealersync-dealeriq.csv")
    flags = os.O_RDONLY | os.O_NOFOLLOW
    fd = os.open(path, flags)
    try:
        before = os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or not 0 < before.st_size <= MAX_BYTES:
            raise ValueError("Regular nonempty CSV no larger than 15 MiB required")
        digest = hashlib.sha256()
        size = 0
        while True:
            chunk = os.read(fd, 65536)
            if not chunk:
                break
            size += len(chunk)
            if size > MAX_BYTES:
                raise ValueError("File grew beyond 15 MiB; discard evidence")
            digest.update(chunk)
        after = os.fstat(fd)
        current = os.stat(path, follow_symlinks=False)
        def identity(s):
            return {"size": s.st_size, "modifiedNs": str(s.st_mtime_ns), "identity": f"{s.st_dev}:{s.st_ino}"}
        if identity(before) != identity(after) or identity(after) != identity(current) or size != after.st_size:
            raise ValueError("File changed during read; retry only after completed delivery")
        return {"fileName": "dealersync-dealeriq.csv", "providerDealerId": "HiLineMotors",
                "bytes": size, "sha256": digest.hexdigest(), "before": identity(before), "after": identity(after),
                "regularFile": True, "symlink": False, "completedDeliveryVerified": False,
                "status": "read_only_evidence_not_receipt_or_import", "inventoryWritten": False}
    finally:
        os.close(fd)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", required=True)
    args = parser.parse_args()
    try:
        print(json.dumps(evidence(args.file), indent=2))
    except (OSError, ValueError):
        parser.exit(1, "Evidence unavailable: confirm exact path, read permission and completed stable regular CSV. No upload/import occurred.\n")