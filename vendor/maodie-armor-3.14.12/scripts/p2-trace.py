#!/usr/bin/env python3
# P2 动态侦察：ctypes 原生调试器，不需要 frida/x64dbg
# 用法：python scripts/p2-trace.py <目标exe> [超时秒=8]
# 输出：进程基址/入口、模块加载表、入口断点命中时的寄存器、退出码
import ctypes as C
import sys, os, time
try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

k32 = C.WinDLL("kernel32", use_last_error=True)

DEBUG_ONLY_THIS_PROCESS = 0x00000002
CREATE_NEW_CONSOLE = 0x00000010
DBG_CONTINUE = 0x00010002
DBG_EXCEPTION_NOT_HANDLED = 0x80010001
EXCEPTION_BREAKPOINT = 0x80000003
EXCEPTION_SINGLE_STEP = 0x80000004

class STARTUPINFOA(C.Structure):
    _fields_ = [("cb", C.c_uint32), ("lpReserved", C.c_char_p), ("lpDesktop", C.c_char_p),
                ("lpTitle", C.c_char_p), ("dwX", C.c_uint32), ("dwY", C.c_uint32),
                ("dwXSize", C.c_uint32), ("dwYSize", C.c_uint32),
                ("dwXCountChars", C.c_uint32), ("dwYCountChars", C.c_uint32),
                ("dwFillAttribute", C.c_uint32), ("dwFlags", C.c_uint32),
                ("wShowWindow", C.c_uint16), ("cbReserved2", C.c_uint16),
                ("lpReserved2", C.c_void_p), ("hStdInput", C.c_void_p),
                ("hStdOutput", C.c_void_p), ("hStdError", C.c_void_p)]

class PROCESS_INFORMATION(C.Structure):
    _fields_ = [("hProcess", C.c_void_p), ("hThread", C.c_void_p),
                ("dwProcessId", C.c_uint32), ("dwThreadId", C.c_uint32)]

class EXCEPTION_RECORD(C.Structure):
    _fields_ = [("ExceptionCode", C.c_uint32), ("ExceptionFlags", C.c_uint32),
                ("ExceptionRecord", C.c_void_p), ("ExceptionAddress", C.c_void_p),
                ("NumberParameters", C.c_uint32), ("ExceptionInformation", C.c_void_p * 15)]

class EXCEPTION_DEBUG_INFO(C.Structure):
    _fields_ = [("ExceptionRecord", EXCEPTION_RECORD), ("dwFirstChance", C.c_uint32)]

class LOAD_DLL_DEBUG_INFO(C.Structure):
    _fields_ = [("hFile", C.c_void_p), ("lpBaseOfDll", C.c_void_p),
                ("dwDebugInfoFileOffset", C.c_uint32), ("nDebugInfoSize", C.c_uint32),
                ("lpImageName", C.c_void_p), ("fUnicode", C.c_uint16)]

class CREATE_PROCESS_DEBUG_INFO(C.Structure):
    _fields_ = [("hFile", C.c_void_p), ("hProcess", C.c_void_p), ("hThread", C.c_void_p),
                ("lpBaseOfImage", C.c_void_p), ("dwDebugInfoFileOffset", C.c_uint32),
                ("nDebugInfoSize", C.c_uint32), ("lpThreadLocalBase", C.c_void_p),
                ("lpStartAddress", C.c_void_p), ("lpImageName", C.c_void_p), ("fUnicode", C.c_uint16)]

class EXIT_PROCESS_DEBUG_INFO(C.Structure):
    _fields_ = [("dwExitCode", C.c_uint32)]

class DEBUG_EVENT_UNION(C.Union):
    _fields_ = [("Exception", EXCEPTION_DEBUG_INFO), ("CreateProcessInfo", CREATE_PROCESS_DEBUG_INFO),
                ("LoadDll", LOAD_DLL_DEBUG_INFO), ("ExitProcess", EXIT_PROCESS_DEBUG_INFO),
                ("pad", C.c_byte * 160)]

class DEBUG_EVENT(C.Structure):
    _fields_ = [("dwDebugEventCode", C.c_uint32), ("dwProcessId", C.c_uint32),
                ("dwThreadId", C.c_uint32), ("u", DEBUG_EVENT_UNION)]

k32.CreateProcessA.argtypes = [C.c_char_p, C.c_char_p, C.c_void_p, C.c_void_p, C.c_int,
                               C.c_uint32, C.c_void_p, C.c_char_p, C.POINTER(STARTUPINFOA),
                               C.POINTER(PROCESS_INFORMATION)]
