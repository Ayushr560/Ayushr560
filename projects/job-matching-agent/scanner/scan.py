#!/usr/bin/env python3
"""Reads live openings from company career pages and narrows them in phases.

  python3 scan.py profile.json seen.json out.json [--keep 60]

profile.json  {"roles":[], "places":[], "avoid":[], "years": 4, "cv": "text", "maxAge": 45, "ask":[], "workdayMinutes": 30, "workdayAge": 10}
              "ask" holds the search words for the sites that must be asked by title; give every person's file the
              same list, so that the second person's run uses what the first one read (kept five hours in cache/)
seen.json     ["key", ...]   keys of openings already judged; they are skipped
out.json      {"funnel": {...}, "sources": {...}, "jobs": [...best first, with full text]}
              each job has "open": "India", "India remote", "worldwide remote", "Asia-Pacific remote", with the words
              that prove it in "proof"; "foreign": the employer's country when it is a known foreign company;
              "hybrid": the words that say office days are needed. A bare "Remote" without proof is left out.

Phase 1 job title, phase 2 basic details (place, freshness, years), phase 3 words shared
by the description and the CV. The final judgement is Claude's, not this script's.
Only the Python standard library is used. Public feeds only: no sign-in, no scraping of
sites that forbid it.
"""
import concurrent.futures as cf, datetime as dt, hashlib, html, json, pathlib, re, sys, threading, time, unicodedata, urllib.error, urllib.parse, urllib.request
from collections import Counter

HERE = pathlib.Path(__file__).parent
NOW = dt.datetime.now(dt.timezone.utc)
MAX_AGE = 45  # days; older openings are often dead

def fetch(url, body=None, tries=2):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"accept": "application/json", "content-type": "application/json", "user-agent": "job-scan/1.0"})
    for n in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                return json.loads(r.read(40_000_000))
        except urllib.error.HTTPError as e:
            if e.code != 429 or n + 1 == tries: raise
            time.sleep(6 * (n + 1) ** 2)

def text(h):
    h = html.unescape(html.unescape(h or ""))
    h = re.sub(r"<li[^>]*>", "\n- ", h); h = re.sub(r"<(br|/p|/h\d|/div|/li)[^>]*>", "\n", h)
    return re.sub(r"\n\s*\n+", "\n", re.sub(r"[ \t\xa0]+", " ", re.sub(r"<[^>]+>", "", h))).strip()

def date(v):
    try:
        if isinstance(v, (int, float)): return dt.datetime.fromtimestamp(v / 1000 if v > 1e11 else v, dt.timezone.utc)
        d = dt.datetime.fromisoformat(str(v).replace("Z", "+00:00")); return d if d.tzinfo else d.replace(tzinfo=dt.timezone.utc)
    except (ValueError, OSError): pass
    try: return dt.datetime.strptime(str(v), "%Y-%m-%dT%H:%M:%S.%f%z")
    except ValueError: pass
    try: return dt.datetime.strptime(str(v), "%B %d, %Y").replace(tzinfo=dt.timezone.utc)
    except ValueError: return None

def job(source, company, title, place, url, posted, body="", remote=False, pay="", more=None):
    d = date(posted)
    return {"source": source, "company": company, "title": (title or "").strip(), "location": place or "", "url": url, "posted": d.date().isoformat() if d else "",
            "remote": bool(remote), "pay": pay or "", "text": body, "more": more, "key": re.sub(r"[^a-z0-9]+", "", f"{company}{title}".lower())}

LISTS = {"Himalayas", "RemoteOK", "Jobicy"}  # they copy adverts from career pages, often with a newer date than the real one
plain = lambda s: re.sub(r"[^a-z0-9]+", "", (s or "").lower())
def tidy(jobs):
    """Weekday hires for many clients under one name, so its pay goes into the key and two clients stay apart.
    An advert copied by a remote job list takes the link and the date of the company's own page."""
    for j in jobs:
        if j["company"].startswith("Weekday"):
            m = re.search(r"INR\s*([\d.]+)\s*-\s*([\d.]+)\s*LPA", unicodedata.normalize("NFKC", j["text"]))
            if m: j["pay"] = f"\u20b9{m[1]} to {m[2]} lakh a year"; j["key"] = plain("Weekday AI" + j["title"]) + plain(m[1] + "to" + m[2])
    own = {}
    for j in jobs:
        if j["source"] not in LISTS: own.setdefault(plain(j["title"]), []).append(j)
    for j in jobs:
        if j["source"] in LISTS:
            c = plain(j["company"]); m = next((o for o in own.get(plain(j["title"]), []) if len(c) > 2 and (plain(o["company"]).startswith(c[:12]) or c.startswith(plain(o["company"])[:12]))), None)
            if m: j.update(url=m["url"], posted=m["posted"] or j["posted"], pay=m["pay"] or j["pay"], source=m["source"], key=m["key"])
    return jobs

