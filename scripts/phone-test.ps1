param([switch]$Boot,[switch]$Stop,[switch]$Install,[switch]$Screen,[switch]$Status)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$root=(Get-Location).Path
$env:ANDROID_HOME="$root\.tools"
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
$env:ANDROID_USER_HOME="$root\.build\android-user"
$env:ANDROID_AVD_HOME="$root\.build\devices"
$env:ANDROID_EMULATOR_HOME=$env:ANDROID_USER_HOME
$env:ANDROID_ADB_SERVER_PORT="5041"
$env:ANDROID_SDK_HOME="$root\.build\android-user"
$env:ADB_MDNS_AUTO_CONNECT="0"
$adb="$env:ANDROID_HOME\platform-tools\adb.exe"
$device="emulator-5582"
if($Boot) {
 $avd="$env:ANDROID_AVD_HOME\YanzhouTest.avd"
 New-Item -ItemType Directory -Force $avd,$env:ANDROID_USER_HOME | Out-Null
 @("avd.ini.encoding=UTF-8","path=$avd","target=android-35") | Set-Content -Encoding ascii "$env:ANDROID_AVD_HOME\YanzhouTest.ini"
 @("AvdId=YanzhouTest","abi.type=x86_64","hw.cpu.arch=x86_64","hw.cpu.ncore=2","hw.ramSize=2048","hw.lcd.width=864","hw.lcd.height=1872","hw.lcd.density=360","hw.keyboard=yes","hw.mainKeys=no","hw.gpu.enabled=yes","hw.gpu.mode=swiftshader_indirect","hw.audioInput=no","hw.audioOutput=no","hw.camera.back=none","hw.camera.front=none","image.sysdir.1=system-images\android-35\default\x86_64\","disk.dataPartition.size=2300M","tag.id=default","tag.display=Default","runtime.network.speed=full","runtime.network.latency=none","showDeviceFrame=no","skin.name=864x1872","vm.heapSize=256") | Set-Content -Encoding ascii "$avd\config.ini"
 & $adb -P 5041 start-server
 $p=Start-Process -FilePath "$env:ANDROID_HOME\emulator\emulator.exe" -ArgumentList '-avd','YanzhouTest','-port','5582','-no-window','-no-audio','-no-boot-anim','-no-snapshot','-no-metrics','-gpu','swiftshader_indirect','-timezone','Asia/Shanghai' -WindowStyle Hidden -PassThru -RedirectStandardOutput "$root\.build\emu.log" -RedirectStandardError "$root\.build\emu-err.log"
 $p.Id
}
if($Status) {
 Get-Content .build\emu*.log -Tail 10
 & $adb -P 5041 -s $device shell getprop sys.boot_completed
 & $adb -P 5041 -s $device shell cmd webviewupdate help
}
if($Install) {
 & $adb -P 5041 -s $device install -r release\Yanzhou.apk
 & $adb -P 5041 -s $device shell am start -W -n cn.yanzhou.reader/.MainActivity
}
if($Screen) {
 & $adb -P 5041 -s $device shell screencap -p /data/local/tmp/yz-screen.png
 & $adb -P 5041 -s $device pull /data/local/tmp/yz-screen.png .build\screen.png
}
if($Stop) {
 & $adb -P 5041 -s $device emu kill
 & $adb -P 5041 kill-server
}
