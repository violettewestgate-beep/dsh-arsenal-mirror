# 耄耋工具链一键装：把「本机无 nmap/sqlmap/nuclei/ffuf」这个真瓶颈补掉
#
# 装到 C:\Tools（无需管理员），装完自动加用户 PATH。
#   nmap      端口/服务指纹      winget（要 UAC）或 zip 兜底
#   ffuf      目录/参数爆破      GitHub release zip
#   nuclei    POC 批量打         GitHub release zip
#   httpx     HTTP 指纹/存活     GitHub release zip
#   subfinder 子域枚举           GitHub release zip
#   sqlmap    注入               git clone（有 git 时）或 zip
#
# 用法：
#   powershell -ExecutionPolicy Bypass -File scripts/install-toolchain.ps1
#   powershell -ExecutionPolicy Bypass -File scripts/install-toolchain.ps1 -Only ffuf,nuclei

param(
  [string[]]$Only = @("ffuf", "nuclei", "httpx", "subfinder", "sqlmap", "nmap"),
  [string]$ToolsRoot = "C:\Tools",
  [switch]$SkipPath
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# -File 传参时 "ffuf,nuclei" 是单个字符串，这里拆开再比
$Only = @($Only | ForEach-Object { $_ -split "," } | ForEach-Object { $_.Trim() } | Where-Object { $_ })

function Say($m, $c = "Cyan") { Write-Host "    $m" -ForegroundColor $c }
function Step($m) { Write-Host "`n==> $m" -ForegroundColor Cyan }

function Get-Zip($url, $dest) {
  $tmp = Join-Path $env:TEMP ("mdl-" + [guid]::NewGuid().ToString("N") + ".zip")
  try {
    Invoke-WebRequest -Uri $url -OutFile $tmp -UseBasicParsing -TimeoutSec 600
    if (!(Test-Path $dest)) { New-Item -ItemType Directory -Path $dest -Force | Out-Null }
    Expand-Archive -Path $tmp -DestinationPath $dest -Force
    return $true
  } catch {
    Say "下载失败：$url（$($_.Exception.Message)）" "Yellow"
    return $false
  } finally {
    Remove-Item $tmp -Force -ErrorAction SilentlyContinue
  }
}

function Latest-Asset($repo, $pattern) {
  try {
    $rel = Invoke-RestMethod -Uri ($script:MirrorPrefix + "https://api.github.com/repos/$repo/releases/latest") -Headers @{ "User-Agent" = "maodie-toolchain" } -TimeoutSec 60
    $hit = $rel.assets | Where-Object { $_.name -match $pattern } | Select-Object -First 1
    if ($hit) { return $script:MirrorPrefix + $hit.browser_download_url }
  } catch { }
  return $null
}

# 挑一个能连上的 GitHub 出口：直连 -> gh-proxy.com -> mirror.ghproxy.com
function Pick-Mirror() {
  foreach ($m in @("", "https://gh-proxy.com/", "https://mirror.ghproxy.com/")) {
    try {
      $r = Invoke-WebRequest -Uri ($m + "https://api.github.com/rate_limit") -UseBasicParsing -TimeoutSec 8 -Method Head
      if ($r.StatusCode -ge 200) { return $m }
    } catch { }
  }
  return $null
}

if (!(Test-Path $ToolsRoot)) { New-Item -ItemType Directory -Path $ToolsRoot -Force | Out-Null }
$arch = if ([Environment]::Is64BitOperatingSystem) { "amd64" } else { "386" }
Say "目标目录 $ToolsRoot（架构 $arch）"

Step "探测 GitHub 出口"
$script:MirrorPrefix = Pick-Mirror
if ($null -eq $script:MirrorPrefix) {
  Say "直连和已知镜像都不通，GitHub 系工具装不了；内置 Node 扫描器仍可用" "Yellow"
  $script:MirrorPrefix = ""
} else {
  Say ("走：" + $(if ($script:MirrorPrefix) { $script:MirrorPrefix } else { "直连" })) "Green"
}

$done = @()
$fail = @()

# ── ffuf / nuclei / httpx / subfinder：都是单 exe 的 GitHub release zip ──
$gh = @{
  ffuf      = @{ repo = "ffuf/ffuf";                 pattern = "windows_$arch\.zip$";  exe = "ffuf.exe" }
  nuclei    = @{ repo = "projectdiscovery/nuclei";   pattern = "windows_$arch\.zip$";  exe = "nuclei.exe" }
  httpx     = @{ repo = "projectdiscovery/httpx";    pattern = "windows_$arch\.zip$";  exe = "httpx.exe" }
  subfinder = @{ repo = "projectdiscovery/subfinder"; pattern = "windows_$arch\.zip$"; exe = "subfinder.exe" }
}

foreach ($t in $Only) {
  if (-not $gh.ContainsKey($t)) { continue }
  Step "$t"
  $cfg = $gh[$t]
  $dir = Join-Path $ToolsRoot $t
  $exists = Get-ChildItem -Path $dir -Recurse -Filter $cfg.exe -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($exists) { Say "已存在：$($exists.FullName)" "Green"; $done += $t; continue }
  $url = Latest-Asset $cfg.repo $cfg.pattern
  if (-not $url) { Say "拿不到 release 地址（网络或限流）" "Yellow"; $fail += $t; continue }
  Say "下载 $url"
  if (Get-Zip $url $dir) {
    $exe = Get-ChildItem -Path $dir -Recurse -Filter $cfg.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($exe) { Say "装好：$($exe.FullName)" "Green"; $done += $t } else { Say "解压了但没找到 $($cfg.exe)" "Yellow"; $fail += $t }
  } else { $fail += $t }
}

# ── sqlmap：走镜像下 zip（git clone 直连 GitHub 会卡死在这边的网络上）──
if ($Only -contains "sqlmap") {
  Step "sqlmap"
  $dir = Join-Path $ToolsRoot "sqlmap"
  if (Test-Path (Join-Path $dir "sqlmap.py")) {
    Say "已存在：$dir" "Green"; $done += "sqlmap"
  } else {
    $zipUrl = $script:MirrorPrefix + "https://github.com/sqlmapproject/sqlmap/archive/refs/heads/master.zip"
    if (Get-Zip $zipUrl $dir) {
      $inner = Get-ChildItem $dir -Directory -Filter "sqlmap-*" | Select-Object -First 1
      if ($inner) { Copy-Item "$($inner.FullName)\*" $dir -Recurse -Force -ErrorAction SilentlyContinue }
      if (Test-Path (Join-Path $dir "sqlmap.py")) { Say "装好：$dir" "Green"; $done += "sqlmap" } else { Say "解开但没找到 sqlmap.py" "Yellow"; $fail += "sqlmap" }
    } else { $fail += "sqlmap" }
  }
}

# ── nmap：winget 走 UAC；没有 winget 就提示官方安装包 ──
if ($Only -contains "nmap") {
  Step "nmap"
  if (Get-Command nmap -ErrorAction SilentlyContinue) {
    Say "已在 PATH：$((Get-Command nmap).Source)" "Green"; $done += "nmap"
  } elseif (Get-Command winget -ErrorAction SilentlyContinue) {
    Say "winget 安装（会弹 UAC）"
    try {
      & winget install -e --id Insecure.Nmap --accept-package-agreements --accept-source-agreements 2>&1 | Out-Null
      if (Get-Command nmap -ErrorAction SilentlyContinue) { Say "装好" "Green"; $done += "nmap" } else { Say "winget 装完但 PATH 还没刷新，重开终端再试" "Yellow"; $fail += "nmap(待刷新)" }
    } catch { Say "winget 失败：$($_.Exception.Message)" "Yellow"; $fail += "nmap" }
  } else {
    Say "没有 winget。手动装：https://nmap.org/download.html" "Yellow"; $fail += "nmap"
  }
}

# ── PATH ──
if (-not $SkipPath) {
  Step "写用户 PATH"
  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $add = @()
  foreach ($t in @("ffuf", "nuclei", "httpx", "subfinder")) {
    $d = Join-Path $ToolsRoot $t
    if (Test-Path $d) { $add += $d }
  }
  if (Test-Path (Join-Path $ToolsRoot "sqlmap")) { $add += (Join-Path $ToolsRoot "sqlmap") }
  foreach ($d in $add) {
    if ($userPath -notlike "*$d*") { $userPath = ($userPath.TrimEnd(";") + ";" + $d).TrimStart(";") }
  }
  [Environment]::SetEnvironmentVariable("Path", $userPath, "User")
  Say "已追加：$($add -join ", ")" "Green"
  Say "当前进程临时生效"
  foreach ($d in $add) { if ($env:Path -notlike "*$d*") { $env:Path = $env:Path + ";" + $d } }
}

Step "结果"
Say ("装好：" + ($(if ($done) { $done -join ", " } else { "无" }))) "Green"
if ($fail) { Say ("没成：" + ($fail -join ", ")) "Yellow" }
Say "自检：node -e ""const{detectTools}=await import('./lib/exec.js');console.log((await detectTools({only:['nmap','ffuf','nuclei','httpx','subfinder']})).available.map(t=>t.name+' '+t.version).join('\n'))""" "Gray"
Say "装完重开 DSH，maodie_pentest_auto depth=deep 才会真正调它们"
