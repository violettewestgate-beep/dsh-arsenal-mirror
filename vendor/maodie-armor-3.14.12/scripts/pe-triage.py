#!/usr/bin/env python3
# triage.py —— P0/P1 首轮识别卡：类型 / 架构 / 节表熵 / 壳 / 导入 / 字符串分类
# 用法: python triage.py <sample> [--full-strings]
import sys, os, struct, math, re, subprocess
from collections import Counter

sys.stdout.reconfigure(encoding='utf-8', errors='replace')

SUSPECT_SECTIONS = {
    'UPX0','UPX1','UPX2','.aspack','.adata','.nsp0','.nsp1','.MPRESS1','.MPRESS2',
    '.petite','.pklstb','.RLPack','.enigma1','.enigma2','.themida','.winlice','vmp0','vmp1',
    '.vmp0','.vmp1','.vmp2','.spack','.boom','.packed','PEC2','.tElock','.svkp','.!SFX',
}
PACK_NAMES = {
    '.aspack':'ASPack','.adata':'ASPack','UPX0':'UPX','UPX1':'UPX',
    'vmp0':'VMProtect','vmp1':'VMProtect','.vmp0':'VMProtect','.vmp1':'VMProtect',
    '.themida':'Themida/WinLicense','.winlice':'Themida/WinLicense',
    '.enigma1':'Enigma Protector','.enigma2':'Enigma Protector',
    '.MPRESS1':'MPRESS','.MPRESS2':'MPRESS','.nsp0':'NSPack','.nsp1':'NSPack',
    '.petite':'Petite','.RLPack':'RLPack','.packed':'packed','PEC2':'PECompact',
    '.spack':'SPack','.boom':'packed','.tElock':'tElock','.svkp':'SVKP',
}
RUNTIME = [
    (b'mscoree.dll', '.NET / CLR'), (b'_CorExeMain', '.NET / CLR'),
    (b'python3', 'PyInstaller/Python'), (b'_MEIPASS', 'PyInstaller'),
    (b'libcef.dll', 'CEF (Electron)'), (b'node.dll', 'Node/Electron'),
    (b'UnityPlayer.dll', 'Unity Player'), (b'GameAssembly.dll', 'Unity IL2CPP'),
    (b'JetBrains', 'JetBrains Runtime (Java)'), (b'jvm.dll', 'JVM embed (Java)'),
    (b'Qt5Core.dll', 'Qt5'), (b'Qt6Core.dll', 'Qt6'),
    (b'vcruntime140', 'MSVC runtime'), (b'MSVCP140', 'MSVC C++ runtime'),
    (b'mingw', 'MinGW/GCC'), (b'libgcc_s', 'MinGW/GCC'),
    (b'Borland', 'Delphi/BCB'), (b'Embarcadero', 'Delphi/BCB'),
    (b'AutoIt', 'AutoIt'), (b'AU3!', 'AutoIt'),
    (b'_MEIPASS2', 'PyInstaller'), (b'NULLSOFT', 'NSIS installer'),
    (b'Inno Setup', 'Inno Setup'),
]
CRYPTO = {
    'AES SBox': bytes.fromhex('637c777bf26b6fc53001672bfed7ab76'),
    'AES Rcon': bytes.fromhex('01020408102040801b36'),
    'MD5 IV':  bytes.fromhex('0123456789abcdeffedcba9876543210'),
    'SHA1 IV': bytes.fromhex('67452301efcdab8998badcfe10325476c3d2e1f0'),
    'SHA256 IV': bytes.fromhex('6a09e667bb67ae853c6ef372a54ff53a'),
    'ChaCha/Salsa': b'expand 32-byte k',
    'CRC32 poly': bytes.fromhex('2083b8ed'),
    'Base64 tbl': b'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',
}
API_HOT = ['IsDebuggerPresent','CheckRemoteDebuggerPresent','NtQueryInformationProcess',
           'OutputDebugString','GetTickCount','QueryPerformanceCounter','VirtualProtect',
           'WriteProcessMemory','CreateRemoteThread','OpenProcess','LoadLibraryA',
           'GetProcAddress','RegOpenKeyEx','RegQueryValueEx','CryptEncrypt','CryptDecrypt',
           'MessageBoxA','MessageBoxW','GetDlgItemTextA','GetWindowTextA','SetTimer',
           'SendMessageA','ws2_32','InternetOpenA','HttpSendRequest','WinHttpOpen',
           'CreateToolhelp32Snapshot','EnumProcesses','TerminateProcess','ShellExecuteA']

def ent(b):
    if not b: return 0.0
    c = Counter(b); n = len(b)
    return -sum(v/n*math.log2(v/n) for v in c.values())

def pe_sections(data):
    lfanew = struct.unpack_from('<I', data, 0x3c)[0]
    if data[lfanew:lfanew+4] != b'PE\0\0': return None
    coff = lfanew + 4
    machine, nsec = struct.unpack_from('<HH', data, coff)
    optsize = struct.unpack_from('<H', data, coff+16)[0]
    opt = coff + 20
    magic = struct.unpack_from('<H', data, opt)[0]
    st = opt + optsize
    out = []
    for i in range(nsec):
        o = st + i*40
        name = data[o:o+8].rstrip(b'\0').decode('latin1')
        vsz, va, rsz, rptr = struct.unpack_from('<IIII', data, o+8)
        raw = data[rptr:rptr+rsz]
        out.append(dict(name=name, va=va, vsz=vsz, rsz=rsz, rptr=rptr,
                        perm=('R' if rsz else '-')+'X' if False else '',
                        ent=round(ent(raw), 3)))
    arch = {0x14c:'x86', 0x8664:'x64', 0xaa64:'ARM64', 0x1c0:'ARM'}.get(machine, hex(machine))
    return dict(arch=arch, pe32p=(magic == 0x20b), sections=out, nsec=nsec)

