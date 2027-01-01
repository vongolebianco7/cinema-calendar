import unicodedata
import os,json,urllib.request,urllib.parse,datetime,re,html,difflib,time
from atomic_json import write_json_atomic
from manual_theatrical import load_manual,valid_entries,needs_fetch,pick_title
from not_cinema import IDS as NOT_CINEMA_IDS,not_cinema
KEY=os.environ["TMDB_API_KEY"]; BASE="https://api.themoviedb.org/3"
MAX_TMDB_REQUESTS=180
TMDB_REQUESTS=0
LAST_TMDB_REQUEST_AT=0.0
def get(path,params={}):
 global TMDB_REQUESTS,LAST_TMDB_REQUEST_AT
 if TMDB_REQUESTS>=MAX_TMDB_REQUESTS:
  raise RuntimeError("TMDB request budget reached")
 wait=max(0.0,0.35-(time.monotonic()-LAST_TMDB_REQUEST_AT))
 if wait:time.sleep(wait)
 p=dict(params);p["api_key"]=KEY;p.setdefault("language","ja-JP")
 with urllib.request.urlopen(BASE+path+"?"+urllib.parse.urlencode(p),timeout=30) as r:
  data=json.load(r)
 TMDB_REQUESTS+=1
 LAST_TMDB_REQUEST_AT=time.monotonic()
 return data
def details(mid):
 return get(f"/movie/{mid}",{"append_to_response":"release_dates,credits,keywords"})
today=datetime.date.today(); start=today-datetime.timedelta(days=365); end=today+datetime.timedelta(days=365)
os.makedirs("data",exist_ok=True)

# Low-impact differential refresh:
# - Keep the existing +/-1 year cache.
# - Check the near-term window every day.
# - Check one rotating 60-day background slice per day.
# - Resolve at most 40 movie-detail records per run.
try:
 with open("data/theatrical.json",encoding="utf-8") as fh:
  old_theatrical=json.load(fh)
except (FileNotFoundError,json.JSONDecodeError):
 old_theatrical={"movies":[]}

items={}
for row in old_theatrical.get("movies",[]):
 mid=row.get("id")
 date=row.get("date")
 if isinstance(mid,int) and date and str(start)<=date<=str(end):
  items[mid]=row

span_days=(end-start).days+1
slice_days=60
slice_count=(span_days+slice_days-1)//slice_days
slice_index=today.toordinal()%slice_count
bg_start=start+datetime.timedelta(days=slice_index*slice_days)
bg_end=min(end,bg_start+datetime.timedelta(days=slice_days-1))

ranges=[
 (max(start,today-datetime.timedelta(days=30)),min(end,today+datetime.timedelta(days=120))),
 (bg_start,bg_end),
]

discovered={}
for range_start,range_end in ranges:
 params={"region":"JP","release_date.gte":str(range_start),"release_date.lte":str(range_end),"with_release_type":"2|3","sort_by":"primary_release_date.asc","include_adult":"false"}
 first=get("/discover/movie",{**params,"page":1})
 pages=min(int(first.get("total_pages") or 1),20)
 for m in first.get("results",[]):
  if m.get("id"):discovered[m["id"]]=m
 for page in range(2,pages+1):
  data=get("/discover/movie",{**params,"page":page})
  for m in data.get("results",[]):
   if m.get("id"):discovered[m["id"]]=m

MAX_DETAIL_REQUESTS=40
detail_requests=0
now_iso=datetime.datetime.now(datetime.timezone.utc).isoformat()

def needs_refresh(row):
 if not row:return True
 date=row.get("date") or ""
 if not (str(today-datetime.timedelta(days=30))<=date<=str(today+datetime.timedelta(days=60))):
  return False
 checked=row.get("checked_at")
 if not checked:return True
 try:
  checked_dt=datetime.datetime.fromisoformat(str(checked).replace("Z","+00:00"))
  return (datetime.datetime.now(datetime.timezone.utc)-checked_dt).days>=7
 except Exception:
  return True

