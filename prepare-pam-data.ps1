# Makes a clean copy of the real PAM database and uploads it to the private file share "pam-data".
# The contact types come from the Appian copy, and the alerts are recalculated for today. No email is sent.
# The original and the Appian copy are only read. Safe to run again: it replaces the clean copy and the uploaded file.
#   .\prepare-pam-data.ps1             clean copy, then upload
#   .\prepare-pam-data.ps1 -NoUpload   clean copy only
param(
  [string]$Source = "$HOME\Desktop\pam-seed\pam-real.db",
  [string]$Clean = "$HOME\Desktop\pam-seed\pam-clean.db",
  [string]$Appian = "$HOME\Desktop\pam-seed\appian.db",
  [switch]$NoUpload
)
$ErrorActionPreference = 'Stop'
$subscription = '4f576d65-8c46-4308-9321-05d1df628d21'
$group = 'ncode-rg'
$account = 'ncode6023store'
$share = 'pam-data'

foreach ($file in $Source, $Appian) { if (-not (Test-Path $file)) { throw "Database not found: $file" } }
# The alert refresh is the app's own code, so it is built first.
npm --prefix $PSScriptRoot run build
if ($LASTEXITCODE -ne 0) { throw 'The build failed. Nothing was made or uploaded.' }
node --no-warnings "$PSScriptRoot\prepare-pam-data.cjs" $Source $Clean $Appian
if ($LASTEXITCODE -ne 0) { throw 'The clean copy was not made. Nothing was uploaded.' }

# The container checks this hash after copying the file, so it never starts on a half-uploaded database.
$hash = (Get-FileHash $Clean -Algorithm SHA256).Hash.ToLower()
$hashFile = "$Clean.sha256"
[IO.File]::WriteAllText($hashFile, "$hash  pam.db`n")
"Clean copy: $Clean ($([math]::Round((Get-Item $Clean).Length / 1MB)) MB)"
if ($NoUpload) { 'Not uploaded (-NoUpload).'; return }

function Invoke-Az {
  $out = & az @args --subscription $subscription --only-show-errors
  if ($LASTEXITCODE -ne 0) { throw "az $($args[0..2] -join ' ') failed." }
  $out
}
try {
  $env:AZURE_STORAGE_ACCOUNT = $account
  $env:AZURE_STORAGE_KEY = Invoke-Az storage account keys list -g $group -n $account --query '[0].value' -o tsv
  Invoke-Az storage share create --name $share --quota 5 -o none
  'Uploading (about 300 MB)...'
  Invoke-Az storage file upload --share-name $share --source $Clean --path pam.db --no-progress -o none
  Invoke-Az storage file upload --share-name $share --source $hashFile --path pam.db.sha256 --no-progress -o none
  $size = Invoke-Az storage file show --share-name $share --path pam.db --query 'properties.contentLength' -o tsv
  if ([long]$size -ne (Get-Item $Clean).Length) { throw 'The uploaded file has the wrong size. Run this script again.' }
  "Uploaded to $account/$share. A running PAM picks it up at its next start."
} finally {
  Remove-Item Env:AZURE_STORAGE_KEY, Env:AZURE_STORAGE_ACCOUNT -ErrorAction SilentlyContinue
}