# ---------- readers: each returns every live opening of one company ----------
def greenhouse(slug, name):
    base = f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs"
    return [job("Greenhouse", j.get("company_name") or name, j["title"], (j.get("location") or {}).get("name"), j["absolute_url"], j.get("first_published") or j.get("updated_at"), more=("gh", f"{base}/{j['id']}")) for j in fetch(base).get("jobs", [])]
def lever(slug, name):
    def pay(j): s = j.get("salaryRange") or {}; return f"{s.get('currency','')} {s.get('min','')}-{s.get('max','')}" if s else ""
    return [job("Lever", name, j["text"], "; ".join((j.get("categories") or {}).get("allLocations") or [(j.get("categories") or {}).get("location") or ""]) + ("; India" if j.get("country") == "IN" else ""), j["hostedUrl"], j.get("createdAt"),
                text("\n".join([j.get("description") or "", *[f"<h3>{l.get('text','')}</h3>{l.get('content','')}" for l in j.get("lists") or []], j.get("additional") or ""])), j.get("workplaceType") == "remote", pay(j)) for j in fetch(f"https://api.lever.co/v0/postings/{slug}?mode=json")]
def ashby(slug, name):
    return [job("Ashby", name, j["title"], "; ".join(filter(None, [j.get("location"), *[s.get("location") for s in j.get("secondaryLocations") or []]])), j["jobUrl"], j.get("publishedAt"), text(j.get("descriptionHtml")), j.get("isRemote"), (j.get("compensation") or {}).get("compensationTierSummary"))
            for j in fetch(f"https://api.ashbyhq.com/posting-api/job-board/{urllib.parse.quote(slug)}?includeCompensation=true").get("jobs", []) if j.get("isListed", True)]
def workable(slug, name):
    d = fetch(f"https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true", tries=4)
    return [job("Workable", d.get("name") or name, j["title"], ", ".join(filter(None, [j.get("city"), j.get("state"), j.get("country")])), j.get("url"), j.get("published_on"), text(j.get("description")), j.get("telecommuting")) for j in d.get("jobs", [])]
# Workday answers an address only about once in ten seconds across all its sites, and refuses the rest (429).
# So: one call at a time, patient retries until the time budget ends, and one search per site by place, newest first.
WD = {"end": 0, "last": 0.0, "age": 30, "calls": 0, "refused": 0}; WD_LOCK = threading.Lock()
WD_FILE = HERE / "workday_places.json"; WD_PLACES = json.loads(WD_FILE.read_text()) if WD_FILE.exists() else {}; WD_LAST = HERE / "workday_read.json"; WD_READ = json.loads(WD_LAST.read_text()) if WD_LAST.exists() else {}
def wd_call(url, body=None):
    with WD_LOCK:
        while True:
            if time.time() > WD["end"]: raise TimeoutError("Workday time budget used")
            time.sleep(max(0, 5 - (time.time() - WD["last"]))); WD["last"] = time.time(); WD["calls"] += 1
            try: return fetch(url, body, tries=1)
            except urllib.error.HTTPError as e:
                if e.code != 429: raise
                WD["refused"] += 1; time.sleep(3)
WD_WANT = re.compile(r"\b(india|mumbai|navi mumbai|thane|bengaluru|bangalore|gurugram|gurgaon|noida|new delhi|delhi|hyderabad|pune|chennai|kolkata|ahmedabad|gandhinagar|gift city|jaipur|kochi|chandigarh|indore|coimbatore)\b", re.I)
def wd_places(first):
    """The site's own place filter: a country list when it has one, else every matching office."""
    lists = {}
    def walk(f, p):
        for v in f.get("values") or []:
            if "values" in v: walk(v, v.get("facetParameter") or p)
            elif WD_WANT.search(v.get("descriptor") or "") and v.get("id"): lists.setdefault(p, []).append((v["descriptor"], v["id"]))
    for f in first.get("facets") or []: walk(f, f.get("facetParameter"))
    for p, l in lists.items():
        if any(d.strip().lower() == "india" for d, _ in l): return {p: [i for d, i in l if d.strip().lower() == "india"]}
    l = lists.get("locations") or next(iter(lists.values()), [])
    return {"locations": [i for _, i in l]} if l else {}