def build_row(mid,d,m,date,existing):
 poster_path=d.get("poster_path") or m.get("poster_path")
 return {
  "id":mid,
  "title":d.get("title") or m.get("title"),
  "original_title":d.get("original_title"),
  "date":date,
  "event":"theatrical",
  "service":"劇場公開",
  "poster":("https://image.tmdb.org/t/p/w500"+poster_path) if poster_path else (existing or {}).get("poster"),
  "score":d.get("vote_average",0),
  "votes":d.get("vote_count",0),
  "overview":d.get("overview",""),
  "tmdb":"https://www.themoviedb.org/movie/"+str(mid),
  "director":next((x.get("name") for x in d.get("credits",{}).get("crew",[]) if x.get("job")=="Director"),None),
  "director_id":next((x.get("id") for x in d.get("credits",{}).get("crew",[]) if x.get("job")=="Director"),None),
  "cast":[x.get("name") for x in d.get("credits",{}).get("cast",[])[:4] if x.get("name")],
  "countries":[x.get("name") for x in d.get("production_countries",[]) if x.get("name")],
  "runtime":d.get("runtime"),
  "genres":[x.get("name") for x in d.get("genres",[]) if x.get("name")],
  "keywords":[x.get("name") for x in d.get("keywords",{}).get("keywords",[])[:30] if x.get("name")],
  "checked_at":now_iso,
 }

manual_entries=valid_entries(load_manual(),start,end)
manual_ids={e["id"] for e in manual_entries}
for e in manual_entries:
 mid=e["id"]
 existing=items.get(mid)
 if not needs_fetch(existing,e["date"]):
  if existing:existing["title"]=pick_title(existing.get("title"),e.get("title_hint"))
  continue
 if detail_requests>=MAX_DETAIL_REQUESTS:
  break
 try:
  d=details(mid)
 except Exception:
  continue
 detail_requests+=1
 row=build_row(mid,d,{},e["date"],existing)
 row["title"]=pick_title(row.get("title"),e.get("title_hint"))
 row["manual_source"]=e.get("source")
 items[mid]=row

for mid,m in sorted(discovered.items(),key=lambda kv:(0 if kv[0] not in items else 1,kv[1].get("release_date") or "")):
 existing=items.get(mid)
 if mid in manual_ids or mid in NOT_CINEMA_IDS:
  continue
 if not needs_refresh(existing):
  continue
 if detail_requests>=MAX_DETAIL_REQUESTS:
  break
 if not m.get("poster_path") and not existing:
  continue
 try:
  d=details(mid)
 except Exception:
  continue
 detail_requests+=1
 jp=next((x for x in d.get("release_dates",{}).get("results",[]) if x.get("iso_3166_1")=="JP"),None)
 dates=[]
 if jp:
  for x in jp.get("release_dates",[]):
   if x.get("type") in (2,3) and x.get("release_date"):dates.append(x["release_date"][:10])
 valid=[x for x in dates if str(start)<=x<=str(end)]
 if not valid:
  continue
 date=min(valid)
 items[mid]=build_row(mid,d,m,date,existing)

# 日本語ポスターを優先したい作品(data/poster-ja.json のid一覧)。TMDBの標準ポスターが外国版のとき用。
# 日本語のポスターが登録されていればそれを使い、無ければ標準のまま。見つかった結果は行に残す。無かった作品は、登録されるまで毎日1回だけ確かめる。
try:
 with open("data/poster-ja.json",encoding="utf-8") as fh:
  poster_ja_ids=[int(x) for x in json.load(fh).get("ids",[])]
except FileNotFoundError:
 poster_ja_ids=[]
for mid in poster_ja_ids:
 row=items.get(mid)
 if not row or row.get("poster_ja"):continue
 try:
  imgs=get(f"/movie/{mid}/images",{"include_image_language":"ja","language":"ja"})
 except Exception:
  continue
 cands=[x for x in imgs.get("posters",[]) if x.get("iso_639_1")=="ja" and x.get("file_path")]
 cands.sort(key=lambda x:(x.get("vote_average") or 0,x.get("width") or 0),reverse=True)
 if cands:row["poster"]="https://image.tmdb.org/t/p/w500"+cands[0]["file_path"]
 row["poster_ja"]=bool(cands)

theatrical=sorted((x for x in items.values() if x.get("manual_source") or not not_cinema(x)),key=lambda x:x["date"])
with open("data/theatrical.json","w",encoding="utf-8") as fh:
 json.dump({
  "generated_at":now_iso,
  "refresh_policy":{
   "near_term":[str(ranges[0][0]),str(ranges[0][1])],
   "background_slice":[str(bg_start),str(bg_end)],
   "max_detail_requests":MAX_DETAIL_REQUESTS,
  },
  "movies":theatrical,
 },fh,ensure_ascii=False,indent=2)
