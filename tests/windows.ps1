$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$profileId=[guid]::NewGuid().ToString('N')
$exe=(Resolve-Path 'publish/app/MatAnalysis.exe').Path
foreach($pass in 1,2){
  $start=Get-Date
  $proc=Start-Process -FilePath $exe -ArgumentList '--verify',"--profile=$profileId" -WorkingDirectory $PWD.Path -WindowStyle Hidden -PassThru
  if(!$proc.WaitForExit(70000)){throw "Timeout on pass $pass"}
  if($proc.ExitCode -ne 0){
    if((Get-Item test-output/error.txt -ErrorAction SilentlyContinue).LastWriteTime -ge $start){Get-Content test-output/error.txt -Encoding UTF8}
    throw "Pass $pass failed ($($proc.ExitCode))"
  }
  Get-Content test-output/windows-result.txt -Tail 1 -Encoding UTF8
}
