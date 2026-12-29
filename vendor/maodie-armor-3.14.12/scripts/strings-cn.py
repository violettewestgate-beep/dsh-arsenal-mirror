#!/usr/bin/env python3
"""PE 里的中文串提取（UTF-16LE + UTF-8），按节区限定范围，输出 UTF-8 文件。

node 侧拿不到 GBK 控制台时用这个，避免 print 崩在 UnicodeEncodeError。

用法：
  python scripts/strings-cn.py <pe文件> [输出文件] [起始偏移] [结束偏移]
  python scripts/strings-cn.py target.exe out/cn.txt 0x3BC600 0x4B4C00
"""
import io
import re
import sys

KEYWORDS = r"(授权|会员|到期|激活|剩余|天数|续费|登录|未登录|加速|卡密|卡号|密码|帐号|账号|实名|试用|购买|VIP|vip|License|license|trial)"


def ok(ch):
    o = ord(ch)
    return (0x4E00 <= o <= 0x9FFF) or (0x3000 <= o <= 0x303F) or (0xFF00 <= o <= 0xFFEF) or (0x20 <= o <= 0x7E)


def extract(data, lo, hi):
    out = []
    i = lo
    while i < hi - 4:
        j = i
        buf = []
        while j + 1 < hi:
            ch = data[j] | (data[j + 1] << 8)
            if 0x20 <= ch <= 0xFFFF and ok(chr(ch)):
                buf.append(chr(ch))
                j += 2
            else:
                break
        if len(buf) >= 4 and any(0x4E00 <= ord(c) <= 0x9FFF for c in buf):
            out.append((i, "".join(buf)))
            i = j + 2
        else:
            i += 2
    return out


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else "cn-strings.txt"
    data = open(src, "rb").read()
    lo = int(sys.argv[3], 0) if len(sys.argv) > 3 else 0
    hi = int(sys.argv[4], 0) if len(sys.argv) > 4 else len(data)
    strings = extract(data, lo, hi)
    kw = re.compile(KEYWORDS)
    hits = [(o, s) for o, s in strings if kw.search(s)]
    seen = set()
    keep = []
    for o, s in hits:
        if s in seen:
            continue
        seen.add(s)
        keep.append((o, s))
    with io.open(dst, "w", encoding="utf-8") as f:
        f.write("# total=%d hits=%d range=0x%x-0x%x\n" % (len(strings), len(keep), lo, hi))
        for o, s in keep:
            f.write("0x%08x  %s\n" % (o, s))
    print("strings=%d hits=%d -> %s" % (len(strings), len(keep), dst))


if __name__ == "__main__":
    main()
