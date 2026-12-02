"""robots.txt guard for owner-approved schedule collection.

COMPLIANCE.md and data/source_registry.json require collection to stop when a
site's robots policy prohibits it. This module checks robots.txt before any
schedule page is requested. A prohibited or unreadable policy stops the run so
the previously verified snapshot is kept.
"""
import urllib.error
import urllib.parse
import urllib.robotparser

ROBOTS_AGENT = "Cinelva"


class RobotsBlocked(RuntimeError):
    """Raised when collection must not proceed."""


def robots_url_for(url):
    parts = urllib.parse.urlsplit(url)
    return f"{parts.scheme}://{parts.netloc}/robots.txt"


def allowed_by_robots_text(text, url, agent=ROBOTS_AGENT):
    parser = urllib.robotparser.RobotFileParser()
    parser.parse(text.splitlines())
    return parser.can_fetch(agent, url)


def ensure_allowed(url, fetch, agent=ROBOTS_AGENT):
    """Raise RobotsBlocked unless robots.txt permits fetching ``url``.

    ``fetch`` takes a URL and returns bytes (raising urllib errors on failure).
    A missing robots.txt (404/410) means no restriction. Access-denied responses
    (401/403) and unreadable policies stop collection conservatively.
    """
    robots = robots_url_for(url)
    try:
        body = fetch(robots)
    except urllib.error.HTTPError as e:
        if e.code in (404, 410):
            return True
        raise RobotsBlocked(f"robots.txt at {robots} returned HTTP {e.code}; not collecting") from e
    except Exception as e:  # network failure: do not guess
        raise RobotsBlocked(f"robots.txt at {robots} could not be read ({e}); not collecting") from e
    text = body.decode("utf-8", errors="replace")
    if not allowed_by_robots_text(text, url, agent):
        raise RobotsBlocked(f"robots.txt at {robots} disallows {url} for {agent}; collection stopped")
    return True