def workday(slug, name, roles=()):
    host, site = slug.split("/"); base = f"https://{host}.myworkdayjobs.com/wday/cxs/{host.split('.')[0]}/{site}"; got = {}
    if slug not in WD_PLACES: WD_PLACES[slug] = wd_places(wd_call(f"{base}/jobs", {"limit": 20, "offset": 0, "searchText": "", "appliedFacets": {}}))
    if not WD_PLACES[slug]: return []
    for off in range(0, 120, 20):
        try: page = wd_call(f"{base}/jobs", {"limit": 20, "offset": off, "searchText": "", "appliedFacets": WD_PLACES[slug]}).get("jobPostings", [])
        except urllib.error.HTTPError as e:
            if e.code == 400 and not off: WD_PLACES.pop(slug, None)  # the site changed its filter; learned again next time
            raise
        except TimeoutError:
            if got: break
            raise
        old = 0
        for j in page:
            if not j.get("externalPath"): continue
            said = j.get("postedOn") or ""; m = re.search(r"(\d+)\+? Days? Ago", said, re.I); days = int(m[1]) if m else 0 if "Today" in said else 1
            old += days >= WD["age"]
            got[j["externalPath"]] = job("Workday", name, j.get("title"), j.get("locationsText"), f"https://{host}.myworkdayjobs.com/{site}{j['externalPath']}", (NOW - dt.timedelta(days=days)).isoformat(), more=("wd", base + j["externalPath"]))
        if len(page) < 20 or old > 3: break
    WD_READ[slug] = NOW.isoformat(); return list(got.values())
def wksearch(slug, name):
    """One search over every company that hires through Workable, many of them Indian startups. slug is the search words."""
    out, token = [], ""
    for _ in range(4):
        d = fetch("https://jobs.workable.com/api/v1/jobs?" + urllib.parse.urlencode({"query": slug, "location": "India", **({"pageToken": token} if token else {})}), tries=4)
        for j in d.get("jobs", []):
            l = j.get("location") or {}; l = l if isinstance(l, dict) else {"city": str(l)}
            out.append(job("Workable", (j.get("company") or {}).get("title") or "Workable", j["title"], ", ".join(filter(None, [l.get("city"), l.get("subregion"), l.get("countryName") or "India"])), j.get("url"), (j.get("created") or "")[:10], text("\n".join(filter(None, [j.get("description"), j.get("requirementsSection")]))), j.get("workplace") == "remote"))
        token = d.get("nextPageToken") or ""
        if not token: break
        time.sleep(1)
    return out
def amazon(slug, name):
    out = []
    for off in range(0, 500, 100):
        page = fetch(f"https://www.amazon.jobs/en/search.json?normalized_country_code[]={slug}&result_limit=100&offset={off}&sort=recent").get("jobs") or []
        out += [job("Amazon", "Amazon", j["title"], j.get("normalized_location") or j.get("location"), "https://www.amazon.jobs" + j["job_path"], j.get("posted_date"), text("\n".join([j.get("description") or "", j.get("basic_qualifications") or "", j.get("preferred_qualifications") or ""]))) for j in page]
        if len(page) < 100: break
    return out
def oracle(slug, name, roles=()):
    """Oracle career sites (JPMorgan, Goldman Sachs, Kotak, Adani and others): by country, newest first; then one search per title."""
    host, site = slug.split("/"); base = f"https://{host}.oraclecloud.com/hcmRestApi/resources/latest"; got = {}
    def ask(extra, facets=""):
        find = urllib.parse.quote(f'findReqs;siteNumber={site},{facets}limit=100,sortBy=POSTING_DATES_DESC,{extra}', safe=";=,")
        d = fetch(f"{base}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations,flexFieldsFacet.values&finder={find}")["items"][0]
        for j in d.get("requisitionList") or []:
            place = "; ".join([j.get("PrimaryLocation") or "", *[x.get("Name") or "" for x in j.get("secondaryLocations") or []]])
            one = urllib.parse.quote(f'ById;Id="{j["Id"]}",siteNumber={site}', safe=";=,")
            got[j["Id"]] = job("Oracle", name, j["Title"], place, f"https://{host}.oraclecloud.com/hcmUI/CandidateExperience/en/sites/{site}/job/{j['Id']}", j.get("PostedDate"), more=("ora", f"{base}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder={one}"))
        return d
    first = ask("offset=0", "facetsList=LOCATIONS,"); total = first.get("TotalJobsCount") or 0
    ids = [x["Id"] for x in first.get("locationsFacet") or [] if re.fullmatch(r"India|Singapore|United Arab Emirates|Hong Kong|Hong Kong SAR.*", x["Name"])]
    for i in ids:
        for off in range(0, 400, 100):
            if len(ask(f"offset={off},selectedLocationsFacet={i}").get("requisitionList") or []) < 100: break
    if total > 1500 or not ids:
        for q in roles: ask(f'offset=0,keyword="{q}"')
    return list(got.values())
