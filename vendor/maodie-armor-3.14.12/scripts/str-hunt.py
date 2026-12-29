#!/usr/bin/env python3
# P1 字符串锚点：ASCII+UTF16 抽取，按授权/网络/加密关键词打分，输出文件偏移(FOA)
import re,sys,os
KW=["licen","trial","expir","subscri","key","auth","login","token","hwid","serial","activate",
    "https://","wss://","api","nlcrack","neverlose","inject","cheat","bypass","patch","flag","crack","vip","user","pass"]
def strings(d,minlen=5):
    out=[]
    for m in re.finditer(rb"[\x20-\x7e]{%d,}"%minlen,d):
        out.append((m.start(),m.group().decode("latin1")))
    for m in re.finditer(rb"(?:[\x20-\x7e]\x00){%d,}"%minlen,d):
        out.append((m.start(),m.group().decode("utf-16le","ignore")))
    return out
p=sys.argv[1]
d=open(p,"rb").read()
S=strings(d)
print(f"[+] {len(S)} strings in {os.path.basename(p)} ({len(d)} B)")
for off,s in S:
    low=s.lower()
    if any(k in low for k in KW):
        print(f"{off:#010x}  {s[:160]}")
