"""映画の舞台マップの「映画館」: OpenStreetMapの映画館データ（リポジトリ内の静的データ）と上映方式の一覧を1つの小さなファイルにまとめる。

外部へのアクセスはしない。OSMに支店名がない館は、BRANCHESの座標（約1.5km以内・同じ系列）で館名を補う。
"""
import json, math, re, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# 映画館として紹介できないもの: ホールや施設内の上映室、米軍基地内、成人向け、閉館が分かっているもの。
LEAVE_OUT = set("""橋本体育館 Snoopy Studios 大門ビル TSUTAYA シネマ4-D ミッキーのフィルハーマジック レクチャーシアター ラグナシア 360°3Dシアター
サヒメルプラネタリウム プラバホール視聴覚室 メテオミュージアム 出雲かんべの里 民話館 安来市総合文化ホールアルテピア 島根県民会館中ホール 松江テルサドームシアター
玉造温泉ゆ～ゆ コンベンションホール しいの実シアター 星空探検館スペーシア イオンファミリーシアター アルヴェシアター コスモシアター ハイビジョンシアター HACK オルフェウス Mixalive TOKYO
Keystone Theater Schwab Theater Theater Benny Decker Theater Fleet Theater Showboat Theater 在日米軍針尾村映画館 Cinema
千本日活 尼崎パレス 福原国際東映 オークラシアター 上野オークラ劇場 上野オークラ劇場2 上野特選劇場 新世界 東映 新世界国際劇場 光音座 駅前パレス 駅前ロマン 小倉名画座 別府南映劇場 中央映画劇場 SJK劇場 光劇場 春日井ユニオン劇場 鶴城映劇
名古屋シネマテーク ギンレイホール Cinemarise 吉祥寺プラザ 横浜ニューテアトル メディアージュ 丸の内TOEI 相鉄ムービル 旧千歳座 文化映像館 元映画館 朝日座 大門ビル 住友上歌志内砿上歌会館 鳥取シネマ ユジク Uplink まちのば""".split("\n"))
LEAVE_OUT = {n.strip() for line in LEAVE_OUT for n in ([line] if line.strip() in {"新世界 東映"} else line.split(" "))} | {
    "Snoopy Studios", "Mixalive TOKYO", "Keystone Theater", "Schwab Theater", "Benny Decker Theater", "Fleet Theater", "Showboat Theater", "新世界 東映",
    "ラグナシア 360°3Dシアター", "出雲かんべの里 民話館", "玉造温泉ゆ～ゆ コンベンションホール"}
CHAINS = [("TOHO", r"toho|TOHO"), ("イオンシネマ", r"イオンシネマ|aeon"), ("109シネマズ", r"^109"), ("MOVIX", r"movix|ムービックス"),
          ("ユナイテッド・シネマ", r"ユナイ.?[テデ]ッド|シネプレックス"), ("シネマサンシャイン", r"サンシャイン"), ("T・ジョイ", r"T.?[・\- ]?(ジョイ|joy)"), ("USシネマ", r"USシネマ")]
