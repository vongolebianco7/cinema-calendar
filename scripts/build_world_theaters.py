"""映画の舞台マップの「映画館」のうち日本以外: OpenStreetMapの全世界ファイルから抜き出した amenity=cinema を小さな静的ファイルにする。

元のファイルは手動で1回だけ作る（定期実行も地図サーバーへの問い合わせもしない）。公開配布のplanetファイルに osmium を使う:
  curl PLANET | osmium tags-filter -F pbf -R -o c.osm.pbf - nwr/amenity=cinema  →  osmium cat -f opl → c.opl.gz
  建物の角の点は osmium getid で取り出す → n.opl.gz
使い方: npm i @rapideditor/country-coder をしたフォルダで
  python3 build_world_theaters.py c.opl.gz n.opl.gz
出力: data/world-theaters.json（位置と系列）、data/world-theaters/<10度ごとの地域>.json（館名・国・公式サイト）
"""
import gzip, json, math, re, shutil, subprocess, sys, tempfile, unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# 系列: 鍵, 表示名, 点の色, 名前・ブランドの規則, 国（空ならどこでも）。アイコンは render_theater_icons.py の同じ鍵。色と形はCinelva独自で、各社のロゴや公式色ではない。
CHAINS = [
    ("amc", "AMC", "#e03243", r"^AMC\b", "US"), ("regal", "Regal", "#f0761e", r"^Regal\b|^Edwards (Theat|Cin)", "US"), ("cinemark", "Cinemark", "#3b74e0", r"^Cinemark|^Century Theat", ""),
    ("cineplexca", "Cineplex", "#f2b92a", r"Cineplex|^Galaxy Cinemas|^SilverCity|^Scotiabank Theatre", "CA"), ("cinepolis", "Cinépolis", "#2a97dd", r"^Cin[eé]polis", ""), ("cinemex", "Cinemex", "#d23aa6", r"^Cinemex", "MX US"),
    ("odeon", "ODEON", "#3b4bb0", r"^Odeon\b", "GB IE"), ("vue", "Vue", "#f0761e", r"^Vue\b|^Myvue", "GB IE NL DK DE"), ("cineworld", "Cineworld", "#e03243", r"^Cineworld", "GB IE JE"),
    ("pathe", "Pathé・Gaumont", "#f2b92a", r"^(Cin[eé]ma )?(Path[eé]|Gaumont)\b", "FR NL CH BE TN SN"), ("ugc", "UGC", "#3b4bb0", r"^UGC\b", "FR BE"), ("cgr", "CGR", "#d23aa6", r"^((Cin[eé]ma|M[eé]ga) )?(M[eé]ga )?CGR\b", "FR"),
    ("kinepolis", "Kinepolis", "#2a97dd", r"^Kinepolis", ""), ("uci", "UCI", "#8a4fd0", r"^UCI\b", ""), ("thespace", "The Space Cinema", "#1bb384", r"^The Space", "IT"),
    ("cineplexde", "Cineplex", "#f2b92a", r"^Cineplex\b", "DE"), ("cinestar", "CineStar", "#3b74e0", r"^Cine ?Star\b", "DE HR BA RS CZ SK BG"), ("cineplexx", "Cineplexx", "#e03243", r"^Cineplexx", ""),
    ("cinemacity", "Cinema City", "#f0761e", r"^Cinema City\b", "PL CZ SK HU RO BG"), ("multikino", "Multikino", "#d23aa6", r"^Multikino", "PL"), ("helios", "Helios", "#2a97dd", r"^(Kino )?Helios\b", "PL"),
    ("cinesa", "Cinesa", "#e03243", r"^Cinesa", "ES"), ("yelmo", "Yelmo", "#8a4fd0", r"Yelmo", "ES"),
    ("cgv", "CGV", "#e03243", r"CGV|씨지브이", ""), ("lotte", "Lotte Cinema", "#d23aa6", r"Lotte Cinema|롯데시네마", "KR VN"), ("megabox", "MEGABOX", "#8a4fd0", r"Megabox|메가박스", "KR"),
    ("wanda", "万達影城", "#3b74e0", r"万达", "CN"), ("xxi", "Cinema XXI", "#1bb384", r"\bXXI\b|Cineplex 21", "ID"), ("gsc", "GSC", "#f2b92a", r"^Golden Screen|^GSC\b", "MY VN KH"),
    ("pvr", "PVR INOX", "#f2b92a", r"^(PVR|INOX)\b", "IN LK"), ("hoyts", "HOYTS", "#8a4fd0", r"^Hoyts", "AU NZ"), ("event", "Event Cinemas", "#e03243", r"^Event Cinemas", "AU NZ FJ")]
