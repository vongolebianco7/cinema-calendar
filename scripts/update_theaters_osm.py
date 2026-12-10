import json,datetime,urllib.parse,urllib.request
Q='[out:json][timeout:180];area["ISO3166-1"="JP"][admin_level=2]->.j;nwr["amenity"="cinema"](area.j);out center tags;'
def get():
 p=urllib.parse.urlencode({"data":Q}).encode()
 for u in ("https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"):
  try:
   r=urllib.request.Request(u,data=p,headers={"User-Agent":"CINEMAP cinema directory updater"})
   with urllib.request.urlopen(r,timeout=210) as x:return json.load(x)
  except Exception as e:last=e
 raise last
def v(t,*ks):
 for k in ks:
  if t.get(k):return str(t[k]).strip()
 return ""
def is_closed(tags):
 return any(str(tags.get(key, "")).lower() in {"yes", "true", "1"} for key in ("disused", "abandoned", "demolished", "closed")) or any(tags.get(key)=="cinema" for key in ("disused:amenity", "abandoned:amenity", "demolished:amenity"))
def source_identity(element):
 return (element["type"], element["id"]) if element.get("type") and element.get("id") is not None else None
rows=[];seen=set()
for e in get().get("elements",[]):
 t=e.get("tags",{});n=v(t,"name:ja","name");c=e.get("center",{});lat=e.get("lat",c.get("lat"));lon=e.get("lon",c.get("lon"))
 if not n or is_closed(t):continue
 k=source_identity(e)
 if k and k in seen:continue
 if k:seen.add(k)
 rows.append({"name":n,"prefecture":v(t,"addr:province","addr:state"),"municipality":v(t,"addr:city","addr:town","addr:village"),"address":v(t,"addr:full"),"lat":lat,"lon":lon,"website":v(t,"website","contact:website"),"operator":v(t,"operator"),"source":"OpenStreetMap","osm_type":e.get("type"),"osm_id":e.get("id")})
rows.sort(key=lambda x:(x["prefecture"],x["municipality"],x["name"]))
# OSM often lacks addr:province; fill it from coordinates using the committed lookup (data/theater_prefecture_overrides.json).
try:overrides=json.load(open("data/theater_prefecture_overrides.json",encoding="utf-8")).get("prefectures",{})
except (OSError,ValueError):overrides={}
for r in rows:
    if not r["prefecture"]:
        guess=overrides.get(str(r["osm_type"])+"/"+str(r["osm_id"]))
        if guess:r["prefecture"]=guess;r["prefecture_source"]="coordinates"
rows.sort(key=lambda x:(x["prefecture"],x["municipality"],x["name"]))
if len(rows)<300:raise RuntimeError("OSM cinema coverage unexpectedly low: "+str(len(rows)))
with open("data/theaters_osm.json","w",encoding="utf-8") as f:json.dump({"generated_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"source":"OpenStreetMap contributors","license":"ODbL 1.0","theaters":rows},f,ensure_ascii=False,indent=2)
print("OSM cinemas:",len(rows))
# updater-version: 3