print("Theatrical cache:",len(theatrical),"detail requests:",detail_requests,"background:",bg_start,bg_end)
# Auto-import dated Netflix titles from Netflix's official Japan "New to Watch" page.
# Only accept titles that TMDB resolves as a movie; series/TV results are excluded.
def fetch_text(url):
 req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0"})
 with urllib.request.urlopen(req,timeout=30) as r:return r.read().decode("utf-8","ignore")
# Preserve curated streaming premieres; these are populated only from official dated announcements.
try:
 with open("data/streaming.json",encoding="utf-8") as fh: streaming=json.load(fh)
except FileNotFoundError:
 streaming={"generated_at":None,"movies":[]}
stream_movies=[m for m in streaming.get("movies",[]) if m.get("event")=="streaming" and m.get("date") and m.get("service")]
# Merge automatically discovered official Netflix movie premieres without overwriting curated entries.
seen={(m.get("service"),m.get("title"),m.get("date")) for m in stream_movies}
for m in []:  # Disabled: no automated Netflix page collection without explicit permission
 k=(m.get("service"),m.get("title"),m.get("date"))
 if k not in seen: stream_movies.append(m); seen.add(k)
# Poster lookup never changes an officially verified release/broadcast date.
# Normalize edition labels and punctuation to improve searches, but do not attach
# a poster without a close title match (a different film is worse than no image).
def norm_movie_title(value):
 # NFKC folds full-width forms (Ｌ.Ａ., ｖｓ．) so broadcast-guide titles match TMDB.
 value=unicodedata.normalize("NFKC",value or "").lower()
 value=re.sub(r"[【［\[][^】］\]]*(?:4k|デジタル|ノーカット|字幕|吹替)[^】］\]]*[】］\]]","",value,flags=re.I)
 return re.sub(r"[\s　・･:：!！?？「」『』【】\[\]()（）/／\-―ー\.\u30fb\u00b7]+","",value)
TITLE_ALIASES={
 "デーヴァラ":"Devara: Part 1",
 "ハウス・オブ・ザ・デビル":"The House of the Devil",
 "Stray Kids : The dominATE Experience":"Stray Kids: The dominATE Experience",
 "1980 僕たちの光州事件":"1980",
 "ラブ・ハイポセシス":"The Love Hypothesis",
 "ウェズリー・スナイプス ザ・シューター":"The Contractor",
 "ウェズリー・スナイプス　ザ・シューター":"The Contractor",
}
def title_variants(title,original_title=None):
 # Broadcast guides add subtitles ("／…"), prefixes ("映画 ") and full-width spaces.
 base=unicodedata.normalize("NFKC",title or "").strip()
 out=[title,TITLE_ALIASES.get(title),original_title,base]
 out.append(re.sub(r"^映画\s*","",base))
 for sep in ("／","/"):
  if sep in base:out.append(base.split(sep)[0].strip())
 return [v for v in dict.fromkeys(out) if v]
def search_movie_match(title, original_title=None, release_year=None):
 # Event/premiere dates are not evidence of the original film's release year.
 try: release_year=int(release_year)
 except (TypeError,ValueError): return None
 if not 1888 <= release_year <= 2100:return None
 # Exact year first; +-1 only when nothing matched (TMDB and Japanese release years differ).
 for years in ((release_year,),(release_year-1,release_year+1)):
  matches={}
  for name in title_variants(title,original_title):
   for y in years:
    try:results=get("/search/movie",{"query":name,"region":"JP","include_adult":"false","year":y}).get("results",[])
    except Exception:continue
    needle=norm_movie_title(name)
    for row in results:
     if str(row.get("release_date", ""))[:4]!=str(y):continue
     if needle and needle in [norm_movie_title(t) for t in [row.get("title"),row.get("original_title")] if t]:
      matches[row.get("id")]=row
  if len(matches)==1:return next(iter(matches.values()))
  if len(matches)>1:return None
 return None

def verified_movie_metadata(movie):
 # Only explicit TMDB provenance may bypass title/year matching.
 link=re.match(r"^https://(?:www\.)?themoviedb\.org/movie/(\d+)(?:[/?#-]|$)",str(movie.get("tmdb") or movie.get("tmdb_url") or ""))
 mid=movie.get("tmdbId") or movie.get("tmdb_id") or (int(link.group(1)) if link else None)
 if isinstance(mid,int) and mid>0:
  result=details(mid)
  return result if result.get("id")==mid else None
 return search_movie_match(movie.get("title",""),movie.get("original_title"),movie.get("release_year") or movie.get("year"))