def eightfold(slug, name, roles=()):
    host, domain = slug.split("/"); got = []
    for off in range(0, 300, 10):
        page = fetch(f"https://{host}/api/apply/v2/jobs?domain={domain}&location=India&start={off}&num=10&sort_by=timestamp").get("positions") or []
        got += [job("Eightfold", name, j["name"], "; ".join(j.get("locations") or [j.get("location") or ""]), j.get("canonicalPositionUrl"), j.get("t_create"), more=("ef", f"https://{host}/api/apply/v2/jobs/{j['id']}?domain={domain}")) for j in page]
        if len(page) < 10 or (page[-1].get("t_update") or 9e9) < time.time() - 60 * 86400: break
    return got
def page_data(url):
    """Phenom career sites (IDFC FIRST Bank) carry their data as JSON inside the page."""
    req = urllib.request.Request(url, headers={"user-agent": "job-scan/1.0"})
    with urllib.request.urlopen(req, timeout=25) as r: m = re.search(r"phApp\.ddo\s*=\s*(\{.*?\});\s*phApp", r.read().decode("utf-8", "replace"), re.S)
    return json.loads(m[1]) if m else {}
def phenom(slug, name, roles=()):
    got = {}
    for q in roles:
        d = page_data(f"https://{slug}/search-results?keywords={urllib.parse.quote(q)}")
        for j in ((d.get("eagerLoadRefineSearch") or {}).get("data") or {}).get("jobs") or []:
            url = f"https://{slug}/job/{j['jobSeqNo']}"
            got[url] = job("Phenom", name, j["title"], j.get("cityStateCountry") or j.get("location") or f"{j.get('city') or ''}, India", url, j.get("postedDate"), more=("ph", url))
    return list(got.values())
def smart(slug, name):
    base, out = f"https://api.smartrecruiters.com/v1/companies/{slug}/postings", []
    for off in range(0, 600, 100):
        page = fetch(f"{base}?limit=100&offset={off}&country=in").get("content") or []
        out += [job("SmartRecruiters", (j.get("company") or {}).get("name") or name, j["name"], (j.get("location") or {}).get("fullLocation") or f"{(j.get('location') or {}).get('city','')}, India", f"https://jobs.smartrecruiters.com/{slug}/{j['id']}", j.get("releasedDate"), remote=(j.get("location") or {}).get("remote"), pay=next((str(c.get("valueLabel") or "") for c in j.get("customField") or [] if "salary range" in str(c.get("fieldLabel")).lower()), ""), more=("sr", f"{base}/{j['id']}")) for j in page]
        if len(page) < 100: break
    if name in FOREIGN:
        for j in fetch(f"{base}?limit=100&q=remote").get("content") or []:
            if (j.get("location") or {}).get("remote") and (j.get("location") or {}).get("country") != "in": out.append(job("SmartRecruiters", name, j["name"], "Remote, " + ((j.get("location") or {}).get("fullLocation") or ""), f"https://jobs.smartrecruiters.com/{slug}/{j['id']}", j.get("releasedDate"), remote=True, more=("sr", f"{base}/{j['id']}")))
    return out
def remoteok(*_): return [job("RemoteOK", j.get("company"), j["position"], j.get("location") or "Remote", j.get("url"), j.get("date"), text(j.get("description")), True) for j in fetch("https://remoteok.com/api") if j.get("position")]
def jobicy(*_): return [job("Jobicy", j.get("companyName"), text(j["jobTitle"]), "Remote, " + (j.get("jobGeo") or ""), j.get("url"), j.get("pubDate"), text(j.get("jobDescription")), True) for j in fetch("https://jobicy.com/api/jobs?count=100").get("jobs", [])]
def himalayas(slug, name, roles=()):
    """Remote jobs that name India or the whole world: the newest, and one search per title."""
    out = {}
    for q, pages in [("", 5), *[(r, 2) for r in roles]]:
        for page in range(1, pages + 1):
            l = fetch("https://himalayas.app/jobs/api/search?" + urllib.parse.urlencode({"country": "IN", "sort": "recent", "page": page, **({"q": q} if q else {})}), tries=4).get("jobs") or []
            for j in l:
                where = [x.get("name", "") if isinstance(x, dict) else str(x) for x in j.get("locationRestrictions") or []]; where = ["India"] if where == ["India"] else ["Worldwide"] if not where or len(where) > 60 else ["India", "Asia-Pacific and others"]
                pay = f"{j.get('currency') or ''} {j['minSalary']}-{j.get('maxSalary') or ''} a {j.get('salaryPeriod') or 'year'}" if j.get("minSalary") else ""
                out[j.get("applicationLink") or j.get("guid")] = job("Himalayas", j.get("companyName"), j["title"], "Remote, " + ", ".join(where), j.get("applicationLink"), j.get("pubDate"), text(j.get("description")), True, pay)
            if len(l) < 20: break
            time.sleep(.4)
    return list(out.values())