BRANCHES = """イオンシネマ 34.737,136.519 津|35.071,136.663 桑名|34.872,136.531 鈴鹿|34.724,135.791 高の原|34.962,135.707 京都桂川|33.301,130.281 佐賀大和|34.908,135.186 三田ウッディタウン|34.748,134.861 加古川|34.681,134.938 明石|43.183,141.025 小樽|43.009,144.403 釧路|43.809,143.875 北見|43.764,142.357 旭川駅前|35.655,140.030 幕張新都心|36.143,139.540 羽生|35.923,139.610 大宮|35.860,139.514 ウニクス南古谷|36.146,139.379 熊谷|35.878,139.826 越谷レイクタウン|34.379,135.267 りんくう泉南|34.277,135.149 和歌山|34.751,135.581 大日|34.674,135.501 シアタス心斎橋|38.163,140.896 名取|38.324,140.973 新利府|36.643,136.948 となみ|34.053,131.570 防府|38.816,139.837 三川|38.343,140.362 天童|35.392,136.821 各務原|35.349,137.155 土岐|34.661,133.918 岡山|34.385,132.476 広島|34.409,132.396 西風新都|34.061,134.573 徳島|34.043,132.961 今治新都市|34.939,137.163 岡崎|35.053,136.948 大高|35.087,137.158 豊田KiTARA|37.651,138.936 県央|35.770,139.661 板橋|35.623,139.426 多摩センター|35.693,139.927 市川妙典|35.747,139.385 むさし村山|35.653,139.542 シアタス調布|35.683,139.340 八王子滝山|35.121,136.104 近江八幡|32.739,130.743 熊本|36.580,136.650 金沢フォーラス|36.395,136.465 新小松|35.553,139.580 港北ニュータウン|35.335,139.409 茅ヶ崎|35.603,139.507 新百合ヶ丘|35.454,139.639 みなとみらい|33.896,130.820 戸畑|39.436,140.510 大曲|36.293,139.400 太田|35.945,139.992 守谷|36.192,139.989 下妻|36.232,137.979 松本|40.835,140.702 新青森|34.308,133.810 宇多津|34.252,133.929 綾川|34.346,134.072 高松東
TOHO 34.781,135.425 伊丹|43.055,141.353 すすきの|35.718,139.934 市川コルトンプラザ|35.687,139.988 ららぽーと船橋|35.832,140.013 柏|35.871,139.926 流山おおたかの森|35.729,140.073 八千代緑が丘|33.189,131.583 大分わさだ|34.525,135.458 鳳|34.479,135.500 泉北|34.731,135.584 ららぽーと門真|34.666,135.501 なんば|34.591,135.543 セブンパーク天美|38.259,140.879 仙台|36.725,137.016 高岡|36.663,137.173 ファボーレ富山|35.622,138.527 甲府|34.603,133.940 岡南|33.953,133.270 新居浜|35.175,136.746 津島|35.701,139.816 錦糸町 オリナス|35.696,139.815 錦糸町 楽天地|35.660,139.729 六本木ヒルズ|35.707,139.773 上野|35.673,139.759 日比谷|35.732,139.715 池袋|35.615,139.381 南大沢|35.671,139.481 府中|35.695,139.702 新宿|35.659,139.699 渋谷|32.598,130.704 宇城|35.407,139.595 上大岡|35.532,139.700 川崎|35.516,139.567 ららぽーと横浜|33.767,130.751 直方|33.755,130.495 福津|39.663,140.160 秋田|36.400,138.243 上田|36.404,140.589 ひたちなか|34.796,137.761 サンストリート浜北|31.570,130.565 与次郎
109シネマズ 34.968,136.617 四日市|33.251,130.320 佐賀|34.806,135.534 大阪エキスポシティ|34.832,135.488 箕面|38.365,140.876 富谷|34.376,132.394 広島|35.162,136.885 名古屋|35.667,139.804 木場|35.611,139.630 二子玉川|35.510,139.470 グランベリーパーク|35.339,139.446 湘南|35.544,139.573 港北|35.405,139.484 ゆめが丘|35.533,139.697 川崎
MOVIX 35.807,139.714 川口|34.605,133.745 倉敷|35.093,137.078 三好|36.492,139.908 宇都宮|38.227,140.877 仙台|36.338,139.233 伊勢崎|36.088,140.084 つくば|34.397,132.476 広島駅
ユナイテッド・シネマ 35.818,139.933 松戸|35.904,139.515 ウニクス川越|35.950,139.412 わかば|35.858,139.660 浦和|35.978,139.756 春日部|35.817,139.549 新座|36.238,139.154 ウニクス上里|34.467,135.371 岸和田|43.064,141.363 札幌|37.898,139.029 新潟|35.655,139.792 豊洲|36.380,139.077 前橋|26.263,127.700 PARCO CITY 浦添|33.589,130.411 キャナルシティ13|35.742,139.649 としまえん|36.590,136.659 金沢|33.884,130.889 小倉|35.650,140.042 幕張
T・ジョイ 35.466,139.622 横浜|33.886,130.874 リバーウォーク北九州|33.590,130.420 博多|33.320,130.543 久留米
シネマサンシャイン 35.723,140.156 ユーカリが丘|33.950,130.923 下関|35.731,139.716 池袋|33.630,130.685 飯塚
USシネマ 35.807,140.153 千葉ニュータウン"""
# 表示のまとまり。ボタンの並びと同じ。
GROUPS = {"IMAX": "imax", "IMAXレーザー": "imax", "IMAX GT": "imax", "Dolby Cinema": "dolby", "4DX": "4d", "MX4D": "4d", "SCREENX": "screenx"}

# 地図のアイコンの系列。どれにも当てはまらない館は mini。
KINDS = [("toho", r"^TOHO"), ("aeon", r"^イオンシネマ"), ("109", r"^109"), ("movix", r"^MOVIX|^新宿ピカデリー|^丸の内ピカデリー|^なんばパークス|^大阪ステーションシティ"),
         ("united", r"^ユナイ|^シネプレックス"), ("sunshine", r"サンシャイン"), ("tjoy", r"^T・ジョイ|バルト|^横浜ブルク|^こうのすシネマ|ミッテ10")]