# 見出しを付けない系列と、名前から複数スクリーンと分かる館。スクリーン数の記載がないときだけ使う。
BIG = re.compile(r"multiplex|multicine|multikino|megaplex|cineplex|cinemaxx|megarama|omniplex|showcase cinema|harkins|landmark cinemas|caribbean cinemas|b&b theatres|marcus|tgv cinemas|cineplanet|major cineplex|影城|cinema city|cinemas nos|ster[- ]kinekor|filmstaden|cines unidos|cinemaximum|cineverse|синема парк|каро\b|киномакс", re.I)


def decode(text): return re.sub(r"%([0-9a-fA-F]+)%", lambda m: chr(int(m.group(1), 16)), text)


def read(path):
    with gzip.open(path, "rt", encoding="utf-8") as f: yield from f


def theaters(cinemas, corners):
    spots = {}
    for line in read(corners):
        m = re.search(r" x(\S+) y(\S+)", line)
        if m: spots[line.split(" ", 1)[0]] = (float(m[2]), float(m[1]))
    for line in read(cinemas):
        m = re.search(r" T(\S+)", line); tags = {decode(k): decode(v) for k, v in (x.split("=", 1) for x in m[1].split(",") if "=" in x)} if m else {}
        if line[0] == "n": m = re.search(r" x(\S+) y(\S+)", line); at = (float(m[2]), float(m[1]))
        elif line[0] == "w":
            ids = re.findall(r"n\d+", line.split(" N", 1)[1].split(" ")[0]); known = [spots[i] for i in (ids[0], ids[len(ids) // 2]) if i in spots] if ids else []
            if not known: continue
            at = tuple(sum(p[n] for p in known) / len(known) for n in (0, 1))
        else: continue
        yield at, tags


def leave_out(t):
    age = re.match(r"\d+", t.get("min_age", ""))
    return (not t.get("name") or t.get("cinema") in ("erotic", "defunct") or age and int(age[0]) >= 18 or t.get("access") in ("private", "no")
            or t.get("disused") == "yes" or t.get("abandoned") == "yes" or t.get("opening_hours") in ("closed", "off") or t.get("end_date") or re.search(r"\b(porno?|erotic|sexkino|sex kino|adult (cinema|theat)|xxx)\b", t["name"], re.I))


def kind(t, country):
    for key, _, _, rule, where in CHAINS:
        if where and country not in where.split(): continue
        if any(re.search(rule, t.get(k, ""), re.I) for k in ("brand", "name", "name:en", "operator")): return key
    n = re.match(r"\d+", t.get("screen", ""))
    if n and int(n[0]): return "plex" if int(n[0]) >= 5 else "mini"
    return "plex" if BIG.search(" ".join(t.get(k, "") for k in ("brand", "name", "operator"))) else "other"


# 上映方式: 表示の順。日本（map_theater_formats.json）と同じ名前を使う。
FORMATS = {"IMAX": r"(?<![a-z])imax(?![a-z])", "Dolby Cinema": r"dolby cinema", "ScreenX": r"(?<![a-z])screen ?x(?![a-z])", "4DX": r"(?<![a-z0-9])4dx", "MX4D": r"mx4d", "Dolby Atmos": r"dolby atmos|杜比全景声"}
KEYS = {"IMAX": ("cinema:IMAX",), "Dolby Cinema": ("cinema:dolby_cinema", "cinem:dolby_cinema"), "4DX": ("cinema:4DX", "cinema:4dx"), "Dolby Atmos": ("cinema:dolby_atmos",)}


def formats_of(t):
    """OpenStreetMapに書かれている方式。「ない」と書かれていれば名前より優先する。"""
    text, found = " ".join(v for k, v in t.items() if k.startswith(("name", "alt_name", "official_name", "branch", "description"))), set()
    for f, rule in FORMATS.items():
        said = [t[k].lower() for k in KEYS.get(f, ()) if k in t]
        if any(v != "no" for v in said) or not said and re.search(rule, text, re.I): found.add(f)
    return found


def add_formats(rows):
    """ほかの一覧の方式を、同じ場所（250m以内、同じ系列を優先）または国と館名で結びつける。"""
    table = json.loads((ROOT / "data/world_theater_formats.json").read_text()); grid, lost = {}, []
    for r in rows: grid.setdefault((r["lat"] // 100, r["lng"] // 100), []).append(r)
    for name, lat, lng, found in table["overture"]["hits"]:
        a, b = round(lat * 1e4), round(lng * 1e4); own = next((c[0] for c in CHAINS if re.search(c[3], name, re.I)), None)
        near = [(math.hypot((r["lat"] - a) * 11.1, (r["lng"] - b) * 11.1 * math.cos(math.radians(lat))), r) for i in (-1, 0, 1) for j in (-1, 0, 1) for r in grid.get((a // 100 + i, b // 100 + j), [])]
        near = [(d + (150 if own and r["kind"] != own else 0), r) for d, r in near if d < 250]
        if near: min(near, key=lambda n: n[0])[1]["formats"].update(found)
    for f, lists in table["named"].items():
        for rule in (x for names in lists.values() for x in names):
            # 支店名のない館は「国|館名|緯度,経度」で、その場所から2km以内の同じ系列のいちばん近い館とする。
            land, name, *spot = re.split(r"\|(?=[^()]*(?:\(|$))", rule)
            if spot:
                a, b = (float(v) * 1e4 for v in spot[0].split(",")); chain = next(c[0] for c in CHAINS if re.search(c[3], name.replace(".*", " ").replace("é", "e"), re.I) or re.search(c[3], name, re.I))
                near = sorted(((math.hypot(r["lat"] - a, (r["lng"] - b) * math.cos(math.radians(a / 1e4))) * 11.1, r["line"][0], r) for r in rows if r["line"][3] == land and r["kind"] == chain), key=lambda n: n[0])
                home = [n[2] for n in near[:1] if n[0] < 2000]
            else: home = [r for r in rows if r["line"][3] == land and re.search(name, " ".join(r["line"][:3]), re.I)]
            if len(home) == 1: home[0]["formats"].add(f)
            else: lost.append((rule, f, [r["line"][0] for r in home]))
    print("not found or not unique:", lost)


def main(cinemas, corners):
    rows = [(at, t) for at, t in theaters(cinemas, corners) if not leave_out(t)]
    with tempfile.TemporaryDirectory() as d:
        (Path(d) / "at.json").write_text(json.dumps([[b, a] for (a, b), _ in rows]))
        code = "import fs from 'fs';import {iso1A2Code as c} from '@rapideditor/country-coder';console.log(JSON.stringify(JSON.parse(fs.readFileSync(process.argv[1])).map(p=>c(p,{level:'territory'})||c(p)||'')))"
        lands = json.loads(subprocess.run(["node", "--input-type=module", "-e", code, str(Path(d) / "at.json")], check=True, capture_output=True, text=True).stdout)
    plain = lambda s: re.sub(r"\W", "", unicodedata.normalize("NFKC", s)).lower()
    cells, seen = {}, {}
    for (at, t), land in zip(rows, lands):
        if land == "JP": continue  # 日本は movie-map-theaters.json
        lat, lng = (round(v * 1e4) for v in at); name = t["name"].strip(); branch = t.get("branch", "").strip()
        if branch and plain(branch) not in plain(name): name = f"{name} {branch}"; t = {k: v for k, v in t.items() if k not in ("name:ja", "name:en")}
        twins = seen.setdefault((plain(name), lat // 40, lng // 40), [])
        near = [p for a in (-1, 0, 1) for b in (-1, 0, 1) for p in seen.get((plain(name), lat // 40 + a, lng // 40 + b), [])]
        if any(math.hypot(lat - a, (lng - b) * math.cos(math.radians(at[0]))) < 30 for a, b in near): continue
        twins.append((lat, lng))
        site = t.get("website") or t.get("contact:website") or ""; site = site.split("#")[0].split("?")[0] if re.match(r"https://[\w.-]+(/[^\s\"<>]*)?$", site.split("?")[0].split("#")[0]) else ""
        line = [name, t.get("name:ja", ""), t.get("name:en", ""), land, site]
        cells.setdefault((lat // 100000, lng // 100000), []).append({"lat": lat, "lng": lng, "kind": kind(t, land), "line": line, "formats": formats_of(t)})
    add_formats([r for c in cells.values() for r in c])
    used = Counter(r["kind"] for c in cells.values() for r in c)
    kinds = ["plex", "mini", "other", *(c[0] for c in CHAINS if used[c[0]])]
    where, who, regions, last, screens = [], "", [], (0, 0), {f: [] for f in FORMATS}
    folder = ROOT / "data/world-theaters"; shutil.rmtree(folder, ignore_errors=True); folder.mkdir()
    for (a, b), rows in sorted(cells.items()):
        rows.sort(key=lambda r: (r["lat"], r["lng"])); key = f"{a * 10}_{b * 10}"; regions.append([key, len(rows)])
        for r in rows:
            for f in r["formats"]: screens[f].append(len(who))
            lat, lng, k = r["lat"], r["lng"], r["kind"]; where += [lat - last[0], lng - last[1]]; last = (lat, lng); who += chr(48 + kinds.index(k))
        (folder / f"{key}.json").write_text(json.dumps([r["line"] if r["line"][4] else r["line"][:4] for r in rows], ensure_ascii=False, separators=(",", ":")) + "\n")
    out = {"source": "OpenStreetMap contributors (ODbL 1.0)", "checked": "2026-12-28", "kinds": kinds, "chains": [[k, label, tint] for k, label, tint, *_ in CHAINS if used[k]], "formats": screens, "regions": regions, "who": who, "at": where}
    (ROOT / "data/world-theaters.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(len(who), "theaters", len(regions), "regions"); print(used.most_common()); print({f: len(v) for f, v in screens.items()})


if __name__ == "__main__": main(*sys.argv[1:3])