# ---------- phase 1: title ----------
SENIOR = re.compile(r"\b(senior|sr|staff|principal|head|director|vp|vice president|avp|svp|group)\b", re.I)
SMALL = set("senior sr jr junior lead principal staff associate assistant head chief i ii iii iv of the a an and for in to at with intern trainee deputy".split())
SAME = {"developer": "engineer", "programmer": "engineer", "sde": "engineer", "swe": "engineer", "mgr": "manager", "analytics": "analyst", "analysis": "analyst", "ops": "operation", "ml": "machine", "ai": "ai", "ui": "design", "ux": "design", "designer": "design", "bd": "business", "hr": "hr", "recruiter": "recruit", "recruitment": "recruit", "talent": "recruit", "backend": "backend", "frontend": "frontend"}
def words(s):
    s = re.sub(r"back[- ]end", "backend", re.sub(r"front[- ]end", "frontend", re.sub(r"full[- ]stack", "fullstack", (s or "").lower())))
    out = []
    for w in re.findall(r"[a-z0-9+#.]+", s):
        w = w.strip("."); w = SAME.get(w, w); w = w[:-1] if len(w) > 4 and w.endswith("s") and not w.endswith("ss") else w
        out.append(SAME.get(w, w))
    return out
def title_fit(title, roles):
    have, best = set(words(title)), 0.0
    for r in roles:
        need = [w for w in words(r) if w not in SMALL] or words(r)
        if need: best = max(best, sum(w in have for w in need) / len(need))
    return best
def phrase(title, roles):
    """True when the role's words stand together, so 'Product Manager' beats 'Manager, Product Finance'."""
    t = " ".join(words(title)); return any(" ".join(w for w in words(r) if w not in SMALL) in t for r in roles)

# ---------- phase 2: basic details ----------
CITY = [("bengaluru", "bangalore"), ("gurugram", "gurgaon"), ("mumbai", "bombay", "navi mumbai", "thane"), ("delhi", "new delhi"), ("noida",), ("chennai",), ("hyderabad",), ("pune",), ("kolkata",), ("ahmedabad",), ("jaipur",), ("kochi", "cochin"), ("chandigarh", "mohali"), ("indore",), ("coimbatore",), ("trivandrum", "thiruvananthapuram"), ("gandhinagar",), ("bhubaneswar",), ("lucknow",), ("goa",)]
INDIA = {c for g in CITY for c in g} | {"india"}
def has(s, w): return re.search(rf"(?<![a-z]){re.escape(w)}(?![a-z])", s) is not None
def place_ok(j, places):
    if not places: return True
    loc = j["location"].lower(); remote = j["remote"] or "remote" in loc
    for p in (x.lower() for x in places):
        if "remote" in p or "work from home" in p or "anywhere" in p:
            rest = re.sub(r"[^a-z ]+", " ", re.sub(r"\b(fully|remote|friendly|hybrid|home|based)\b", " ", loc)).strip()
            if remote and (not rest or any(has(loc, w) for w in INDIA | {"worldwide", "anywhere", "global", "apac", "asia"})): return True
            continue
        if has(p, "india") and not any(has(p, c) for c in INDIA - {"india"}):
            if any(has(loc, c) for c in INDIA): return True
            continue
        want = {c for g in CITY if any(has(p, c) for c in g) for c in g} or {p.split(",")[0].strip()}
        if "ncr" in p: want |= {"delhi", "new delhi", "noida", "gurugram", "gurgaon", "faridabad", "ghaziabad"}
        if any(has(loc, w) for w in want): return True
        if re.fullmatch(r"\d+ locations", loc) or loc.strip() == "india": return True
    return False
