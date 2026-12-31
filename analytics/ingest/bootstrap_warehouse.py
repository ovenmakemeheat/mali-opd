"""Create the dedicated warehouse bucket in the configured S3 endpoint."""
import os
import time
from urllib.parse import urlsplit

from minio import Minio


def main():
    endpoint = urlsplit(os.environ.get("AWS_ENDPOINT_URL", ""))
    if (
        endpoint.scheme not in {"http", "https"}
        or not endpoint.hostname
        or not endpoint.port
        or endpoint.username
        or endpoint.password
        or endpoint.path
        or endpoint.query
        or endpoint.fragment
    ):
        raise ValueError("AWS_ENDPOINT_URL must be an HTTP(S) endpoint with a host and port")

    client = Minio(
        f"{endpoint.hostname}:{endpoint.port}",
        access_key=os.environ["AWS_ACCESS_KEY_ID"],
        secret_key=os.environ["AWS_SECRET_ACCESS_KEY"],
        secure=endpoint.scheme == "https",
        region=os.environ.get("AWS_REGION", "us-east-1"),
    )
    bucket = "mali-opd-warehouse"
    last_error = None
    for attempt in range(60):
        try:
            if not client.bucket_exists(bucket):
                client.make_bucket(bucket)
            break
        except Exception as error:
            last_error = error
            if attempt == 59:
                raise RuntimeError("RustFS warehouse bootstrap failed after retries") from last_error
            time.sleep(2)
    print(f"RustFS warehouse bucket is ready: {bucket}")


if __name__ == "__main__":
    main()
