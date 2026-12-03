#!/usr/bin/env python3
"""Weekly change detection for public event/venue pages already cited as sources.

Scope and safeguards (see COMPLIANCE.md and data/source_registry.json):

* Only URLs that are already cited as sources in the curated event data, on hosts
  enabled in quality/source-watch-allowlist.json, are requested. Nothing is crawled.
* robots.txt is checked through scripts/robots_guard.py before every request.
* Page text is never stored. Only a SHA-256 of the normalised visible text, the HTTP
  status and timestamps are kept, so no personal or confidential content can be retained.
* URLs with credentials, ports, query strings or account/checkout style paths are skipped,
  cookies are never sent, and redirects are followed only to another safe allowed URL.
* The run is paced, bounded in size and number, and never fails the build because a
  site is slow or unavailable: the previous good hash is kept.
"""
import argparse
import datetime as dt
import hashlib
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from robots_guard import RobotsBlocked, ensure_allowed  # noqa: E402

ALLOWLIST = ROOT / "quality" / "source-watch-allowlist.json"
REGISTRY = ROOT / "data" / "source_registry.json"
STATE = ROOT / "data" / "source-watch.json"
SOURCE_FILES = ["events", "outdoor-events", "revival_screenings", "special_screenings"]
# Paths that suggest accounts, personal data or transactions; never requested.
PERSONAL_PATH = re.compile(
    r"(login|logout|signin|signup|register|account|mypage|member|cart|checkout|order|payment|"
    r"purchase|reserve|ticket|inquiry|contact|form|admin|wp-admin|wp-login|download|private|user|profile)",
    re.I,
)
MAX_REDIRECTS = 3


def load_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def enabled_hosts(allowlist):
    return {host for host, row in allowlist["hosts"].items() if row.get("enabled")}


def require_registry_approval(allowlist, registry):
    """Stop unless the registry entry for this automation is explicitly approved."""
    source_id = allowlist["registry_source_id"]
    row = next((s for s in registry.get("sources", []) if s.get("id") == source_id), None)
    if not row or row.get("mode") != "approved":
        raise SystemExit(f"Source registry entry {source_id} is not approved; nothing was requested.")


def collect_urls(root=ROOT, names=SOURCE_FILES):
    urls = set()

    def walk(value):
        if isinstance(value, dict):
            for key, item in value.items():
                if isinstance(item, str) and item.startswith("http") and ("source" in key.lower() or key.lower() in {"url", "official_url"}):
                    urls.add(item.split("#")[0])
                else:
                    walk(item)
        elif isinstance(value, list):
            for item in value:
                walk(item)

    for name in names:
        path = Path(root) / "data" / f"{name}.json"
        if path.exists():
            walk(load_json(path))
    return sorted(urls)


def is_safe_url(url, hosts):
    parts = urllib.parse.urlsplit(url)
    if parts.scheme != "https" or parts.hostname not in hosts:
        return False
    if parts.username or parts.password or parts.port or parts.query:
        return False
    return not PERSONAL_PATH.search(parts.path)


def normalize_text(markup):
    """Visible text only: drop scripts, styles, comments and markup, then collapse whitespace."""
    markup = re.sub(r"<!--.*?-->", " ", markup, flags=re.S)
    markup = re.sub(r"<(script|style|noscript|template|svg)\b.*?</\1\s*>", " ", markup, flags=re.S | re.I)
    markup = re.sub(r"<head\b.*?</head\s*>", " ", markup, flags=re.S | re.I)
    text = html.unescape(re.sub(r"<[^>]+>", " ", markup))
    return re.sub(r"\s+", " ", text).strip()


def digest(markup):
    return hashlib.sha256(normalize_text(markup).encode("utf-8")).hexdigest()


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self, hosts):
        self.hosts = hosts
        self.count = 0

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        self.count += 1
        target = urllib.parse.urljoin(req.full_url, newurl).split("#")[0]
        if self.count > MAX_REDIRECTS or not is_safe_url(target, self.hosts):
            raise urllib.error.HTTPError(req.full_url, code, "redirect to a non-allowed URL", headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, target)