FOREIGN = json.loads((HERE / "foreign.json").read_text()) if (HERE / "foreign.json").exists() else {}  # company: country
FKEY = {re.sub(r"[^a-z0-9]+", "", k.lower()): v for k, v in FOREIGN.items()}
WORLD = re.compile(r"[^.\n]{0,60}\b(work(?:ing)? from anywhere|anywhere in the world|worldwide|world-wide|globally remote|global remote|remote[ ,(-]{1,3}global(?:ly)?\b|remote[^.\n]{0,20}\banywhere|any (?:country|time ?zone)|100% remote|fully distributed)\b[^.\n]{0,60}", re.I)
NAMED = re.compile(r"[^.\n]{0,60}\b(?:remote|based|located|location|residents?|reside|hiring|hire|candidates?|work from|home)[^.\n]{0,60}\bindia\b[^.\n]{0,40}|[^.\n]{0,20}\bindia\b[^.\n]{0,20}\bremote\b[^.\n]{0,30}", re.I)
ASIA = re.compile(r"[^.\n]{0,50}\b(?:remote|based|located|location|time ?zones?|hours)[^.\n]{0,40}\b(?:apac|asia[- ]pacific|asia)\b[^.\n]{0,40}", re.I)
OFFICE = re.compile(r"[^.\n]{0,60}\b(?:hybrid|(?:one|two|three|four|five|\d)\+? ?(?:-|to|or)? ?\d? ?days?[^.\n]{0,20}(?:in|from|at) (?:the |our )?office|in[- ]office|on[- ]?site (?:role|position|work)|work from (?:the |our )?office)\b[^.\n]{0,60}", re.I)
def openness(j):
    """Where the job may be done from, with the words that prove it. Empty when nothing says that India is allowed."""
    loc, t = j["location"], j["text"]; low = loc.lower(); remote = j["remote"] or "remote" in low; named = any(has(low, c) for c in INDIA)
    h = OFFICE.search(t); j["hybrid"] = re.sub(r"\s+", " ", h[0]).strip()[:160] if h else ""; j["foreign"] = FKEY.get(re.sub(r"[^a-z0-9]+", "", j["company"].lower()), "")
    if named: return ("India remote" if remote and not re.search(r"hybrid", low) else "India"), loc
    if not remote: return "", ""
    if re.search(r"worldwide|anywhere|global", low): return "worldwide remote", loc
    if re.search(r"apac|asia", low): return "Asia-Pacific remote", loc
    alone = not re.sub(r"[^a-z]+", "", re.sub(r"\b(fully|remote|friendly|home|based|work|from|first|only|n/a)\b", "", low))
    if not alone: return "", ""  # another country is named
    for kind, rx in (("India remote", NAMED), ("worldwide remote", WORLD), ("Asia-Pacific remote", ASIA)):
        m = rx.search(t)
        if m: return kind, re.sub(r"\s+", " ", m[0]).strip()[:200]
    return "", ""
def years_wanted(t):
    n = [int(m[1]) for m in re.finditer(r"(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?)?\s*(?:years?|yrs?)", t, re.I) if int(m[1]) <= 20]
    return max(n[:3]) if n else None

# ---------- phase 3: words shared with the CV ----------
STOP = set("about above across after also all and any are been being both build built business can company day each experience for from good great have help high into job join key knowledge like make more most must new not other our out over own part people required requirement responsibilities responsible role skill strong such support team than that the their them they this through time user using value well what when where which who will with within work working world would year years you your ability including ensure across drive".split())
def bag(t): return Counter(w for w in words(t) if len(w) > 2 and w not in STOP and not w.isdigit())

