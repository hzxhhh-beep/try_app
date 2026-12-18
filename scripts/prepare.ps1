param([switch]$Emulator)
$ErrorActionPreference="Stop"
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
New-Item -ItemType Directory -Path .tools -Force | Out-Null
function Get-DevelopmentPackage([string]$Name,[string]$Url,[string]$SHA256,[string]$Check,[string]$Dest='.tools'){
 if(Test-Path -LiteralPath $Check){return}
 New-Item -ItemType Directory -Path $Dest -Force | Out-Null
 $zip=".tools\$Name.zip"
 if(!(Test-Path -LiteralPath $zip)){
   & curl.exe -fsSL --retry 2 --max-time 900 -o $zip $Url
   if($LASTEXITCODE -ne 0){throw "Could not retrieve $Name"}
 }
 if((Get-FileHash -LiteralPath $zip).Hash -ne $SHA256){throw "SHA-256 mismatch on $Name"}
 if($Name -eq 'webview'){
    & tar.exe -xf $zip -C $Dest build/native/x64/WebView2Loader.dll lib/net462 LICENSE.txt
 }else{
    & tar.exe -xf $zip -C $Dest
 }
 if($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $Check)){throw "Could not unpack $Name"}
}
$google='https://dl.google.com/android/repository'
Get-DevelopmentPackage webview 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg' 'EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74' '.tools\lib\net462\Microsoft.Web.WebView2.Core.dll'
Get-DevelopmentPackage jdk 'https://corretto.aws/downloads/resources/17.0.21.1.2/amazon-corretto-17.0.21.1.2-windows-x64-jdk.zip' '2C8F079D861A42574718085186DCCD0A15376DD6922F6ABD395B4BE436D780C2' '.tools\jdk17.0.21_1\bin\javac.exe'
Get-DevelopmentPackage build "$google/build-tools_r35_windows.zip" '5753C679A1B90BCF6FBC9945A2CE39DFB9E74F1DF0831A1E1866AE5B594326F0' '.tools\android-15\aapt2.exe'
Get-DevelopmentPackage platform "$google/platform-35_r02.zip" '0988CACAD01B38A18A47BAC14A0695F246BC76C1B06C0EEB8EB0DC825AB0C8E0' '.tools\android-35\android.jar'
if($Emulator){
 Get-DevelopmentPackage adb "$google/platform-tools_r37.0.3-win.zip" '89D108360A3BF2924D3BEA837239EDACCC22FD6FF5BEFD3787C4348A9FE4F09D' '.tools\platform-tools\adb.exe'
 Get-DevelopmentPackage emu "$google/emulator-windows_x64-16970787.zip" 'D069EAB462EA1DA4A18E21B0887C4F95EA240FFBA26A1760DB056A6F1B0C0338' '.tools\emulator\emulator.exe'
 Get-DevelopmentPackage phone "$google/sys-img/android/x86_64-35_r02.zip" '6DD7DE33E63EF105CF2FABEA6BADDA1DBE7665C96D8908E5F6E1407E63FF4556' '.tools\system-images\android-35\default\x86_64\system.img' '.tools\system-images\android-35\default'
}
