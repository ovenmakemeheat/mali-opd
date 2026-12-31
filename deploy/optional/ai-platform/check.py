"""Check one recent trace across local services without printing credentials."""
import base64
import json
import os
from pathlib import Path
from urllib.request import Request, urlopen

config = Path(os.getenv("XDG_CONFIG_HOME", Path.home() / ".config")) / "mali-ai/platform.env"
keys = dict(line.split("=", 1) for line in config.read_text().splitlines())


def get(url, login=None):
    req = Request(url)
    if login:
        req.add_header("Authorization", "Basic " + base64.b64encode(login.encode()).decode())
    with urlopen(req, timeout=15) as response:
        return json.load(response)


grafana = "http://127.0.0.1:3391/api"
auth = "admin:" + keys["ADMIN_PASS"]
dashboard = get(grafana + "/dashboards/uid/mali-ai", auth)
print("Dashboard panels", len(dashboard["dashboard"]["panels"]))
metrics = get("http://127.0.0.1:3390/api/v1/query?query=mali_ai_requests_total")
if not metrics["data"]["result"]:
    raise RuntimeError("Missing request counters")
logs = get("http://127.0.0.1:3310/loki/api/v1/query_range?query=%7Bservice_name%3D%22mali-ai%22%7D")
ids = {json.loads(row[1])["trace_id"] for stream in logs["data"]["result"] for row in stream["values"]}
lf = keys["LF_PUBLIC"] + ":" + keys["LF_SECRET"]
traces = get("http://127.0.0.1:3300/api/public/traces", lf)
trace = next(t["id"] for t in traces["data"] if t["id"] in ids)
get(grafana + "/datasources/proxy/uid/tempo/api/traces/" + trace, auth)
print("Loki, Langfuse and Tempo matched", trace)