ASKED = ("oracle", "phenom", "himalayas")  # these are searched by title
def main():
    prof, seen, out = json.loads(pathlib.Path(sys.argv[1]).read_text()), set(json.loads(pathlib.Path(sys.argv[2]).read_text())), sys.argv[3]
    keep = int(sys.argv[sys.argv.index("--keep") + 1]) if "--keep" in sys.argv else 60
    WD["end"] = time.time() + 60 * float(25 if prof.get("workdayMinutes") is None else prof["workdayMinutes"]); WD["age"] = int(prof.get("workdayAge") or 10)
    roles, places, avoid = prof["roles"], prof.get("places", []), [a.lower() for a in prof.get("avoid", [])]
    boards = [(b[0], b[1], b[2]) for b in json.loads((HERE / "companies.json").read_text()) if b[0] in ("greenhouse", "lever", "ashby", "workable", "amazon", "workday", "oracle", "phenom", "smart", "eightfold", "wksearch")]

    # foreign companies: daily while they have a job open to India (or had one in the last 28 days), else once a week on their own weekday
    weekly, last = [json.loads(p.read_text()) if p.exists() else {} for p in (HERE / "foreign_weekly.json", HERE / "foreign_last.json")]
    ist = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).date(); live = lambda i: i in last and (ist - dt.date.fromisoformat(last[i])).days <= 28
    allb = len(boards); boards = [b for b in boards if (i := b[0] + "/" + b[1]) not in weekly or live(i) or weekly[i] == ist.weekday()]; waiting = allb - len(boards)
    boards.sort(key=lambda b: WD_READ.get(b[1], "") if b[0] == "workday" else "")  # the Workday sites that waited longest go first
    ask = prof.get("ask") or roles; mark = hashlib.md5("|".join(ask).encode()).hexdigest()[:6]
    boards += [("remoteok", "", "RemoteOK"), ("jobicy", "", "Jobicy"), ("himalayas", "", "Himalayas")]
    max_age = int(prof.get("maxAge") or MAX_AGE)
    limit = {k: threading.Semaphore(n) for k, n in {"greenhouse": 12, "lever": 8, "ashby": 10, "workable": 2, "workday": 1, "oracle": 4, "smart": 4, "wksearch": 1}.items()}; good, bad, jobs, gone, missing = Counter(), Counter(), [], Counter(), []; silent = []; fresh = {}
    CACHE = HERE / "cache"; CACHE.mkdir(exist_ok=True)
    began = time.time()
    for c in CACHE.iterdir():
        if time.time() - c.stat().st_mtime > 5 * 3600: c.unlink()
    def run(b):
        c = CACHE / (re.sub(r"[^A-Za-z0-9]+", "_", "_".join(b[:2] + ((mark,) if b[0] in ASKED else ()))) + ".json")  # a run that was cut short goes on from here
        if c.exists() and time.time() - c.stat().st_mtime < 5 * 3600: return json.loads(c.read_text())
        with limit.get(b[0]) or threading.Semaphore(1): got = read(b)
        c.write_text(json.dumps(got)); return got
    def read(b):
            if b[0] == "wksearch" and time.time() - began > 600: raise TimeoutError("no time left for this one today")  # one slow line of about 30 sites must not hold up the morning mail
            return globals()[b[0]](b[1], b[2], ask) if b[0] in ASKED else globals()[b[0]](b[1], b[2])
    with cf.ThreadPoolExecutor(40) as ex, cf.ThreadPoolExecutor(1) as slow, cf.ThreadPoolExecutor(1) as slow2, cf.ThreadPoolExecutor(2) as slow3:  # Workday waits in its own line
        todo = {({"workday": slow, "wksearch": slow2, "workable": slow3}.get(b[0]) or ex).submit(run, b): b for b in boards}
        for f in cf.as_completed(todo):
            k = todo[f][0]
            try:
                got = f.result(); jobs += got; good[k] += 1; i = "/".join(todo[f][:2])
                if i in weekly and any(place_ok(j, ["India", "Remote"]) for j in got): last[i] = ist.isoformat()
            except urllib.error.HTTPError as e:
                silent.append([todo[f][2], f"HTTP {e.code}"]); (gone if e.code == 404 else bad)[k] += 1
                if e.code == 404: missing.append(todo[f][:2])
            except Exception as e: bad[k] += 1; silent.append([todo[f][2], repr(e)[:80]])
    (HERE / "foreign_last.json").write_text(json.dumps(last)); WD_FILE.write_text(json.dumps(WD_PLACES)); WD_LAST.write_text(json.dumps(WD_READ))
    fun = {"career pages read": sum(good.values()), "foreign pages waiting for their weekday": waiting, "career pages gone": sum(gone.values()), "career pages failed": sum(bad.values()), "live openings": len(jobs)}
    jobs = tidy(jobs)
    a = [j for j in jobs if (j.__setitem__("t", title_fit(j["title"], roles)) or j["t"] >= 0.99)]; fun["1 title fits"] = len(a)
    a = [j for j in a if place_ok(j, places)]; fun["2a place fits"] = len(a)
    a = [j for j in a if not j["posted"] or (NOW.date() - dt.date.fromisoformat(j["posted"])).days <= (120 if j["remote"] and plain(j["company"]) in FKEY else max_age)]; fun[f"2b posted in {max_age} days"] = len(a)
    uniq = {}
    for j in a:
        if j["key"] not in seen: uniq.setdefault(j["key"], j)
    a = list(uniq.values()); fun["2c not seen before"] = len(a)
    old = lambda j: (NOW.date() - dt.date.fromisoformat(j["posted"])).days if j["posted"] else 20
    a.sort(key=old); fun["of these, posted in 3 days"] = sum(old(j) <= 3 for j in a); fun["of these, posted in 7 days"] = sum(old(j) <= 7 for j in a)
    WD["end"] = time.time() + 60 * float(prof.get("advertMinutes") or 8)  # time for the Workday adverts, newest first
    def fill(j):
        kind, url = j["more"] or (None, None); c = CACHE / ("ad_" + hashlib.md5(str(url).encode()).hexdigest())
        if kind and c.exists(): j["text"], j["location"] = json.loads(c.read_text()); return j
        try:
            if kind == "gh": j["text"] = text(fetch(url).get("content"))
            if kind == "ora":
                i = fetch(url)["items"][0]; j["text"] = text("\n".join(i.get(k) or "" for k in ("ExternalDescriptionStr", "ExternalResponsibilitiesStr", "ExternalQualificationsStr")))
            if kind == "ef": j["text"] = text(fetch(url).get("job_description"))
            if kind == "ph": j["text"] = text(((((page_data(url).get("jobDetail") or {}).get("data") or {}).get("job") or {}).get("description")))
            if kind == "sr": j["text"] = text("\n".join((x or {}).get("text") or "" for x in ((fetch(url).get("jobAd") or {}).get("sections") or {}).values()))
            if kind == "wd":
                i = wd_call(url).get("jobPostingInfo") or {}; j["text"] = text(i.get("jobDescription")); j["location"] = "; ".join(filter(None, [i.get("location"), *(i.get("additionalLocations") or []), (i.get("country") or {}).get("descriptor")])) or j["location"]
        except Exception: j["text"] = ""; j["unread"] = kind == "wd"  # the title and place are known, so it is not lost
        if kind and j["text"]: c.write_text(json.dumps([j["text"], j["location"]]))
        return j
    with cf.ThreadPoolExecutor(10) as ex: a = list(ex.map(fill, a))
    for j in a: j.setdefault("foreign", FKEY.get(plain(j["company"]), "")); j.setdefault("hybrid", "")
    for j in a: j["open"], j["proof"] = openness(j) if j["text"] or not j.get("unread") else ("India", j["location"])
    n = len(a); a = [j for j in a if (j["text"] or (j.get("unread") and phrase(j["title"], roles))) and j["open"] and (not j["open"].startswith("India") or place_ok(j, places))]; fun["2d open to someone in India"] = len(a)
    mine, have = bag(prof.get("cv", "") + " " + " ".join(prof.get("interests", []))), prof.get("years")
    df = Counter(w for j in a for w in set(bag(j["text"]))); ok = []
    for j in a:
        y = years_wanted(j["text"]); j["years"] = y
        if have is not None and y is not None and y > float(have) + 3: continue
        if any(has(f"{j['title']} {j['company']}".lower(), w) for w in avoid): continue
        b = {w for w in bag(j["text"])}; rare = {w: 1 / (1 + df[w] / max(1, len(a)) * 4) for w in b}
        j["overlap"] = round(100 * sum(rare[w] for w in b if w in mine) / (sum(rare.values()) or 1), 1) if mine else 0
        age = old(j); j["pre"] = j["overlap"] + (16 if age <= 3 else 12 if age <= 7 else 6 if age <= 14 else 0 if age <= 30 else -8) + (6 if phrase(j["title"], roles) else 0) + (8 if any(has(j["location"].lower(), c) for c in INDIA) else 0) - (6 if have is not None and float(have) < 3 and SENIOR.search(j["title"]) else 0); ok.append(j)
    fun["2e years fit"] = len(ok); ok.sort(key=lambda j: -j["pre"]); per, best = Counter(), []
    for j in ok:
        if per[j["company"]] < (12 if j["company"].startswith("Weekday") else int(prof.get("perCompany") or 4)): per[j["company"]] += 1; best.append({k: j[k] for k in ("key", "title", "company", "location", "remote", "pay", "posted", "url", "source", "years", "overlap", "open", "proof", "foreign", "hybrid")} | {"unread": bool(j.get("unread"))} | {"text": j["text"][:9000]})
        if len(best) == keep: break
    fun["3 closest to the CV, for Claude to judge"] = len(best)
    pathlib.Path(out).write_text(json.dumps({"funnel": fun, "sources": {k: good[k] for k in good}, "failed": dict(bad), "silent": silent, "workday": {k: WD[k] for k in ("calls", "refused")}, "missing": missing, "jobs": best}, ensure_ascii=False, indent=1)); print(json.dumps(fun, indent=1)); print("failed:", dict(bad), "gone:", dict(gone))
if __name__ == "__main__": main()
