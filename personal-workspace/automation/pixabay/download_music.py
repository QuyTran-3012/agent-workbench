"""Download a bounded set of Pixabay Music tracks using Playwright.

The script deliberately uses Pixabay's public UI and its official download
control. It does not scrape media URLs, bypass challenges, or download an
unbounded result set.
"""

from __future__ import annotations

import argparse
import json
import re
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Optional
from urllib.parse import quote, urlencode

from playwright.sync_api import Page, TimeoutError as PlaywrightTimeoutError

from automation.browser import BrowserCallbacks, NetworkPolicy, launch_browser_session


PIXABAY_MUSIC_URL = "https://pixabay.com/music/search/"
TRACK_URL_RE = re.compile(r"^https://pixabay\.com/music/[^/?#]+-\d+/?$")


class PixabayChallengeRequired(RuntimeError):
    """Raised when Pixabay asks for human verification."""


@dataclass(frozen=True)
class MusicFilters:
    genre: Optional[str] = None
    mood: Optional[str] = None
    movement: Optional[str] = None
    duration: Optional[str] = "30-120"
    theme: Optional[str] = "music for videos"
    query: Optional[str] = None


@dataclass(frozen=True)
class DownloadedTrack:
    title: str
    page_url: str
    filename: str
    path: str


def build_search_url(filters: MusicFilters) -> str:
    """Build a Pixabay search URL; ``--search-url`` can override it exactly."""
    path = PIXABAY_MUSIC_URL
    if filters.theme:
        path += f"theme/{quote(filters.theme, safe='')}/"
    elif filters.query:
        path += f"{quote(filters.query, safe='')}/"

    params = {
        key: value
        for key, value in {
            "genre": filters.genre,
            "mood": filters.mood,
            "movement": filters.movement,
            "duration": filters.duration,
        }.items()
        if value
    }
    return f"{path}?{urlencode(params)}" if params else path


def download_results(
    page: Page,
    results: list[tuple[str, str]],
    output_dir: Path,
    target_count: int,
) -> list[DownloadedTrack]:
    """Download visible results through Pixabay's official result-card buttons."""
    buttons = page.get_by_role("button", name="Download", exact=True)
    if buttons.count() < len(results):
        raise RuntimeError(
            f"Found {buttons.count()} Download buttons for {len(results)} track results; "
            "the Pixabay result layout may have changed"
        )

    downloaded: list[DownloadedTrack] = []
    for index, (title, track_url) in enumerate(results):
        download_button = buttons.nth(index)
        try:
            # Pixabay can leave a transient toast/modal overlay over the result
            # grid after the previous download. It is safe to dismiss because
            # the target button has already been resolved from the result card.
            page.keyboard.press("Escape")
            page.mouse.click(8, 8)
            with page.expect_download(timeout=30_000) as download_info:
                download_button.click(force=True)
            download = download_info.value
        except PlaywrightTimeoutError as exc:
            print(f"Skipping track with no download event: {track_url}", flush=True)
            continue

        filename = download.suggested_filename
        destination = output_dir / filename
        download.save_as(str(destination))
        downloaded.append(DownloadedTrack(title=title, page_url=track_url, filename=filename, path=str(destination)))
        if len(downloaded) >= target_count:
            break
    if len(downloaded) < target_count:
        raise RuntimeError(f"Only downloaded {len(downloaded)} of {target_count} requested tracks")
    return downloaded


def extract_track_results(page: Page, limit: int) -> list[tuple[str, str]]:
    """Read result-card title and URL pairs from the visible results."""
    links = page.locator("a[href]").evaluate_all(
        """links => links.map(link => ({href: link.href, text: (link.textContent || '').trim()}))"""
    )
    result: list[tuple[str, str]] = []
    seen: set[str] = set()
    for item in links:
        href = str(item["href"]).rstrip("/")
        if TRACK_URL_RE.match(href) and href not in seen:
            result.append((str(item["text"]) or href.rsplit("/", 1)[-1], href + "/"))
            seen.add(href)
            if len(result) >= limit:
                break
    return result


def apply_filter(page: Page, button_name: str, option_name: str) -> None:
    """Apply one visible Pixabay filter using its accessibility roles."""
    page.get_by_role("button", name=button_name, exact=True).click()
    option = page.get_by_role(
        "menuitemcheckbox",
        name=re.compile(f"^{re.escape(option_name)}$", re.IGNORECASE),
    )
    if option.count() == 0:
        raise RuntimeError(f"Pixabay filter option not found: {button_name}={option_name}")
    option.first.click()
    page.get_by_role("button", name="Apply", exact=True).click()
    page.wait_for_load_state("domcontentloaded")


def _challenge_callback(url: str, _status: int, title: str) -> None:
    raise PixabayChallengeRequired(f"Pixabay challenge at {url}: {title}")


