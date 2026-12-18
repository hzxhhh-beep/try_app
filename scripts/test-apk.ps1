$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$bin=(Get-ChildItem .tools -Directory -Filter 'jdk17*'|Select-Object -First 1).FullName+'\bin'
$platform='.tools\android-35\android.jar'
$build='.tools\android-15'
$work='.build\test-apk'
New-Item -ItemType Directory -Force "$work\dex","$work\classes" | Out-Null
function Assert-Built([string]$step) { if($LASTEXITCODE -ne 0){throw "$step failed"} }
& "$build\aapt2.exe" link -I $platform --manifest tests\android\AndroidManifest.xml -o "$work\app.apk"
Assert-Built 'test link'
& "$bin\javac.exe" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform;$build\core-lambda-stubs.jar" -cp .build\apk\classes.jar -d "$work\classes" tests\android\AlarmTest.java
Assert-Built 'test javac'
& "$bin\java.exe" -cp "$build\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib $platform --classpath .build\apk\classes.jar --output "$work\dex" "$work\classes\cn\yanzhou\reader\AlarmTest.class"
Assert-Built 'test dex'
& "$bin\jar.exe" uf "$work\app.apk" -C "$work\dex" classes.dex
Assert-Built 'test packing'
& "$build\zipalign.exe" -f 4 "$work\app.apk" "$work\aligned.apk"
Assert-Built 'test zipalign'
& "$bin\java.exe" -jar "$build\lib\apksigner.jar" sign --ks .private\yanzhou.p12 --ks-pass file:.private\signing-pass --ks-key-alias yanzhou --out "$work\test.apk" "$work\aligned.apk"
Assert-Built 'test signing'
