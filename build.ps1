param([switch]$Restore)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:DOTNET_CLI_HOME = Join-Path $PWD '.tools/home'
$env:NUGET_PACKAGES = Join-Path $PWD '.tools/packages'
$env:DOTNET_CLI_TELEMETRY_OPTOUT='1'
$dotnet = if(Test-Path .tools/dotnet/dotnet.exe) { '.\.tools\dotnet\dotnet.exe' } else { 'dotnet' }
if($Restore) {
  & $dotnet restore src/MatAnalysis.csproj --source https://api.nuget.org/v3/index.json
  exit $LASTEXITCODE
}
& $dotnet publish src/MatAnalysis.csproj --no-restore -c Release -o publish/app
if($LASTEXITCODE){exit $LASTEXITCODE}
Copy-Item course/matanalysis-lessons.json publish/
Copy-Item course/UKAZATEL-PROGRAMMY.md,course/ISTOCHNIKI.md publish/
Copy-Item definitions.json publish/
if(Test-Path README.md){Copy-Item README.md publish/}
New-Item -ItemType Directory -Force -Path publish/licenses | Out-Null
Copy-Item licenses/* publish/licenses/

