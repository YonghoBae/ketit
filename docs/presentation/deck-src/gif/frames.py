import os, subprocess, sys
V = sys.argv[1] if len(sys.argv)>1 else "a"
CH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
HTML = "file://" + os.path.abspath("cover.html")
HOLD, T1, T2 = 200, 260, 130
T3, T4 = (450, 420) if V=="a" else (650, 0)
TAIL = 0 if V=="a" else 420   # B: 본권이 미끄러지는 동안도 찍는다

# 구간마다 샘플 밀도를 다르게 — 끊기는 순간은 촘촘히, 대기는 한 장이면 된다
plan = [(0, HOLD)]                                             # 정지
plan += [(HOLD + T1*i/7, T1/7) for i in range(7)]              # 당김
plan += [(HOLD+T1 + T2*i/5, T2/5) for i in range(5)]           # 끊김
plan += [(HOLD+T1+T2 + T3*i/14, T3/14) for i in range(14)]
if T4:   plan += [(HOLD+T1+T2+T3 + T4*i/10, T4/10) for i in range(10)]
if TAIL: plan += [(HOLD+T1+T2+T3 + TAIL*i/10, TAIL/10) for i in range(10)]
plan += [(HOLD+T1+T2+T3+T4+TAIL, 60000)]

FR=f"frames_{V}"
os.makedirs(FR, exist_ok=True)
procs = []
for i, (t, _) in enumerate(plan):
    out = f"{FR}/f{i:03d}.png"
    procs.append(subprocess.Popen(
        [CH, "--headless=new", f"--screenshot={out}", "--window-size=1920,1080",
         "--hide-scrollbars", "--force-device-scale-factor=1", "--disable-gpu",
         "--virtual-time-budget=2500", f"{HTML}?v={V}&t={t:.1f}"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
    if len(procs) >= 6:
        [p.wait() for p in procs]; procs = []
[p.wait() for p in procs]

open(f"plan_{V}.txt","w").write("\n".join(f"{round(d)}" for _, d in plan))
missing = [i for i in range(len(plan)) if not os.path.exists(f"{FR}/f{i:03d}.png")]
print("frames:", len(plan), "missing:", missing)
