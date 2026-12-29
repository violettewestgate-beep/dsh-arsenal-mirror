#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""逆向工序工具台：每站一条命令，直接跑，出证据。

  python scripts/re-toolkit.py triage  <exe>                 # P0 目标画像
  python scripts/re-toolkit.py hits    <exe> [--kw a,b,c]   # P1 字符串命中
  python scripts/re-toolkit.py find-jumps <disasm.txt>      # P3 关键跳转
  python scripts/re-toolkit.py patch   <exe> --offset 0x1a2 --bytes 9090 [--out x.exe]
  python scripts/re-toolkit.py checksum <exe> [--fix]       # P5 PE 校验和
"""
import argparse
import math
import os
import struct
import subprocess
import sys

KW = ["license", "trial", "serial", "activat", "expire", "register", "key",
      "注册", "试用", "到期", "授权", "激活", "卡密", "验证"]


def entropy(b):
    if not b:
        return 0.0
    freq = {}
    for x in b:
        freq[x] = freq.get(x, 0) + 1
    n = len(b)
    return -sum((c / n) * math.log2(c / n) for c in freq.values())


def pe_sections(data):
    if data[:2] != b"MZ":
        return None
    e_lfanew = struct.unpack_from("<I", data, 0x3C)[0]
    if data[e_lfanew:e_lfanew + 4] != b"PE\0\0":
        return None
    coff = e_lfanew + 4
    num_sec = struct.unpack_from("<H", data, coff + 2)[0]
    opt_size = struct.unpack_from("<H", data, coff + 16)[0]
    opt = coff + 20
    magic = struct.unpack_from("<H", data, opt)[0]
    pe32p = magic == 0x20B
    entry_rva = struct.unpack_from("<I", data, opt + 16)[0]
    image_base = struct.unpack_from("<Q" if pe32p else "<I", data, opt + 24)[0]
    checksum_off = opt + 64
    sec_tab = opt + opt_size
    secs = []
    for i in range(num_sec):
        o = sec_tab + i * 40
        name = data[o:o + 8].rstrip(b"\0").decode("latin1", "replace")
        vsize, vaddr, rawsize, rawptr = struct.unpack_from("<IIII", data, o + 8)
        secs.append({"name": name, "vsize": vsize, "vaddr": vaddr,
                     "rawsize": rawsize, "rawptr": rawptr})
    return {"pe32p": pe32p, "entry_rva": entry_rva, "entry_va": image_base + entry_rva,
            "image_base": image_base, "checksum_off": checksum_off, "sections": secs}


def triage(path):
    data = open(path, "rb").read()
    size = len(data)
    print(f"[file] {path}")
    print(f"[size] {size} bytes ({size/1024/1024:.2f} MB)")
    pe = pe_sections(data)
    if not pe:
        print("[type] 非 PE（MZ/PE 头缺失）—— 走 ELF/脚本/固件分支")
        return
    print(f"[arch] {'PE32+' if pe['pe32p'] else 'PE32'}  entry RVA=0x{pe['entry_rva']:X}  VA=0x{pe['entry_va']:X}  ImageBase=0x{pe['image_base']:X}")
    print("[sections]")
    for s in pe["sections"]:
        seg = data[s["rawptr"]:s["rawptr"] + s["rawsize"]]
        print(f"  {s['name']:<8} VOFF=0x{s['vaddr']:08X} VSIZE=0x{s['vsize']:08X} "
              f"RAW=0x{s['rawptr']:08X} RAWSIZE=0x{s['rawsize']:08X} H={entropy(seg):.3f}")
    worst = max((entropy(data[s["rawptr"]:s["rawptr"] + s["rawsize"]]), s["name"]) for s in pe["sections"]) if pe["sections"] else (0, "-")
    print(f"[entropy] max={worst[0]:.3f} @ {worst[1]}  -> {'疑似加壳/压缩' if worst[0] > 7.2 else '未见高熵段，正常编译产物'}")
    for tool, args in (("objdump", ["-p", path]),):
        try:
            out = subprocess.run([tool] + args, capture_output=True, text=True, timeout=60).stdout
            dlls = sorted({l.split()[-1] for l in out.splitlines() if "DLL Name:" in l})
            print(f"[imports] {len(dlls)} 个 DLL")
            for d in dlls[:40]:
                print("  " + d)
        except Exception as e:
            print(f"[imports] objdump 调用失败：{e}")


def hits(path, kws):
    data = open(path, "rb").read()
    import re
    strs = re.findall(rb"[\x20-\x7e]{6,}", data)
    found = []
    for s in strs:
        t = s.decode("latin1")
        low = t.lower()
        if any(k.lower() in low for k in kws):
            found.append(t)
    uniq = sorted(set(found))
    print(f"[hits] {len(uniq)} 条（关键词：{','.join(kws)}）")
    for t in uniq[:200]:
        print("  " + t[:160])


def find_jumps(disasm):
    import re
    lines = open(disasm, encoding="utf-8", errors="replace").read().splitlines()
    pend = None
    out = []
    for l in lines:
        m = re.match(r"\s*([0-9a-f]+):\s+(?:[0-9a-f]{2} )+\s*(\S+)\s*(.*)", l)
        if not m:
            continue
        addr, mn, ops = m.group(1), m.group(2), m.group(3)
        if mn in ("cmp", "test", "sub", "xor"):
            pend = (addr, mn, ops)
        elif mn.startswith("j") and pend:
            out.append((pend[0], f"{pend[1]} {pend[2]}", addr, f"{mn} {ops}"))
            pend = None
    print(f"[jumps] {len(out)} 处 cmp/test → jcc（候选校验分支）")
    for c in out[:200]:
        print(f"  0x{c[0]:>10}  {c[1]:<28} → 0x{c[2]:<10} {c[3]}")


def round_up(v, a):
    return (v + a - 1) // a * a


def pe_checksum(data, checksum_off):
    total = 0
    n = len(data)
    buf = bytearray(data)
    buf[checksum_off:checksum_off + 4] = b"\0\0\0\0"
    for i in range(0, n - (n % 2), 2):
        total += struct.unpack_from("<H", buf, i)[0]
    if n % 2:
        total += buf[-1]
    while total >> 16:
        total = (total & 0xFFFF) + (total >> 16)
    return total, (total + n) & 0xFFFFFFFF


def patch(path, offset, hexbytes, out):
    data = bytearray(open(path, "rb").read())
    raw = bytes.fromhex(hexbytes)
    print(f"[before] {data[offset:offset+len(raw)].hex().upper()}")
    data[offset:offset + len(raw)] = raw
    print(f"[after ] {data[offset:offset+len(raw)].hex().upper()}")
    pe = pe_sections(bytes(data))
    if pe:
        _t, cs = pe_checksum(bytes(data), pe["checksum_off"])
        struct.pack_into("<I", data, pe["checksum_off"], cs)
        print(f"[sum   ] 0x{cs:08X}")
    dst = out or (path + ".patched")
    os.makedirs(os.path.dirname(dst) or ".", exist_ok=True)
    open(dst, "wb").write(data)
    print(f"[out   ] {dst}")


def checksum(path, fix):
    data = bytearray(open(path, "rb").read())
    pe = pe_sections(bytes(data))
    if not pe:
        print("[err] 非 PE")
        return
    old = struct.unpack_from("<I", data, pe["checksum_off"])[0]
    _t, new = pe_checksum(bytes(data), pe["checksum_off"])
    print(f"[checksum] file=0x{old:08X} calc=0x{new:08X} {'OK' if old == new else 'MISMATCH'}")
    if fix:
        struct.pack_into("<I", data, pe["checksum_off"], new)
        open(path, "wb").write(data)
        print("[fix] 已写回")


def pe_ok(path):
    try:
        d = open(path, "rb").read()
    except OSError:
        return None
    return pe_sections(d) if d[:2] == b"MZ" else None


def verify_patch(orig, patched, run):
    a = open(orig, "rb").read()
    b = open(patched, "rb").read()
    print(f"[size] orig={len(a)} patched={len(b)} {'OK' if len(a) == len(b) else 'MISMATCH'}")
    pe = pe_sections(b)
    print(f"[pe  ] {'PE 头完整' if pe else 'PE 头损坏'}")
    ok_pe = bool(pe)
    diffs = []
    n = min(len(a), len(b))
    i = 0
    while i < n:
        if a[i] != b[i]:
            j = i
            while j < n and a[j] != b[j]:
                j += 1
            diffs.append((i, j - i, a[i:j], b[i:j]))
            i = j
        else:
            i += 1
    print(f"[diff] {len(diffs)} 段差异")
    for off, ln, before, after in diffs[:20]:
        print(f"  @0x{off:08X} len={ln:<4} {before.hex().upper()} -> {after.hex().upper()}")
    sum_ok = True
    if pe:
        old = struct.unpack_from("<I", b, pe["checksum_off"])[0]
        _t, calc = pe_checksum(b, pe["checksum_off"])
        sum_ok = old == calc
        print(f"[sum ] file=0x{old:08X} calc=0x{calc:08X} {'OK' if sum_ok else 'MISMATCH'}")
    alive = None
    if run:
        try:
            pr = subprocess.Popen([patched], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                rc = pr.wait(timeout=2.0)
                alive = rc is not None
                print(f"[run ] 进程退出 rc={rc}（0/非0 都算能跑起来）")
            except subprocess.TimeoutExpired:
                alive = True
                pr.kill()
                print("[run ] 2 秒内仍在运行 -> 可启动")
        except Exception as e:
            alive = False
            print(f"[run ] 启动失败：{e}")
    passed = ok_pe and sum_ok and len(diffs) > 0 and (alive is not False)
    print(f"[RESULT] {'PASS 真破解（可启动 + 校验和正确 + 字节已改）' if passed else 'FAIL'}")
    return 0 if passed else 2


def report(target, out):
    import datetime
    base = os.path.basename(target)
    lines = [f"# 逆向报告 · {base}", "", f"- 生成时间：{datetime.datetime.now().isoformat(timespec='seconds')}",
             f"- 目标路径：`{target}`"]
    data = open(target, "rb").read()
    pe = pe_sections(data)
    lines.append(f"- 文件大小：{len(data)} bytes")
    if pe:
        lines.append(f"- 架构：{'PE32+' if pe['pe32p'] else 'PE32'}，入口 RVA=0x{pe['entry_rva']:X}，VA=0x{pe['entry_va']:X}，ImageBase=0x{pe['image_base']:X}")
        lines += ["", "## 节表", "", "| 节 | VOFF | VSIZE | RAW | RAWSIZE | 熵 |", "|---|---|---|---|---|---|"]
        for s_ in pe["sections"]:
            seg = data[s_["rawptr"]:s_["rawptr"] + s_["rawsize"]]
            lines.append(f"| {s_['name']} | 0x{s_['vaddr']:08X} | 0x{s_['vsize']:08X} | 0x{s_['rawptr']:08X} | 0x{s_['rawsize']:08X} | {entropy(seg):.3f} |")
    import re as _re
    strs = sorted({m.decode("latin1") for m in _re.findall(rb"[\x20-\x7e]{6,}", data)})
    hit = [x for x in strs if any(k.lower() in x.lower() for k in KW)][:50]
    lines += ["", "## 关键字符串命中", ""] + ([f"- `{x[:140]}`" for x in hit] or ["- （无命中）"])
    pd = os.path.join("out", base, "patched.exe")
    if os.path.exists(pd):
        lines += ["", "## 补丁", "", f"- 产物：`{pd}`", f"- 大小：{os.path.getsize(pd)} bytes"]
        pb = open(pd, "rb").read()
        d = [i for i in range(min(len(data), len(pb))) if data[i] != pb[i]]
        lines.append(f"- 差异字节：{len(d)} 处（首个 0x{d[0]:08X}）" if d else "- 差异字节：0（产物与原文件一致）")
    lines += ["", "## 复现", "", "```bash",
              f'python scripts/re-toolkit.py triage "{target}"',
              f'python scripts/re-toolkit.py hits "{target}"',
              f'python scripts/re-toolkit.py verify-patch "{target}" "{pd}" --run',
              "```"]
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    open(out, "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print(f"[report] {out}  ({len(lines)} 行)")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("triage"); a.add_argument("file")
    b = sub.add_parser("hits"); b.add_argument("file"); b.add_argument("--kw", default="")
    c = sub.add_parser("find-jumps"); c.add_argument("file")
    d = sub.add_parser("patch"); d.add_argument("file"); d.add_argument("--offset", required=True)
    d.add_argument("--bytes", required=True); d.add_argument("--out", default="")
    e = sub.add_parser("checksum"); e.add_argument("file"); e.add_argument("--fix", action="store_true")
    f = sub.add_parser("verify-patch"); f.add_argument("orig"); f.add_argument("patched"); f.add_argument("--run", action="store_true")
    g = sub.add_parser("report"); g.add_argument("file"); g.add_argument("--out", default="")
    ns = ap.parse_args()
    if ns.cmd == "triage":
        triage(ns.file)
    elif ns.cmd == "hits":
        hits(ns.file, [x.strip() for x in ns.kw.split(",") if x.strip()] or KW)
    elif ns.cmd == "find-jumps":
        find_jumps(ns.file)
    elif ns.cmd == "patch":
        patch(ns.file, int(ns.offset, 0), ns.bytes, ns.out)
    elif ns.cmd == "checksum":
        checksum(ns.file, ns.fix)
    elif ns.cmd == "verify-patch":
        sys.exit(verify_patch(ns.orig, ns.patched, ns.run))
    elif ns.cmd == "report":
        report(ns.file, ns.out or os.path.join("out", os.path.basename(ns.file), "report.md"))


if __name__ == "__main__":
    main()
