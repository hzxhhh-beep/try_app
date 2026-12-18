$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$jdk=(Get-ChildItem .tools -Directory -Filter 'jdk17*' | Select-Object -First 1).FullName
$bin="$jdk\bin"
$build='.tools\android-15'
$platform='.tools\android-35\android.jar'
$work='.build\apk'
New-Item -ItemType Directory -Force $work,"$work\classes","$work\dex","$work\gen",.private,release | Out-Null
function Assert-Built([string]$step) { if ($LASTEXITCODE -ne 0) {throw "$step failed"} }
& "$build\aapt2.exe" compile --dir android\res -o "$work\res.zip"
Assert-Built 'resource compilation'
& "$build\aapt2.exe" link -I $platform --manifest android\AndroidManifest.xml --java "$work\gen" -A web -o "$work\app.apk" "$work\res.zip"
Assert-Built 'linking'
$javaFiles=Get-ChildItem -Path android,"$work\gen" -Recurse -Filter *.java | Select-Object -ExpandProperty FullName
& "$bin\javac.exe" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform;$build\core-lambda-stubs.jar" -d "$work\classes" @javaFiles
Assert-Built 'javac'
& "$bin\jar.exe" cf "$work\classes.jar" -C "$work\classes" .
Assert-Built 'jar'
& "$bin\java.exe" -cp "$build\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib $platform --output "$work\dex" "$work\classes.jar"
Assert-Built 'dex'
& "$bin\jar.exe" uf "$work\app.apk" -C "$work\dex" classes.dex
Assert-Built 'packing'
& "$build\zipalign.exe" -f -p 4 "$work\app.apk" "$work\aligned.apk"
Assert-Built 'zipalign'
$ks='.private\yanzhou.p12'
$keyfile='.private\signing-pass'
if((Test-Path $ks) -and !(Test-Path $keyfile)){throw 'Restore the original signing password in .private'}
if(!(Test-Path $keyfile)){
  $bytes=New-Object byte[] 32
  $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $rng.Dispose()
  [IO.File]::WriteAllText((Join-Path (Get-Location).Path $keyfile),[Convert]::ToBase64String($bytes))
}
if(!(Test-Path $ks)){
 & "$bin\keytool.exe" -genkeypair -keystore $ks -alias yanzhou -keyalg RSA -keysize 3072 -validity 11000 -dname 'CN=Yanzhou Local Build' -storetype PKCS12 -storepass:file $keyfile -keypass:file $keyfile
 Assert-Built 'local signing key'
}
& "$bin\java.exe" -jar "$build\lib\apksigner.jar" sign --ks $ks --ks-pass "file:$keyfile" --ks-key-alias yanzhou --out release\Yanzhou.apk --v4-signing-enabled false "$work\aligned.apk"
Assert-Built 'sign'
& "$bin\java.exe" -jar "$build\lib\apksigner.jar" verify --verbose --print-certs release\Yanzhou.apk
Assert-Built 'signature verification'
Get-Item release\Yanzhou.apk | Select-Object FullName,Length
