#!/usr/bin/env python3
# P0 批量画像：PE 头/节表/导入表/熵/壳判定。纯标准库。
import os, sys, struct, math, glob

def ent(b):
    if not b: return 0.0
    c=[0]*256
    for x in b: c[x]+=1
    n=len(b); e=0.0
    for v in c:
        if v: p=v/n; e-=p*math.log2(p)
    return e

PACKS=[(b"UPX0","UPX"),(b"UPX1","UPX"),(b".themida","Themida"),(b".vmp0","VMProtect"),
 (b".vmp1","VMProtect"),(b".enigma1","Enigma"),(b".aspack","ASPack"),(b".petite","Petite"),
 (b".MPRESS1","MPRESS"),(b".perplex","Perplex"),(b".nsp0","NsPack"),(b"PROTECT","未知壳")]

def scan(p):
    r={"path":p,"size":os.path.getsize(p)}
    d=open(p,"rb").read()
    r["sig"]=d[:2]
    if d[:2]!=b"MZ": r["type"]="non-MZ"; return r
    pe=struct.unpack_from("<I",d,0x3c)[0]
    if d[pe:pe+4]!=b"PE\0\0":
        r["type"]="MZ-no-PE"; return r
    mach,nsec,ts,_,_,optsz,chars=struct.unpack_from("<HHIIIHH",d,pe+4)
    r["machine"]={0x8664:"x64",0x14c:"x86",0xaa64:"ARM64",0x1c0:"ARM"}.get(mach,hex(mach))
    r["nsec"]=nsec; r["dll"]=bool(chars&0x2000); r["chars"]=hex(chars)
    opt=pe+24; magic=struct.unpack_from("<H",d,opt)[0]
    r["pe32"]="PE32+" if magic==0x20b else "PE32"
    ep_rva=struct.unpack_from("<I",d,opt+16)[0]
    r["entry_rva"]=hex(ep_rva)
    # data dir
    ddoff=opt+(112 if magic==0x20b else 96)
    imp_rva,imp_sz=struct.unpack_from("<II",d,ddoff+8)
    r["has_import"]=imp_rva!=0
    # .NET
    cli_rva=struct.unpack_from("<I",d,ddoff+14*8)[0]
    r["dotnet"]=cli_rva!=0
    secoff=opt+optsz
    secs=[]; names=[]
    for i in range(nsec):
        o=secoff+i*40
        nm=d[o:o+8].rstrip(b"\0"); names.append(nm)
        vsz,va,rsz,ro=struct.unpack_from("<IIII",d,o+8)
        e=ent(d[ro:ro+rsz]) if rsz>0 and ro+rsz<=len(d) else 0
        secs.append((nm.decode("latin1","replace"),hex(va),vsz,rsz,round(e,2)))
    r["sections"]=secs
    hits=[n for sig,n in PACKS if any(sig in x for x in names)]
    # 高熵判定
    maxe=max([s[4] for s in secs],default=0)
    r["max_entropy"]=maxe
    r["packer"]=",".join(sorted(set(hits))) or ("高熵节" if maxe>7.2 else "无")
    # 入口点落在哪个节
    for nm,va,vsz,rsz,e in secs:
        try: base=int(va,16)
        except: continue
        if base<=ep_rva<base+vsz: r["entry_sec"]=nm
    # 导入 DLL 名抽样
    try:
        if imp_rva:
            for nm,va,vsz,rsz,e in secs:
                if int(va,16)<=imp_rva<int(va,16)+vsz:
                    fo=ro_delta=d.find(b"KERNEL32",0)
                    break
    except Exception: pass
    return r

if __name__=="__main__":
    pat=sys.argv[1] if len(sys.argv)>1 else r"C:\Users\111\Desktop\*.exe"
    for p in sorted(glob.glob(pat)):
        try:
            r=scan(p)
            print("="*70)
            print(f"FILE   {os.path.basename(p)}  ({r['size']} B)")
            if "machine" not in r: print("  ",r["type"]); continue
            print(f"ARCH   {r['machine']}  {r['pe32']}  DLL={r['dll']}  .NET={r['dotnet']}")
            print(f"ENTRY  {r['entry_rva']} @ {r.get('entry_sec','?')}   IMPORT={r['has_import']}")
            print(f"PACK   {r['packer']}   MAXENT={r['max_entropy']}")
            for s in r["sections"]:
                print(f"   {s[0]:<10} VA={s[1]:<10} VS={s[2]:<9} RS={s[3]:<9} H={s[4]}")
        except Exception as ex:
            print("="*70); print(f"FILE   {os.path.basename(p)}  ERR {ex}")
