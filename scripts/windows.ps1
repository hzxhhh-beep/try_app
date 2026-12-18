param([switch]$QA,[switch]$Smoke)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$webview = '.tools\lib\net462'
$out = if ($Smoke) {'.build\Yanzhou-Smoke.exe'} elseif ($QA) {'.build\Yanzhou-Test.exe'} else {'release\Yanzhou.exe'}
New-Item -ItemType Directory -Force .build,release | Out-Null
$opts=@('/nologo','/codepage:65001','/target:winexe','/platform:x64','/optimize+','/win32manifest:windows\app.manifest','/win32icon:windows\app.ico',"/out:$out",
 '/r:System.Web.Extensions.dll','/r:System.Net.Http.dll','/r:System.Windows.Forms.dll','/r:System.Drawing.dll',
 '/resource:.tools\build\native\x64\WebView2Loader.dll,WebView2Loader.dll','/resource:.tools\LICENSE.txt,WebView2-LICENSE.txt')
foreach($dll in @('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll')){
 $opts+="/r:$webview\$dll"
 $opts+="/resource:$webview\$dll,$dll"
}
Get-ChildItem -LiteralPath web -File | ForEach-Object {$opts+="/resource:web\$($_.Name),web.$($_.Name)"}
if($Smoke){$opts+='/define:QA,SMOKE';$opts+='tests\Smoke.cs'}
elseif($QA){$opts+='/define:QA'}
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" @opts windows\Program.cs windows\Reader.cs
if($LASTEXITCODE -ne 0){throw 'Windows build failed'}
Copy-Item -LiteralPath .tools\LICENSE.txt -Destination release\WebView2-LICENSE.txt
Get-Item -LiteralPath $out | Select-Object FullName,Length