def make_fetcher(allowlist):
    hosts = enabled_hosts(allowlist)
    agent = allowlist["user_agent"]
    timeout, limit = allowlist["timeout_seconds"], allowlist["max_bytes"]

    def fetch(url, *, as_page=False):
        request = urllib.request.Request(url, headers={"User-Agent": agent, "Accept": "text/html,text/plain;q=0.8"})
        opener = urllib.request.build_opener(SafeRedirect(hosts))  # no cookie handler: nothing is stored or sent
        with opener.open(request, timeout=timeout) as response:
            if as_page and "html" not in (response.headers.get("Content-Type") or "").lower():
                raise ValueError("not an HTML page")
            body = response.read(limit + 1)
        if len(body) > limit:
            raise OverflowError("response too large")
        return body

    return fetch


def check_url(url, fetch):
    """Return (status, sha256_or_None) without ever keeping the page text."""
    try:
        ensure_allowed(url, lambda target: fetch(target))
    except RobotsBlocked:
        return "robots_blocked", None
    try:
        body = fetch(url, as_page=True)
    except urllib.error.HTTPError as error:
        return f"http_{error.code}", None
    except OverflowError:
        return "too_large", None
    except ValueError:
        return "not_html", None
    except Exception:  # network or TLS failure: keep the previous hash, retry next week
        return "unavailable", None
    return "ok", digest(body.decode("utf-8", errors="replace"))


def update_state(previous, results, now):
    entries, changed = {}, []
    for url, (status, sha) in results.items():
        old = previous.get(url, {})
        row = {"host": urllib.parse.urlsplit(url).hostname, "status": status, "checked_at": now}
        if status == "ok":
            row["sha256"] = sha
            if old.get("sha256") and old["sha256"] != sha:
                row["changed_at"] = now
                changed.append(url)
            elif old.get("changed_at"):
                row["changed_at"] = old["changed_at"]
            row["first_seen"] = old.get("first_seen", now)
        else:  # keep the last good hash so a temporary outage is not reported as a change
            for key in ("sha256", "changed_at", "first_seen"):
                if key in old:
                    row[key] = old[key]
        entries[url] = row
    return entries, changed


def report_markdown(changed, now):
    lines = [f"出典ページの更新を検出しました（{now[:10]}）。", "", "ページ本文は保存していません。内容を確認し、必要ならデータを手動で更新してください。", ""]
    lines += [f"- {url}" for url in changed]
    return "\n".join(lines) + "\n"


def run(root=ROOT, fetch=None, now=None, sleep=time.sleep):
    allowlist = load_json(root / "quality" / "source-watch-allowlist.json")
    require_registry_approval(allowlist, load_json(root / "data" / "source_registry.json"))
    hosts = enabled_hosts(allowlist)
    fetch = fetch or make_fetcher(allowlist)
    now = now or dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    urls = [u for u in collect_urls(root) if is_safe_url(u, hosts)][: allowlist["max_urls"]]
    state_path = root / "data" / "source-watch.json"
    previous = load_json(state_path).get("entries", {}) if state_path.exists() else {}
    results = {}
    for index, url in enumerate(urls):
        if index:
            sleep(allowlist["delay_seconds"])
        results[url] = check_url(url, fetch)
    entries, changed = update_state(previous, results, now)
    state = {"schema_version": 1, "generated_at": now, "checked": len(entries), "changed": changed, "entries": entries}
    return state, report_markdown(changed, now) if changed else ""


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", default="")
    args = parser.parse_args(argv)
    state, report = run()
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.report and report:
        Path(args.report).write_text(report, encoding="utf-8")
    print(f"Checked {state['checked']} public source pages; changed: {len(state['changed'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