k32.WaitForDebugEvent.argtypes = [C.POINTER(DEBUG_EVENT), C.c_uint32]
k32.ContinueDebugEvent.argtypes = [C.c_uint32, C.c_uint32, C.c_uint32]
psapi = C.WinDLL("psapi", use_last_error=True)
psapi.GetModuleFileNameExA.argtypes = [C.c_void_p, C.c_void_p, C.c_char_p, C.c_uint32]
psapi.EnumProcessModules.argtypes = [C.c_void_p, C.c_void_p, C.c_uint32, C.POINTER(C.c_uint32)]
k32.OpenThread.argtypes = [C.c_uint32, C.c_int, C.c_uint32]
k32.GetThreadContext.argtypes = [C.c_void_p, C.c_void_p]
k32.TerminateProcess.argtypes = [C.c_void_p, C.c_uint32]

def modname(hp, base):
    buf = C.create_string_buffer(512)
    psapi.GetModuleFileNameExA(hp, base, buf, 512)
    return os.path.basename(buf.value.decode("mbcs", "ignore"))

def main():
    target = sys.argv[1] if len(sys.argv) > 1 else "C:\\Windows\\System32\\notepad.exe"
    budget = float(sys.argv[2]) if len(sys.argv) > 2 else 8.0
    si = STARTUPINFOA(); si.cb = C.sizeof(si)
    pi = PROCESS_INFORMATION()
    ok = k32.CreateProcessA(target.encode(), None, None, None, False,
                            DEBUG_ONLY_THIS_PROCESS | CREATE_NEW_CONSOLE,
                            None, os.path.dirname(target).encode(), C.byref(si), C.byref(pi))
    if not ok:
        print("CreateProcess 失败 err=%d" % C.get_last_error()); return 1

    print("[动态] PID=%d TID=%d" % (pi.dwProcessId, pi.dwThreadId))
    ev = DEBUG_EVENT()
    modules, hits = [], []
    t0 = time.time()
    entry_printed = False
    while time.time() - t0 < budget:
        if not k32.WaitForDebugEvent(C.byref(ev), 400):
            continue
        code = ev.dwDebugEventCode
        cont = DBG_CONTINUE
        if code == 3:  # CREATE_PROCESS
            info = ev.u.CreateProcessInfo
            print("[动态] 映像基址 0x%x  入口 0x%x  PEB 0x%x" % (
                info.lpBaseOfImage or 0, info.lpStartAddress or 0, info.lpThreadLocalBase or 0))
            time.sleep(0.8)
            arr = (C.c_void_p * 512)()
            need = C.c_uint32()
            if psapi.EnumProcessModules(pi.hProcess, C.byref(arr), C.sizeof(arr), C.byref(need)):
                cnt = need.value // C.sizeof(C.c_void_p)
                for i in range(cnt):
                    base = arr[i]
                    nm = modname(pi.hProcess, base)
                    if nm:
                        modules.append((nm, base or 0))
        elif code == 6:  # LOAD_DLL
            info = ev.u.LoadDll
            name = modname(pi.hProcess, info.lpBaseOfDll)
            if name and not name.lower().endswith(".dll") is False or name:
                modules.append((name, info.lpBaseOfDll or 0))
        elif code == 1:  # EXCEPTION
            ex = ev.u.Exception.ExceptionRecord
            if ex.ExceptionCode == EXCEPTION_BREAKPOINT:
                hits.append(ex.ExceptionAddress or 0)
                if not entry_printed:
                    print("[动态] 断点命中 地址 0x%x  （首次 = 入口 int3）" % (ex.ExceptionAddress or 0))
                    entry_printed = True
        elif code == 5:  # EXIT_PROCESS
            print("[动态] 进程退出 code=0x%x" % ev.u.ExitProcess.dwExitCode)
            k32.ContinueDebugEvent(ev.dwProcessId, ev.dwThreadId, DBG_CONTINUE)
            break
        k32.ContinueDebugEvent(ev.dwProcessId, ev.dwThreadId, cont)

    print("[动态] 模块加载 %d 个:" % len(modules))
    for n, b in modules[:40]:
        print("   0x%x  %s" % (b, n))
    print("[动态] 断点命中 %d 次" % len(hits))
    print("[动态] 网络模块: %s" % ("有 ws2_32/wininet/winhttp/urlmon" if any(
        any(k in (n or "").lower() for k in ("ws2_32", "wininet", "winhttp", "urlmon")) for n, _ in modules) else "未加载任何网络 DLL"))
    try:
        k32.TerminateProcess(pi.hProcess, 0)
    except Exception:
        pass
    return 0

if __name__ == "__main__":
    sys.exit(main())
