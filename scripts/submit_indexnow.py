#!/usr/bin/env python3
"""Submit woongbts.kr pages to IndexNow (Bing, Naver, Yandex, Seznam).

IndexNow tells participating search engines that a URL changed right away,
instead of waiting for the next crawl. Ownership is proven by the plain text
key file kept at the site root: https://woongbts.kr/<key>.txt

Usage
  python scripts/submit_indexnow.py https://woongbts.kr/rates.html
  python scripts/submit_indexnow.py --from-git-diff HEAD~1 HEAD
  python scripts/submit_indexnow.py --from-sitemap
  python scripts/submit_indexnow.py --dry-run --from-git-diff HEAD~1 HEAD

Pages that are not meant for search results (noindex, 404, verification files)
are skipped. Delivery failures are printed as warnings and the exit code stays
0 unless --strict is given, so a search engine outage never blocks a deploy.
"""
import argparse
import json
import re
import subprocess
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

HOST = 'woongbts.kr'
SITE = 'https://' + HOST
ENDPOINT = 'https://api.indexnow.org/indexnow'
MAX_URLS_PER_REQUEST = 10000
ROOT = Path(__file__).resolve().parents[1]
KEY_FILE = re.compile(r'^[0-9a-f]{32}$')
VERIFICATION_PAGE = re.compile(r'^(google|naver|yandex|bing)[0-9a-zA-Z]+\.html$')
SKIP_PAGES = {'404.html', 'offline.html', 'sw.js'}


def find_key():
    """Read the IndexNow key from INDEXNOW_KEY or the root <key>.txt file."""
    import os
    env = os.environ.get('INDEXNOW_KEY', '').strip().lower()
    if env:
        return env
    for path in sorted(ROOT.glob('*.txt')):
        if KEY_FILE.match(path.stem) and path.read_text(encoding='utf-8').strip() == path.stem:
            return path.stem
    return ''


def path_to_url(path):
    """Map a repository html path to its public URL, or None when not public."""
    path = path.strip().lstrip('./')
    if not path or not path.endswith('.html'):
        return None
    if path in SKIP_PAGES or VERIFICATION_PAGE.match(path) or KEY_FILE.match(Path(path).stem):
        return None
    if path == 'index.html':
        return SITE + '/'
    if path.endswith('/index.html'):
        return SITE + '/' + path[:-len('index.html')]
    return SITE + '/' + path


def is_noindex(path):
    try:
        head = (ROOT / path).read_text(encoding='utf-8', errors='ignore')[:20000]
    except OSError:
        return False
    return re.search(r'<meta[^>]+name=["\']robots["\'][^>]*noindex', head, re.I) is not None


def git_changed_pages(revs):
    cmd = ['git', 'diff', '--name-only', '--diff-filter=AM', '--']
    if len(revs) == 1:
        cmd = ['git', 'diff', '--name-only', '--diff-filter=AM', revs[0], '--']
    else:
        cmd = ['git', 'diff', '--name-only', '--diff-filter=AM', revs[0], revs[1], '--']
    out = subprocess.run(cmd, cwd=ROOT, text=True, capture_output=True)
    if out.returncode != 0:
        raise SystemExit('git diff failed: ' + out.stderr.strip())
    return [line for line in out.stdout.splitlines() if line.strip()]


def sitemap_urls():
    urls = []
    for name in ('sitemap.xml', 'rental/sitemap.xml', 'rental/food-disposer-sitemap.xml'):
        path = ROOT / name
        if not path.is_file():
            continue
        tree = ET.parse(path)
        for loc in tree.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc'):
            if loc.text and loc.text.strip().startswith(SITE):
                urls.append(loc.text.strip())
    return urls


def collect_urls(args):
    urls, seen = [], set()

    def add(url):
        if url and url not in seen and url.startswith(SITE):
            seen.add(url)
            urls.append(url)

    for raw in args.urls:
        add(raw.strip())
    if args.from_git_diff:
        for path in git_changed_pages(args.from_git_diff):
            if is_noindex(path):
                print('skip (noindex): ' + path)
                continue
            add(path_to_url(path))
    if args.from_sitemap:
        for url in sitemap_urls():
            add(url)
    return urls


def key_check(key, timeout):
    """Make sure the key file is already live before submitting URLs."""
    url = SITE + '/' + key + '.txt'
    try:
        with urllib.request.urlopen(url, timeout=timeout) as response:
            body = response.read(200).decode('utf-8', 'ignore').strip()
        return body == key, url
    except (urllib.error.URLError, OSError) as exc:
        return False, f'{url} ({exc})'


def submit(urls, key, timeout):
    payload = {
        'host': HOST,
        'key': key,
        'keyLocation': SITE + '/' + key + '.txt',
        'urlList': urls,
    }
    data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    request = urllib.request.Request(
        ENDPOINT,
        data=data,
        headers={'Content-Type': 'application/json; charset=utf-8', 'User-Agent': 'woongbts-indexnow/1.0'},
        method='POST',
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.status, response.read(500).decode('utf-8', 'ignore')


def main():
    parser = argparse.ArgumentParser(description='Submit URLs to IndexNow.')
    parser.add_argument('urls', nargs='*', help='absolute https://woongbts.kr/... URLs')
    parser.add_argument('--from-git-diff', nargs='+', metavar='REV',
                        help='pages added or modified between two revisions (default: the last commit)')
    parser.add_argument('--from-sitemap', action='store_true', help='every URL in the site sitemaps')
    parser.add_argument('--dry-run', action='store_true', help='print the request instead of sending it')
    parser.add_argument('--strict', action='store_true', help='exit non-zero when submission fails')
    parser.add_argument('--no-key-check', action='store_true', help='skip the live key file check')
    parser.add_argument('--timeout', type=int, default=20)
    args = parser.parse_args()

    if not (args.urls or args.from_git_diff or args.from_sitemap):
        parser.error('give URLs, --from-git-diff or --from-sitemap')

    key = find_key()
    if not key:
        message = 'IndexNow key not found: add <32-hex>.txt at the site root or set INDEXNOW_KEY'
        print('warning: ' + message)
        return 1 if args.strict else 0

    urls = collect_urls(args)
    if not urls:
        print('No public page changed; nothing to submit.')
        return 0
    if len(urls) > MAX_URLS_PER_REQUEST:
        print(f'warning: {len(urls)} URLs, IndexNow allows {MAX_URLS_PER_REQUEST} per request')
        urls = urls[:MAX_URLS_PER_REQUEST]

    print(f'{len(urls)} URL(s) to submit:')
    for url in urls:
        print('  ' + url)
    if args.dry_run:
        print(json.dumps({'host': HOST, 'key': key, 'keyLocation': SITE + '/' + key + '.txt',
                          'urlList': urls}, ensure_ascii=False, indent=2))
        return 0

    if not args.no_key_check:
        live, where = key_check(key, args.timeout)
        if not live:
            print(f'warning: key file not reachable yet at {where}; submission may be rejected')

    try:
        status, body = submit(urls, key, args.timeout)
    except urllib.error.HTTPError as exc:
        print(f'warning: IndexNow returned HTTP {exc.code} {exc.reason}')
        return 1 if args.strict else 0
    except (urllib.error.URLError, OSError) as exc:
        print(f'warning: IndexNow request failed: {exc}')
        return 1 if args.strict else 0

    # 200 = accepted, 202 = accepted with key validation pending.
    print(f'IndexNow responded HTTP {status} {body.strip()}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
