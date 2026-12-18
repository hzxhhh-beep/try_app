$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$files=Get-Item -LiteralPath release\Yanzhou.exe,release\Yanzhou.apk,release\WebView2-LICENSE.txt
$files+=Get-ChildItem -LiteralPath release -File -Filter '*.txt' | Where-Object { $_.Name -notin 'SHA256.txt','WebView2-LICENSE.txt'}
$files | ForEach-Object { "$((Get-FileHash -LiteralPath $_.FullName).Hash.ToLower())  $($_.Name)" } | Set-Content -LiteralPath release\SHA256.txt -Encoding utf8
$files+=Get-Item -LiteralPath release\SHA256.txt
Compress-Archive -LiteralPath $files.FullName -DestinationPath release\Yanzhou-1.0.zip -Force
$source=@('windows','android','web','scripts','tests','README.md','.gitignore','preview')
$source+=(Get-ChildItem -File -Filter '*.md' | Where-Object Name -ne 'README.md').FullName
Compress-Archive -LiteralPath $source -DestinationPath release\Yanzhou-source.zip -Force
$archive=[System.IO.Compression.ZipFile]::Open((Resolve-Path release\Yanzhou-source.zip).Path,[System.IO.Compression.ZipArchiveMode]::Update)
try{
 foreach($entry in @($archive.Entries | Where-Object { $_.FullName -match '__pycache__|[.]pyc$' })){$entry.Delete()}
 foreach($f in $files | Where-Object { $_.Extension -eq '.txt' -and $_.Name -ne 'SHA256.txt' }){
  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$f.FullName,'release/'+$f.Name) | Out-Null
 }
}finally{$archive.Dispose()}
Get-ChildItem -LiteralPath release -File | Select-Object Name,Length
