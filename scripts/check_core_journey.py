import pathlib, sys

ROOT=pathlib.Path(__file__).resolve().parents[1]
errors=[]

def read(p): return (ROOT/p).read_text(encoding="utf-8")

search=read("search.html")
index=read("index.html")
rankings=read("rankings.html")
my=read("my-cinemap.html")
discover=read("discover.html")

checks={
 "calendar meaningful detail":(index,["公開・配信・放送の履歴と出典を確認する","監督・出演者","上映方式"]),
 "ranking internal detail":(rankings,["<a class=\"rankCard\" href=","search.html?id="]),
 # My Cinelva keeps records local and routes to record-based image sharing.
 "my cinelva record sharing":(my,["href=\"my-cinelva/\"","鑑賞実績の共有画像","cinelva-share-image.js"]),
 "creator origin cycle":(discover,["この作り手を辿った元の作品","作り手の作品をたどる"]),
}
for name,(body,needles) in checks.items():
    for needle in needles:
        if needle not in body:
            errors.append(f"{name} missing: {needle}")

if errors:
    print("Cinemap core journey gate failed:")
    for e in errors: print("-",e)
    sys.exit(1)
print("Cinemap core journey gate passed.")