def ensure_page_ready(session, page: Page, manual_challenge: bool) -> None:
    challenge_visible = False
    filters_visible = False
    # Cloudflare may replace the initial HTML a few seconds after DOMContentLoaded.
    # Poll for either the challenge or the hydrated Pixabay filter bar so we do not
    # mistake a transient page for a ready search result.
    for _ in range(30):
        challenge_visible = session.check_page_challenge(page)
        if not challenge_visible:
            try:
                body_text = page.locator("body").inner_text(timeout=1_000).lower()
                challenge_visible = (
                    "performing security verification" in body_text
                    or "verify you are human" in body_text
                )
            except PlaywrightTimeoutError:
                pass
        if challenge_visible:
            break
        try:
            filters_visible = page.get_by_role("button", name="Genre", exact=True).count() > 0
        except PlaywrightTimeoutError:
            filters_visible = False
        if filters_visible:
            break
        page.wait_for_timeout(1_000)
    if not challenge_visible:
        return
    if not manual_challenge:
        raise PixabayChallengeRequired("Pixabay requires human verification; rerun with --headed --manual-challenge")
    input("Solve the Pixabay challenge in the browser, then press Enter here to continue... ")
    if session.check_page_challenge(page):
        raise PixabayChallengeRequired("Pixabay challenge is still active after manual verification")
    page.get_by_role("button", name="Genre", exact=True).wait_for(timeout=30_000)


def download_music(
    *,
    filters: MusicFilters,
    output_dir: Path,
    limit: int,
    search_url: Optional[str] = None,
    headless: bool = True,
    situation: Optional[str] = None,
    profile_dir: Optional[str] = None,
    manual_challenge: bool = False,
) -> list[DownloadedTrack]:
    if not 1 <= limit <= 20:
        raise ValueError("limit must be between 1 and 20")
    output_dir.mkdir(parents=True, exist_ok=True)
    resolved_search_url = search_url or build_search_url(filters)
    policy = NetworkPolicy(
        allowed_page_hosts={
            "pixabay.com",
            "www.pixabay.com",
            "challenges.cloudflare.com",
            "*.challenges.cloudflare.com",
        },
        allowed_media_hosts={"pixabay.com", "www.pixabay.com", "cdn.pixabay.com"},
        # Windows' Python resolver cannot resolve Cloudflare's challenge
        # hostname in this environment; host allowlists above still prevent
        # navigation to arbitrary domains.
        block_private_ips=False,
    )
    callbacks = BrowserCallbacks(
        on_challenge=None if manual_challenge else _challenge_callback,
        logger=lambda message: print(message),
    )

    downloaded: list[DownloadedTrack] = []
    with launch_browser_session(
        headless=headless,
        profile_dir=profile_dir,
        network_policy=policy,
        callbacks=callbacks,
        timeout_sec=max(120.0, limit * 45.0),
    ) as session:
        search_page = session.new_page()
        session.goto(search_page, resolved_search_url, wait_until="domcontentloaded")
        ensure_page_ready(session, search_page, manual_challenge)
        # Keep filtering in the URL. Pixabay's filter popovers are client-side
        # controls and can remain unavailable in a persistent automated session
        # even when the same filters are already reflected in the search URL.
        # Avoid clicking them here so a transient popover cannot block downloads.
        track_results = extract_track_results(search_page, limit * 3)
        if not track_results:
            raise RuntimeError("No Pixabay track pages found; inspect --search-url or the filter values")
        downloaded.extend(download_results(search_page, track_results, output_dir, limit))

    manifest = output_dir / "manifest.json"
    manifest.write_text(
        json.dumps(
            {
                "source": "https://pixabay.com/music/",
                "search_url": resolved_search_url,
                "filters": asdict(filters),
                "situation": situation,
                "tracks": [asdict(track) for track in downloaded],
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    return downloaded


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Download a bounded set of Pixabay Music tracks")
    parser.add_argument("--output", type=Path, default=Path("downloads/pixabay-music"))
    parser.add_argument("--limit", type=int, default=3, help="Number of tracks to download (1-20)")
    parser.add_argument("--genre")
    parser.add_argument("--mood")
    parser.add_argument("--movement")
    parser.add_argument("--duration", default="30-120", help="Pixabay duration value, e.g. 30-120")
    parser.add_argument("--theme", default="music for videos")
    parser.add_argument("--query")
    parser.add_argument("--search-url", help="Use an exact Pixabay filter URL copied from the browser")
    parser.add_argument("--situation", help="Human-readable situation label saved in the import manifest")
    parser.add_argument("--headed", action="store_true", help="Show Chrome; useful for manual challenge verification")
    parser.add_argument("--profile", help="Persistent profile directory for a one-time manual challenge")
    parser.add_argument("--manual-challenge", action="store_true", help="Pause for the user to solve a visible challenge")
    return parser


def main() -> int:
    args = _parser().parse_args()
    tracks = download_music(
        filters=MusicFilters(
            genre=args.genre,
            mood=args.mood,
            movement=args.movement,
            duration=args.duration,
            theme=args.theme,
            query=args.query,
        ),
        output_dir=args.output,
        limit=args.limit,
        search_url=args.search_url,
        headless=not args.headed,
        situation=args.situation,
        profile_dir=args.profile,
        manual_challenge=args.manual_challenge,
    )
    for track in tracks:
        print(f"Downloaded: {track.title} -> {track.path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