def kind(name): return next((k for k, rule in KINDS if re.search(rule, name)), "mini")
def near(a, b, c, d): return math.hypot((a - c) * 111, (b - d) * 111 * math.cos(math.radians(a)))
def plain(text): return re.sub(r"\(.*?\)|[\s・\-]", "", unicodedata.normalize("NFKC", text)).replace("ローソン", "").lower()
BARE = r"(TOHO|Toho) ?(シネマズ?|Cinemas)|イオンシネマ|Aeoncinema|109シネマズ|MOVIX|ユナイ.*シネマ|ローソン.*シネマ|T.?JOY|Tジョイ|T・ジョイ|USシネマ|シネマサンシャイン"
def chain(name):
    name = unicodedata.normalize("NFKC", name)
    return next((c for c, rule in CHAINS if re.search(rule, name, re.I)), None)

def main():
    branches = []
    for line in BRANCHES.splitlines():
        head, rest = line.split(" ", 1)
        for spot in rest.split("|"):
            at, name = spot.split(" ", 1); lat, lng = map(float, at.split(",")); branches.append((head, lat, lng, name))
    rows, left, unnamed = [], [], []
    for t in json.loads((ROOT / "data/theaters_osm.json").read_text())["theaters"]:
        name, lat, lng = unicodedata.normalize("NFKC", t["name"]).strip(), t["lat"], t["lon"]
        if t["name"].strip() in LEAVE_OUT or name in LEAVE_OUT: left.append(name); continue
        c = chain(name)
        if c:
            known = min((b for b in branches if b[0] == c), key=lambda b: near(lat, lng, b[1], b[2]), default=None)
            if known and near(lat, lng, known[1], known[2]) < 0.35:
                title = {"TOHO": "TOHOシネマズ "}.get(c, c)
                name = ("グランドシネマサンシャイン " if c == "シネマサンシャイン" and known[3] == "池袋" else title) + known[3]
                if c == "ユナイテッド・シネマ" and known[3] == "幕張": name = "シネプレックス幕張"
            elif re.fullmatch(BARE, name): unnamed.append((name, t["prefecture"], lat, lng))
        name = {"イオンシネマ新潟南": "イオンシネマ新潟亀田インター", "シネプレックス小倉": "ユナイテッド・シネマ小倉"}.get(re.sub(r" *\([^)]*\)", "", name), re.sub(r" *\([^)]*\)", "", name))
        pref = "千葉県" if name == "イオンシネマ市川妙典" else t["prefecture"]
        site = t.get("website") or ""
        site = site if re.match(r"https://", site) and "hlo.tohotheater" not in site and "shop.aeon" not in site else ""
        twin = next((r for r in rows if near(lat, lng, r["lat"], r["lng"]) < 0.4 and (plain(r["name"]) in plain(name) or plain(name) in plain(r["name"]))), None)
        if twin:
            twin["site"] = twin["site"] or site
            if len(name) < len(twin["name"]) and not re.fullmatch(BARE, name): twin["name"] = name
            continue
        rows.append({"name": name, "lat": lat, "lng": lng, "pref": pref, "site": site, "formats": []})
    lost = []
    for f in formats():
        if f["format"] not in GROUPS: continue
        want = plain(f["theater"]); home = [r for r in rows if plain(r["name"]) == want]
        if len(home) != 1: lost.append((f["theater"], f["format"], len(home))); continue
        home[0]["formats"].append("IMAX" if f["format"].startswith("IMAX") and f["format"] != "IMAX GT" and "レーザー" not in f["format"] else f["format"])
    order = ["IMAX GT", "IMAXレーザー", "IMAX", "Dolby Cinema", "SCREENX", "4DX", "MX4D"]
    for r in rows: r["formats"] = sorted(set(r["formats"]), key=order.index)
    rows.sort(key=lambda r: (not r["formats"], order.index(r["formats"][0]) if r["formats"] else 9, r["pref"], r["name"]))
    out = {"source": "OpenStreetMap contributors (ODbL 1.0); 各社公式サイト", "fields": ["name", "lat", "lng", "prefecture", "formats", "website", "chain"],
           "theaters": [[r["name"], round(r["lat"], 4), round(r["lng"], 4), r["pref"], r["formats"], r["site"], kind(r["name"])] for r in rows]}
    (ROOT / "data/movie-map-theaters.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(len(rows), "theaters;", sum(bool(r["formats"]) for r in rows), "with formats; left out", len(left)); print("unnamed", unnamed); print("lost", lost)

def formats():
    d = json.loads((ROOT / "data/theater_formats.json").read_text())
    return d if isinstance(d, list) else next(v for v in d.values() if isinstance(v, list) and v and isinstance(v[0], dict) and "theater" in v[0])

if __name__ == "__main__": main()