# Enrich verified streaming premieres with TMDB metadata/posters by title.
# The premiere date and service always remain sourced from official announcements.
for m in stream_movies:
 if m.get("id") and m.get("poster") and m.get("director_id"):
  continue
 try:
  x=verified_movie_metadata(m)
  if x:
   m["id"]=x.get("id")
   m["poster"]=("https://image.tmdb.org/t/p/w500"+x["poster_path"]) if x.get("poster_path") else m.get("poster")
   m["score"]=x.get("vote_average",m.get("score",0))
   m["votes"]=x.get("vote_count",m.get("votes",0))
   m["overview"]=x.get("overview",m.get("overview",""))
   m["tmdb"]="https://www.themoviedb.org/movie/"+str(x["id"])
   try:
    md=x if "credits" in x else details(x["id"])
    if str(md.get("release_date", ""))[:4].isdigit():m["release_year"]=int(md["release_date"][:4]);m["year"]=m["release_year"]
    m["director"]=next((z.get("name") for z in md.get("credits",{}).get("crew",[]) if z.get("job")=="Director"),None)
    m["director_id"]=next((z.get("id") for z in md.get("credits",{}).get("crew",[]) if z.get("job")=="Director"),None)
    m["cast"]=[z.get("name") for z in md.get("credits",{}).get("cast",[])[:4] if z.get("name")]
    m["countries"]=[z.get("name") for z in md.get("production_countries",[]) if z.get("name")]
    m["runtime"]=md.get("runtime")
    m["genres"]=[z.get("name") for z in md.get("genres",[]) if z.get("name")]
   except Exception: pass
 except Exception:
  pass
# Merge verified Nippon TV Friday Roadshow movie broadcasts from official lineup pages.
def sync_ntv_kinro(tv_data):
 try:
  raw=fetch_text("https://kinro.ntv.co.jp/")
  paths=sorted(set(re.findall(r'href=["\\\'](/lineup/(202[0-9]{5,7}))["\\\']',raw)))
  existing={(m.get("service"),m.get("date"),m.get("title")) for m in tv_data.get("movies",[])}
  for path,_ in paths:
   url="https://kinro.ntv.co.jp"+path
   try: page=fetch_text(url)
   except Exception: continue
   date_m=re.search(r'(202[0-9])\\.(\\d{1,2})\\.(\\d{1,2})',html.unescape(re.sub(r"<[^>]+>"," ",page)))
   title_m=re.search(r'<h1[^>]*>(.*?)</h1>',page,re.I|re.S)
   if not date_m or not title_m: continue
   title=html.unescape(re.sub(r"<[^>]+>","",title_m.group(1))).strip()
   date=f"{date_m.group(1)}-{int(date_m.group(2)):02d}-{int(date_m.group(3)):02d}"
   # Only add actual movies that resolve in TMDB movie search; TV specials are skipped.
   match=search_movie_match(title)
   if not match: continue
   key=("日本テレビ",date,title)
   if key in existing: continue
   tv_data.setdefault("movies",[]).append({"title":title,"date":date,"time":"21:00","event":"tv","service":"日本テレビ","program":"金曜ロードショー","source":"日本テレビ 金曜ロードシネマクラブ","source_url":url,"terrestrial_first":None})
   existing.add(key)
 except Exception as e:
  print("NTV lineup refresh skipped:",e)
 return tv_data

# Enrich the curated official TV schedule with matching movie metadata and posters.
# Keep source broadcast dates, channels and premiere status untouched.
try:
 with open("data/tv.json",encoding="utf-8") as fh: tv_data=json.load(fh)
except (FileNotFoundError,json.JSONDecodeError):
 tv_data={"movies":[]}
# Disabled: no automated NTV page collection without explicit permission
# tv_data=sync_ntv_kinro(tv_data)
tv_updated=False
for m in tv_data.get("movies",[]):
 if m.get("poster") and m.get("id"):continue
 try:
  x=verified_movie_metadata(m)
  if not x:continue
  if x.get("poster_path"):
   m["poster"]="https://image.tmdb.org/t/p/w500"+x["poster_path"]
  m["id"]=x.get("id")
  m["original_title"]=x.get("original_title")
  m["score"]=x.get("vote_average",0)
  m["votes"]=x.get("vote_count",0)
  m["tmdb"]="https://www.themoviedb.org/movie/"+str(x["id"])
  m["overview"]=x.get("overview","")
  tv_updated=True
 except Exception as e:print("TV metadata skipped",m.get("title"),e)
