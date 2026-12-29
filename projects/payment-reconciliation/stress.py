# one good month proves little, so repeat the whole test on 100 other made-up months
import json
import subprocess
import sys

total = {"mistakes": 0, "found": 0, "sent_to_person": 0, "missed": 0, "false_alarms": 0, "wrong_matches": 0, "questions": 0}
size = lambda v: v if isinstance(v, int) else len(v)

for seed in range(100, 200):
    subprocess.run([sys.executable, "make_data.py", str(seed)], check=True, capture_output=True)
    subprocess.run([sys.executable, "reconcile.py"], check=True, capture_output=True)
    month = json.loads(open("data.js").read()[len("const R = "):].rstrip().rstrip(";"))
    assert month["bridge"]["unexplained"] == 0, seed
    for k in total:
        total[k] += size(month["score"][k]) if k in month["score"] else month[k]

print(total)
with open("stress.js", "w") as f:
    f.write("const STRESS = " + json.dumps(total) + ";\n")

# put the original month back
subprocess.run([sys.executable, "make_data.py"], check=True)
subprocess.run([sys.executable, "reconcile.py"], check=True)