def elf_sections(data):
    if data[:4] != b'\x7fELF': return None
    cls, enc = data[4], data[5]
    arch = {0x3e:'x86-64', 0x28:'ARM', 0xb7:'AArch64', 0x03:'x86'}.get(struct.unpack_from('<H', data, 0x12)[0], '?')
    return dict(arch=arch, pe32p=(cls == 2), sections=[], nsec=0)

def objdump_imports(path):
    for tool in ('objdump', 'x86_64-w64-mingw32-objdump'):
        try:
            r = subprocess.run([tool, '-p', path], capture_output=True, text=True, timeout=30,
                               errors='replace')
        except (FileNotFoundError, subprocess.TimeoutExpired):
            continue
        if r.returncode == 0 and r.stdout:
            return r.stdout
    return ''

def strings(data, minlen=4):
    ascii_s = [m.group() for m in re.finditer(rb'[\x20-\x7e]{%d,}' % minlen, data)]
    utf16 = [m.group().decode('utf-16le', 'replace').encode('latin1', 'replace')
             for m in re.finditer(rb'(?:[\x20-\x7e]\x00){%d,}' % minlen, data)]
    return [s.decode('latin1') for s in ascii_s] + [s.decode('latin1') for s in utf16]

def classify(ss, blob):
    d = {}
    d['URL/域名'] = sorted({s for s in ss if re.search(r'https?://|\.(com|net|cn|org|io|xyz|top)/', s)})[:25]
    d['IP'] = sorted({s for s in ss if re.fullmatch(r'(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?', s)})[:25]
    d['注册表'] = sorted({s for s in ss if 'SOFTWARE\\' in s or 'HKEY_' in s or 'HKCU' in s})[:20]
    d['文件路径'] = sorted({s for s in ss if re.search(r'[A-Za-z]:\\\\|%APPDATA%|%TEMP%|AppData', s)})[:20]
    d['可疑API'] = sorted({a for a in API_HOT if a.encode() in blob})
    d['加解密常量'] = sorted({k for k, v in CRYPTO.items() if v in blob})
    d['提示语(定位关键点用)'] = sorted({s for s in ss if re.search(
        r'[Rr]egist|激活|注册|试用|过期|[Ee]xpire|[Tt]rial|license|序列号|卡密|'
        r'[Pp]assword|[Ee]rror|[Ff]ail|正确|失败|成功|未授权', s)})[:40]
    d['疑似密文/编码'] = sorted({s for s in ss if len(s) >= 16 and re.fullmatch(r'[A-Za-z0-9+/=_-]+', s)})[:15]
    return d

def main():
    if len(sys.argv) < 2:
        print('usage: python triage.py <sample>'); return
    path = sys.argv[1]
    data = open(path, 'rb').read()
    print('# 目标分析卡 P0/P1\n')
    print(f'- 文件: `{path}`')
    print(f'- 大小: {len(data):,} 字节  MD5 前 8K 熵: {ent(data[:8192]):.3f}')
    pe = pe_sections(data); elf = elf_sections(data) if not pe else None
    info = pe or elf
    if info:
        print(f'- 架构: {info["arch"]}  位宽: {"64" if info["pe32p"] else "32"}  节数: {info["nsec"]}')
    # 壳判定
    packers = set()
    if pe:
        print('\n## 节表\n')
        print('| 节 | VA | 虚拟大小 | 原始大小 | 熵 |')
        print('|---|---|---|---|---|')
        for s in pe['sections']:
            print(f"| {s['name']} | 0x{s['va']:X} | 0x{s['vsz']:X} | 0x{s['rsz']:X} | {s['ent']} |")
        for s in pe['sections']:
            if s['name'] in PACK_NAMES: packers.add(PACK_NAMES[s['name']])
            if s['ent'] > 7.2 and s['rsz'] > 0x200: packers.add(f"高熵节 {s['name']}({s['ent']})")
        names = {s['name'] for s in pe['sections']}
        if '_win64' in str(data[:200]) or 'This program cannot' not in str(data[:1000]):
            pass
    for sig, name in RUNTIME:
        if sig in data: packers.add('运行时: ' + name)
    print(f"\n## 壳/运行时判定\n- **{', '.join(sorted(packers)) or '未加壳 / 无已知壳特征'}**")
    # 导入
    imp = objdump_imports(path)
    if imp:
        dlls = re.findall(r'DLL Name: (\S+)', imp)
        print(f"\n## 导入 DLL ({len(dlls)})\n`{'` `'.join(dlls[:30])}`")
    ss = strings(data)
    print(f'\n## 字符串统计\n- 提取 {len(ss)} 条')
    cls = classify(ss, data)
    for k, v in cls.items():
        if v:
            print(f'\n### {k} ({len(v)})')
            for s in v[:15]:
                print(f'  - {s[:160]}')

if __name__ == '__main__':
    main()