unresolved=[(m.get("title"),m.get("date")) for m in tv_data.get("movies",[]) if not (m.get("id") and m.get("poster"))]
if unresolved:print("TV rows still without TMDB id/poster (need manual id):",unresolved)
def debug_tv_match(m):
 # Diagnostic only: shows what TMDB returns so a failed title/year match can be explained.
 try:y=int(m.get("release_year") or m.get("year"))
 except (TypeError,ValueError):return
 for name in title_variants(m.get("title"),m.get("original_title"))[:2]:
  for yy in (y,y-1,y+1):
   try:rows=get("/search/movie",{"query":name,"region":"JP","include_adult":"false","year":yy}).get("results",[])[:3]
   except Exception as e:print("TV debug error",name,yy,e);continue
   print("TV debug",m.get("title"),"|",name,yy,"->",[(r.get("id"),r.get("title"),r.get("original_title"),r.get("release_date")) for r in rows])
for m in tv_data.get("movies",[])[:]:
 if not (m.get("id") and m.get("poster")) and m.get("title") not in globals().setdefault("_tv_dbg",set()):
  _tv_dbg.add(m.get("title"));debug_tv_match(m)
if tv_updated:
 tv_data["automated_movies"]=[m for m in tv_data.get("movies",[]) if m.get("source_id")=="syoboi_calendar"]
 with open("data/tv.json","w",encoding="utf-8") as fh:
  json.dump(tv_data,fh,ensure_ascii=False,indent=2)

# Persist TMDB enrichment without pretending that a new streaming premiere was discovered.
# The editorial source's generated_at is preserved so stale official release dates
# remain detectable even when the main movie snapshot is refreshed daily.
if stream_movies != streaming.get("movies", []):
 write_json_atomic("data/streaming.json", {**streaming, "movies":stream_movies})

# Emit honest freshness metadata for diagnostics. A refreshed TMDB availability
# snapshot is NOT evidence that official streaming premieres have been updated.
streaming_source_last_updated = streaming.get("generated_at")
future_streaming_count = sum(1 for m in stream_movies if m.get("date", "") >= str(today))
print("Official streaming premiere source last updated:", streaming_source_last_updated)
print("Future verified streaming premieres:", future_streaming_count)
if future_streaming_count < 5:
 print("WARNING: Streaming premiere coverage is sparse. Update data/streaming.json from officially dated announcements.")

events=theatrical+stream_movies
events.sort(key=lambda x:x.get("date",""))

# Cache filmographies for directors appearing in the calendar.
try:
 with open("data/directors.json",encoding="utf-8") as fh: director_data=json.load(fh)
except (FileNotFoundError,json.JSONDecodeError):
 director_data={"directors":{}}
directors=director_data.get("directors",{})
for m in events:
 did=m.get("director_id")
 if not did: continue
 key=str(did)
 if key in directors: continue
 try:
  profile=get(f"/person/{did}",{"append_to_response":"movie_credits"})
 except Exception:
  continue
 from enrich_directors import enrich_director, existing_name_aliases, admit_calendar_director
 try:
  candidate=enrich_director({"id":did,"name":m.get("director")},profile,str(today),existing_name_aliases())
  if not admit_calendar_director(directors,candidate):
   print(f"WARNING: Director {did} deferred pending a verified Japanese name; movie references retained.")
 except ValueError:
  continue
with open("data/directors.json","w",encoding="utf-8") as fh:
 json.dump({"generated_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"directors":directors},fh,ensure_ascii=False,indent=2)

# Rankings are intentionally NOT regenerated during the daily movie refresh.
# Existing static ranking shards remain available to the UI.
# This keeps the daily external API footprint bounded; rankings can be refreshed separately at low frequency.

# Box-office scraping disabled.
# CINEMA DAYS does not automatically collect or republish Kogyo Tsushinsha ranking data.
try:
 with open("data/rankings_extra.json","w",encoding="utf-8") as fh:
  json.dump({"generated_at":datetime.datetime.now(datetime.timezone.utc).isoformat()},fh,ensure_ascii=False,indent=2)
except Exception:
 pass

write_json_atomic("data/movies.json", {"generated_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"note":"Calendar events only: verified Japan theatrical releases plus separately curated official streaming premiere dates. Current-availability snapshots are excluded.","movies":events})
print("TMDB requests used:",TMDB_REQUESTS,"/",MAX_TMDB_REQUESTS)
