#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
RUN CAL — 데이터 검증 & 정적 빌드 스크립트 (외부 패키지 없음, Python 3.8+)

하는 일
  1. data/races.json, data/partners.json 스키마 검증 (--check 로 검증만 가능)
  2. data/races.data.js, data/partners.data.js 생성 (index.html 이 file:// 에서도 동작하도록)
  3. index.html 의 BUILD:JSONLD / BUILD:STATIC 마커 사이에 SEO 콘텐츠(JSON-LD, noscript 목록) 주입
  4. sitemap.xml, robots.txt 갱신

사용법
  python3 scripts/build.py                     # 검증 + 빌드
  python3 scripts/build.py --check             # 검증만 (오류가 있으면 exit code 1)
  python3 scripts/build.py --site-url https://내도메인.com
"""
import argparse
import datetime
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RACES_JSON = ROOT / "data" / "races.json"
PARTNERS_JSON = ROOT / "data" / "partners.json"
INDEX_HTML = ROOT / "index.html"
SITEMAP = ROOT / "sitemap.xml"
ROBOTS = ROOT / "robots.txt"
DEFAULT_SITE_URL = "https://minsuk6474-tech.github.io/marathon-calendar"

STATUSES = {"접수중", "접수예정", "마감", "미정"}
DISTANCES = {"Full", "Half", "10K", "5K", "32K", "31K", "30K", "3K", "3.5K", "4K", "6K", "미정"}
REQUIRED_FIELDS = [
    "id", "name", "date", "region", "city", "distances",
    "registration_status", "registration_period", "fee", "official_url",
]
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def parse_iso(s):
    return datetime.date.fromisoformat(s)


def validate(data, partners):
    errors, warnings = [], []
    meta = data.get("meta", {})
    races = data.get("races", [])
    if not isinstance(races, list) or not races:
        errors.append("races 배열이 비어 있습니다.")
        return errors, warnings

    updated_at = meta.get("updated_at", "")
    today = None
    if ISO_DATE.match(updated_at):
        today = parse_iso(updated_at)
    else:
        warnings.append("meta.updated_at 이 YYYY-MM-DD 형식이 아닙니다.")

    seen_ids = set()
    for i, r in enumerate(races):
        label = f"[{i}] {r.get('id', '(id 없음)')}"
        for f in REQUIRED_FIELDS:
            if f not in r or r[f] in (None, "", []):
                errors.append(f"{label}: 필수 필드 '{f}' 누락")
        rid = r.get("id", "")
        if rid in seen_ids:
            errors.append(f"{label}: id 중복")
        seen_ids.add(rid)
        if rid and not SLUG.match(rid):
            errors.append(f"{label}: id 는 영문 소문자·숫자·하이픈만 허용")

        date = r.get("date", "")
        if date != "미정":
            if not ISO_DATE.match(date):
                errors.append(f"{label}: date 는 YYYY-MM-DD 또는 '미정'")
            else:
                try:
                    d = parse_iso(date)
                    if today and abs((d - today).days) > 400:
                        warnings.append(f"{label}: 대회일 {date} 이 기준일과 400일 이상 차이")
                except ValueError:
                    errors.append(f"{label}: date 가 유효한 날짜가 아님 ({date})")
            end = r.get("end_date")
            if end:
                if not ISO_DATE.match(end):
                    errors.append(f"{label}: end_date 형식 오류")
                elif ISO_DATE.match(date) and end < date:
                    errors.append(f"{label}: end_date 가 date 보다 앞섬")

        st = r.get("registration_status", "")
        if st not in STATUSES:
            errors.append(f"{label}: registration_status '{st}' 는 허용 값({sorted(STATUSES)})이 아님")

        dists = r.get("distances", [])
        if not isinstance(dists, list) or not dists:
            errors.append(f"{label}: distances 는 비어 있지 않은 배열이어야 함")
        else:
            for dd in dists:
                if dd not in DISTANCES:
                    errors.append(f"{label}: distances '{dd}' 는 허용 값({sorted(DISTANCES)})이 아님")

        url = r.get("official_url", "")
        if not (url.startswith("http://") or url.startswith("https://")):
            errors.append(f"{label}: official_url 은 http(s) URL 이어야 함")

        for k in ("registration_open", "registration_close"):
            v = r.get(k)
            if v is not None and not ISO_DATE.match(str(v)):
                errors.append(f"{label}: {k} 는 YYYY-MM-DD 또는 null")
        op, cl = r.get("registration_open"), r.get("registration_close")
        if op and cl and ISO_DATE.match(str(op)) and ISO_DATE.match(str(cl)) and cl < op:
            errors.append(f"{label}: registration_close 가 registration_open 보다 앞섬")

        # 기준일 기준 접수중인데 마감일이 이미 지난 경우 → 경고 (상태 갱신 필요)
        if today and st == "접수중" and cl and ISO_DATE.match(str(cl)):
            if parse_iso(cl) < today:
                warnings.append(f"{label}: 상태가 '접수중'이지만 registration_close({cl})가 기준일 이전 — 상태 갱신 확인")

    # partners
    items = (partners or {}).get("items", [])
    if not items:
        errors.append("partners.json items 가 비어 있습니다.")
    p_ids = set()
    for it in items:
        pid = it.get("id", "")
        if pid in p_ids:
            errors.append(f"partners: id 중복 ({pid})")
        p_ids.add(pid)
        for f in ("id", "emoji", "title", "desc", "tags", "cta", "url"):
            if f not in it:
                errors.append(f"partners[{pid}]: 필드 '{f}' 누락")
        if it.get("url") and not re.match(r"^https?://", it["url"]):
            errors.append(f"partners[{pid}]: url 은 빈 문자열 또는 http(s) URL")

    return errors, warnings


def write_js(path: Path, var_name: str, payload):
    text = (
        "/* 자동 생성 파일 — data/*.json 을 수정한 뒤 scripts/build.py 를 실행하세요. 직접 편집하지 마세요. */\n"
        "window.%s = %s;\n" % (var_name, json.dumps(payload, ensure_ascii=False, indent=2))
    )
    path.write_text(text, encoding="utf-8")


def build_jsonld(data, site_url):
    meta = data.get("meta", {})
    races = data.get("races", [])
    items = []
    pos = 0
    for r in races:
        if r.get("date") == "미정":
            continue
        pos += 1
        event = {
            "@type": "SportsEvent",
            "name": r["name"],
            "startDate": r["date"],
            "eventStatus": "https://schema.org/EventScheduled",
            "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
            "location": {
                "@type": "Place",
                "name": r.get("venue") or r.get("city"),
                "address": {
                    "@type": "PostalAddress",
                    "addressRegion": r.get("region"),
                    "addressLocality": r.get("city"),
                    "addressCountry": "KR",
                },
            },
            "url": r.get("official_url"),
            "description": "%s · %s · 접수: %s · 참가비: %s" % (
                r.get("venue", ""), " / ".join(r.get("distances", [])),
                r.get("registration_period", ""), r.get("fee", ""),
            ),
        }
        if r.get("end_date"):
            event["endDate"] = r["end_date"]
        items.append({"@type": "ListItem", "position": pos, "item": event})
    obj = {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": meta.get("title", "전국 러닝·마라톤 대회 캘린더"),
        "description": meta.get("source_note", ""),
        "url": site_url + "/",
        "dateModified": meta.get("updated_at", ""),
        "numberOfItems": len(items),
        "itemListElement": items,
    }
    body = json.dumps(obj, ensure_ascii=False, indent=2).replace("</", "<\\/")
    return '<script type="application/ld+json">\n%s\n</script>' % body


def build_static(data):
    races = data.get("races", [])
    lines = ["<ul>"]
    for r in races:
        date = r["date"] if r["date"] != "미정" else (r.get("date_text") or "미정")
        lines.append(
            "  <li><strong>%s</strong> — %s · %s %s · %s · 접수: %s · 참가비: %s · "
            '<a href="%s" rel="noopener noreferrer">공식 접수처</a></li>'
            % (
                r["name"], date, r.get("region", ""), r.get("city", ""),
                r.get("registration_status", ""), r.get("registration_period", ""),
                r.get("fee", ""), r.get("official_url", ""),
            )
        )
    lines.append("</ul>")
    return "\n".join(lines)


def inject_between(html, start_marker, end_marker, content):
    pattern = re.compile(re.escape(start_marker) + r".*?" + re.escape(end_marker), re.S)
    if not pattern.search(html):
        raise RuntimeError("index.html 에서 마커를 찾지 못했습니다: %s / %s" % (start_marker, end_marker))
    block = start_marker + "\n" + content + "\n" + end_marker
    return pattern.sub(lambda _m: block, html, count=1)


def write_sitemap(data, site_url):
    meta = data.get("meta", {})
    lastmod = meta.get("updated_at", datetime.date.today().isoformat())
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        "  <url>\n"
        "    <loc>%s/</loc>\n"
        "    <lastmod>%s</lastmod>\n"
        "    <changefreq>daily</changefreq>\n"
        "    <priority>1.0</priority>\n"
        "  </url>\n"
        "</urlset>\n" % (site_url.rstrip("/"), lastmod)
    )
    SITEMAP.write_text(xml, encoding="utf-8")


def write_robots(site_url):
    txt = (
        "User-agent: *\n"
        "Allow: /\n"
        "\n"
        "Sitemap: %s/sitemap.xml\n" % site_url.rstrip("/")
    )
    ROBOTS.write_text(txt, encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description="RUN CAL 데이터 검증 및 정적 빌드")
    ap.add_argument("--check", action="store_true", help="검증만 하고 파일을 쓰지 않음")
    ap.add_argument("--site-url", default=DEFAULT_SITE_URL, help="배포 도메인 (기본: %s)" % DEFAULT_SITE_URL)
    args = ap.parse_args()
    site_url = args.site_url.rstrip("/")

    try:
        data = json.loads(RACES_JSON.read_text(encoding="utf-8"))
        partners = json.loads(PARTNERS_JSON.read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        print("JSON 파싱 실패:", e)
        return 1

    errors, warnings = validate(data, partners)
    for w in warnings:
        print("경고:", w)
    if errors:
        for e in errors:
            print("오류:", e)
        print("\n검증 실패: 오류 %d건" % len(errors))
        return 1
    print("검증 통과: 대회 %d개, 준비물 %d개" % (len(data["races"]), len(partners["items"])))

    if args.check:
        return 0

    # 1) JS 데이터
    write_js(ROOT / "data" / "races.data.js", "RACES_DATA", data)
    write_js(ROOT / "data" / "partners.data.js", "PARTNERS_DATA", partners)

    # 2) index.html 주입
    html = INDEX_HTML.read_text(encoding="utf-8")
    html = inject_between(html, "<!-- BUILD:JSONLD:START -->", "<!-- BUILD:JSONLD:END -->", build_jsonld(data, site_url))
    html = inject_between(html, "<!-- BUILD:STATIC:START -->", "<!-- BUILD:STATIC:END -->", build_static(data))
    INDEX_HTML.write_text(html, encoding="utf-8")

    # 3) sitemap / robots
    write_sitemap(data, site_url)
    write_robots(site_url)

    # 4) 요약
    races = data["races"]
    by_status = {}
    by_month = {}
    for r in races:
        by_status[r["registration_status"]] = by_status.get(r["registration_status"], 0) + 1
        key = r["date"][:7] if r["date"] != "미정" else "미정"
        by_month[key] = by_month.get(key, 0) + 1
    print("빌드 완료 → data/races.data.js, data/partners.data.js, index.html(JSON-LD·정적 목록), sitemap.xml, robots.txt")
    print("접수 상태:", ", ".join("%s %d" % (k, v) for k, v in sorted(by_status.items())))
    print("월별:", ", ".join("%s %d" % (k, v) for k, v in sorted(by_month.items())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
