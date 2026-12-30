"""Which films the settings map leaves out because they are sex films.

The tags come from TMDB (data/movie-map-adult.json, find_adult_films.py). "pink film", "softcore" and the like are enough on their
own. "erotic movie" and "sexploitation" are also put on dramas, comedies and action films: the first counts for little-known
films only, the second not at all. Both lists below were read through by hand on 2026-12-30.
"""
import json

ALONE = {'pink film', 'pinku eiga', 'pinku-eiga', 'roman porno', 'nikkatsu roman porno', 'softcore', 'softcore porn', 'soft porn', 'porn parody', 'pornographic film', 'hardcore porn'}
LITTLE_KNOWN = {'erotic movie', 'erotic film', 'erotica'}
VOTES = 100

# Tagged, but dramas, comedies, thrillers or animation: 刺青, インプリント, Carry On, 恋の罠, 殺しへの微笑, 千夜一夜物語, セバスチャン, アルテミシア,
# 夢翔る人, 愛の新世界, Vendredi soir, ララピポ, ３つの不倫, クリシーの静かな日々, 桜姫, 0課の女 ...
STAY = {35018, 319314, 19252, 26327, 26329, 133336, 108450, 85398, 42241, 39177, 118379, 108433, 45044, 39025, 47120, 76205, 234701, 62852, 26488, 62759,
        3052, 42732, 4567, 5840, 129882, 78120, 88252, 292047, 208583, 288024, 52023, 5247, 171588, 223150, 82021}
# Sex films that carry no such tag.
OUT = {1490532, 1006142, 1085367, 996962, 981095, 1073588, 1147100, 716814, 356736, 230400, 337087, 76942, 398213, 265172, 265176, 603007, 252914, 22812, 122382,
       115723, 525102, 1252309, 120186, 916352, 1070130, 303139, 107300, 106992, 44201, 88941, 20850, 47397, 34462, 72309, 80968, 251778, 264968,
       136898, 63015, 5651, 5726, 32516, 286328, 84428, 74097, 160809, 261517, 224093, 355003, 336755, 377122, 1095563, 272955, 893688, 716818}


def adult_films(path, votes):
    """TMDB numbers to leave out; votes(number) tells how well known a film is."""
    tags = json.loads(path.read_text(encoding='utf-8'))['tags'] if path.exists() else {}
    found = {film for tag, films in tags.items() for film in films if tag in ALONE or tag in LITTLE_KNOWN and votes(film) < VOTES}
    return found - STAY | OUT
