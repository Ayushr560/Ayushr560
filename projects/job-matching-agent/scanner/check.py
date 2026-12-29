#!/usr/bin/env python3
"""Checks one person's documents before they are written, so that nothing of another person gets in.

python3 check.py PID people.json docs.json
people.json: {pid: the people document} for everybody.  docs.json: {"collection/id": the document} about to be written.
STOP lines must be fixed. LOOK lines are names and terms found in another person's CV only: read each one."""
import json, re, sys

pid, people, docs = sys.argv[1], json.load(open(sys.argv[2])), json.load(open(sys.argv[3]))
me = json.dumps(people[pid], ensure_ascii=False).lower()
MAIL, PHONE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"), re.compile(r"\d[\d ()-]{8,}\d")
digits = lambda s: re.sub(r"\D", "", s)[-10:]
digits_all = lambda s: re.sub(r"\D", "", s)
stop, look = [], []

def terms(p):
    """Names in a CV: runs of capitalised words, and words in capitals."""
    t = p.get("cv", "") + "\n" + p.get("brief", "")
    return {x.strip() for x in re.findall(r"(?:[A-Z][\w&/.-]+(?: (?:of|and|in|for) )?[ ]?){2,}|\b[A-Z][A-Z&/]{2,}\b", t) if len(x.strip()) > 3}

def words(v):
    """Every value in a document as one text, without the field names."""
    return "\n".join(map(words, v.values() if isinstance(v, dict) else v)) if isinstance(v, (dict, list)) else str(v)

def owned(path):
    c, i = path.split("/", 1)
    return i == pid if c in ("people", "seen", "undo", "photos", "words") else i.startswith(pid + "-") or (c == "texts" and i == "cv-" + pid)

for path, doc in docs.items():
    if not owned(path): stop.append(f"{path}: the id does not belong to {pid}")
    if path.split("/")[0] in ("jobs", "runs", "days", "refs") and doc.get("p") != pid: stop.append(f"{path}: p is {doc.get('p')!r}")
    if path.startswith("words/") and doc.get("p", pid) != pid: stop.append(f"{path}: p is {doc.get('p')!r}")
    text = words({k: v for k, v in doc.items() if k not in ("jd", "keys", "url")})
    low = text.lower()
    for other, p in people.items():
        if other == pid: continue
        name = p.get("name", "").strip().lower()
        if len(name) > 2 and name not in me and re.search(r"\b" + re.escape(name) + r"\b", low): stop.append(f"{path}: holds the name of {other}")
        about = json.dumps(p, ensure_ascii=False)
        for m in set(MAIL.findall(about)):
            if m.lower() in low and m.lower() not in me: stop.append(f"{path}: holds a mail address of {other}")
        for n in {digits(x) for x in PHONE.findall(p.get("cv", ""))}:
            if len(n) == 10 and n in digits_all(text) and n not in digits_all(me): stop.append(f"{path}: holds a phone number of {other}")
        company = str(doc.get("company", "")).lower()
        for t in sorted(terms(p)):
            if t.lower() in low and t.lower() not in me and t.lower() not in company: look.append(f"{path}: {t}")
    if doc.get("cv", {}) and isinstance(doc.get("cv"), dict):
        first = {}
        for s in doc["cv"].get("sections", []):
            for b in s.get("blocks", []):
                for line in b.get("bullets", []):
                    w = re.sub(r"\W", "", line.replace("**", "").split()[0]).lower()
                    if w in first: stop.append(f"{path}: two lines start with {w!r}")
                    first[w] = 1
print("\n".join(["STOP " + x for x in stop] + ["LOOK " + x for x in look]) or f"clean: {len(docs)} documents")
sys.exit(bool(stop))
