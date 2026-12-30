# Deploys PAM to Azure Container Apps as the app "pam". Safe to run again. Run prepare-pam-data.ps1 first.
#   .\deploy-pam.ps1 -Check       checks everything and changes nothing
#   .\deploy-pam.ps1              builds with podman, pushes, deploys, turns on sign-in, opens the app, checks it
#   .\deploy-pam.ps1 -ClientId x  uses an app registration an administrator made (asks for its secret)
#   .\deploy-pam.ps1 -NewSecret   also makes a new sign-in secret (the secret lasts one year)
# The app stays internal until Microsoft sign-in is on. If any later check fails, it is made internal again.
param(
  [string]$AdminEmails = '',   # comma-separated PAM administrators; default: the account signed in to az
  [string]$ClientId = '',
  [switch]$NewSecret,
  [switch]$Check
)
$ErrorActionPreference = 'Stop'
$subscription = '4f576d65-8c46-4308-9321-05d1df628d21'
$group = 'ncode-rg'; $environment = 'ncode-env'; $registry = 'ncode6023'; $identity = 'ncode-id'
$account = 'ncode6023store'; $share = 'pam-data'; $app = 'pam'; $port = 3000
$registration = 'pam-container-app'; $secretName = 'microsoft-signin-secret'
$groupUrl = "https://management.azure.com/subscriptions/$subscription/resourceGroups/$group/providers/Microsoft.App"
$appUrl = "$groupUrl/containerApps/$app"; $api = 'api-version=2025-01-01'

# az runs through cmd.exe, so arguments must not hold & | < > ( ) or quotes.
function Invoke-Az {
  $ErrorActionPreference = 'Continue' # or PowerShell 5.1 stops at az's first error line, before the whole message is read
  $all = @(& az @args --only-show-errors 2>&1)
  $code = $LASTEXITCODE
  $message = @($all | Where-Object { $_ -is [Management.Automation.ErrorRecord] } | ForEach-Object { $_.Exception.Message }) -join ' '
  if ($code -ne 0) { throw "az $($args[0..2] -join ' ') failed: $message" }
  if ($message) { Write-Host $message }
  $all | Where-Object { $_ -isnot [Management.Automation.ErrorRecord] }
}
# A new app registration takes a moment to show up everywhere. Waits only while Microsoft Entra says it is not there yet.
function Invoke-AzWhenReady {
  for ($try = 1; ; $try++) {
    try { return Invoke-Az @args }
    catch {
      if ($try -ge 7 -or $_.Exception.Message -notmatch 'does not exist|doesn.t exist|not reference a valid application|must in the local tenant') { throw }
      Start-Sleep -Seconds 10
    }
  }
}
# Sends a JSON body from a temporary file, so keys never appear on a command line.
function Send-Arm([string]$method, [string]$url, $body) {
  $file = [IO.Path]::GetTempFileName()
  try {
    [IO.File]::WriteAllText($file, ($body | ConvertTo-Json -Depth 20))
    Invoke-Az rest --method $method --url "${url}?$api" --body "@$file" -o none
  } finally { Remove-Item $file -Force }
}
function Set-Ingress([string]$type) {
  Invoke-Az containerapp ingress enable -n $app -g $group --subscription $subscription --type $type --target-port $port --transport auto -o none
}
# Nothing when sign-in was never set up: Azure then answers AuthConfigNotFound. Any other error (a missing app too) stops the script.
function Get-SignIn {
  try { $all = Invoke-Az rest --method get --url "$appUrl/authConfigs?$api" -o json | Out-String | ConvertFrom-Json }
  catch { if ($_.Exception.Message -match '"code"\s*:\s*"AuthConfigNotFound"') { return }; throw }
  $all.value | Where-Object name -eq 'current' | ForEach-Object { $_.properties }
}
# True only when every page needs a sign-in from our tenant.
function Test-SignIn($s) {
  if (-not $s) { return $false }
  $aad = $s.identityProviders.azureActiveDirectory
  $others = @($s.identityProviders.PSObject.Properties | Where-Object { $_.Name -ne 'azureActiveDirectory' -and $_.Value })
  return ($s.platform.enabled -eq $true) -and ($s.globalValidation.unauthenticatedClientAction -eq 'RedirectToLoginPage') -and
    (-not $s.globalValidation.excludedPaths) -and ($others.Count -eq 0) -and [bool]$aad.registration.clientId -and
    ($aad.registration.openIdIssuer -eq "https://login.microsoftonline.com/$tenant/v2.0")
}

# --- 1. Checks (nothing is changed) ---
$who = Invoke-Az account show --subscription $subscription -o json | Out-String | ConvertFrom-Json
$tenant = $who.tenantId
if ($AdminEmails -eq '') { $AdminEmails = $who.user.name }
$envInfo = Invoke-Az containerapp env show -n $environment -g $group --subscription $subscription -o json | Out-String | ConvertFrom-Json
$hostName = "$app.$($envInfo.properties.defaultDomain)"
$callback = "https://$hostName/.auth/login/aad/callback"
$server = Invoke-Az acr show -n $registry --subscription $subscription --query loginServer -o tsv
$identityId = Invoke-Az identity show -n $identity -g $group --subscription $subscription --query id -o tsv
$exists = (Invoke-Az containerapp list -g $group --subscription $subscription --query "[?name=='$app'].name" -o tsv) -eq $app
$hasShare = (Invoke-Az storage share-rm list --storage-account $account -g $group --subscription $subscription --query "[?name=='$share'].name" -o tsv) -eq $share

$tag = Get-Date -Format 'yyyyMMdd-HHmmss'
$image = "$server/${app}:$tag"
$settings = [ordered]@{
  PORT = "$port"; PAM_DB_PATH = '/data/pam.db'; PAM_BASE_URL = "https://$hostName"
  # Test deployment: PAM then never sends to real recipients. No PAM_SMTP_HOST is set, so no email can be sent at all.
  PAM_DEPLOYMENT_ENVIRONMENT = 'test'; PAM_TEST_MODE = 'true'; PAM_EMAIL_TEST_MODE = 'true'; PAM_MPA_TEST_MODE = 'true'
  PAM_SCHEDULER = 'true' # nightly jobs run in the app, at Eastern times. Keep one replica (below), or each replica would run them on its own copy.
  # These jobs only load from Upstream, which this deployment does not have. They stay off, or the first one fails and the alert refresh is skipped.
  PAM_JOB_DISABLED = 'REFERENCE_DATA,GRANTS_AND_LINKS,PMS_DOCUMENTS_AND_LINES,ASSIGNMENTS,CONTACTS,APPLICATIONS,RECIPIENTS,REGISTRATION,HISTORY'
  PAM_REFRESH_TEST_REQUESTS = 'true' # each start gives 9 open payment requests fresh dates and makes the administrators extra owners of 2, in the app's local copy only
  PAM_TRUST_AZURE_AUTH = 'true'; PAM_TRUST_PROXY_AUTH = 'false'; PAM_TLS_TERMINATED_BY_PLATFORM = 'true'
  PAM_ALLOWED_EMAIL_DOMAIN = 'neevsys.com'; PAM_ADMIN_EMAILS = $AdminEmails
  PAM_SSO_LOGIN_URL = "https://$hostName/.auth/login/aad"
  PAM_SUPPORT_MAILBOX = 'pam-support@neevsys.com'
  PAM_EMAIL_ADMINS = 'demo.inbox@neevsys.com'; PAM_MPA_TEST_RECIPIENTS = 'demo.inbox@neevsys.com'; PAM_EMAIL_BCC = 'pam-shared@neevsys.com'
  PAM_MPA_NO_REPLY_ADDRESS = 'no-reply@neevsys.com'; PAM_MPA_INTAKE_ADDRESS = 'pam-intake@neevsys.com'
  PAM_MPA_DECISION_ADDRESS = 'pam-decision@neevsys.com'; PAM_MPA_DEAD_LETTER_MAILBOX = 'pam-deadletter@neevsys.com'
  PAM_MPA_ALLOWED_SENDER_DOMAINS = 'neevsys.com'; PAM_MPA_PROCESSING = 'true'
  PAM_MPA_MAILBOX_DIR = '/data/intake'; PAM_MPA_DECISION_MAILBOX_DIR = '/data/decisions'
  PAM_FEATURE_CONTACTEDIT = 'true'; PAM_FEATURE_ASSIGNMENTEDIT = 'true'
}
# PAM refuses any request the platform did not mark as HTTPS, so the probes send that header.
$get = @{ path = '/health'; port = $port; httpHeaders = @(@{ name = 'X-Forwarded-Proto'; value = 'https' }) }
$template = @{
  revisionSuffix = "r$tag"
  containers = @(@{
    name = $app; image = $image; resources = @{ cpu = 1.0; memory = '2Gi' }
    env = @($settings.GetEnumerator() | ForEach-Object { @{ name = $_.Key; value = $_.Value } })
    volumeMounts = @(@{ volumeName = 'seed'; mountPath = '/seed' })
    probes = @(
      @{ type = 'Startup'; httpGet = $get; periodSeconds = 20; timeoutSeconds = 5; failureThreshold = 10 }
      @{ type = 'Readiness'; httpGet = $get; periodSeconds = 15; timeoutSeconds = 10; failureThreshold = 4 }
      @{ type = 'Liveness'; httpGet = $get; periodSeconds = 30; timeoutSeconds = 15; failureThreshold = 5 }
    )
  })
  scale = @{ minReplicas = 1; maxReplicas = 1 }
  volumes = @(@{ name = 'seed'; storageType = 'AzureFile'; storageName = $share })
}
$newApp = @{
  location = $envInfo.location
  identity = @{ type = 'UserAssigned'; userAssignedIdentities = @{ $identityId = @{} } }
  properties = @{
    environmentId = $envInfo.id
    configuration = @{
      activeRevisionsMode = 'Single'
      ingress = @{ external = $false; targetPort = $port; transport = 'Auto'; allowInsecure = $false }
      registries = @(@{ server = $server; identity = $identityId })
      identitySettings = @(@{ identity = $identityId; lifecycle = 'None' }) # used to pull the image only, not available to PAM
    }
    template = $template
  }
}

if ($Check) {
  $file = [IO.Path]::GetTempFileName()
  try {
    $resource = $newApp + @{ type = 'Microsoft.App/containerApps'; apiVersion = '2025-01-01'; name = $app }
    $arm = @{ '$schema' = 'https://schema.management.azure.com/schemas/2019-04-01/deploymentTemplate.json#'; contentVersion = '1.0.0.0'; resources = @($resource) }
    [IO.File]::WriteAllText($file, ($arm | ConvertTo-Json -Depth 24))
    $state = Invoke-Az deployment group validate -g $group --subscription $subscription --template-file $file --query properties.provisioningState -o tsv
  } finally { Remove-Item $file -Force }
  "Azure accepts the app definition: $state"
  "App '$app' exists: $exists. Share '$share' exists: $hasShare."
  if ($exists) { "Sign-in is fully on: $(Test-SignIn (Get-SignIn))" }
  "Address: https://$hostName"
  "PAM administrators: $AdminEmails"
  'Nothing was changed.'
  return
}
if (-not $hasShare) { throw "The file share '$share' does not exist. Run .\prepare-pam-data.ps1 first." }

# An app that is already open must have sign-in on before anything else happens.
if ($exists) {
  $isOpen = (Invoke-Az containerapp show -n $app -g $group --subscription $subscription --query properties.configuration.ingress.external -o tsv) -eq 'true'
  if ($isOpen -and -not (Test-SignIn (Get-SignIn))) { 'Sign-in is not fully on: making the app internal.'; Set-Ingress internal }
}

# --- 2. Build the image here with podman, from a folder that holds only the files the Dockerfile needs, and push it ---
if (-not (Get-Command podman -ErrorAction SilentlyContinue)) { throw 'podman is not installed or not on the PATH.' }
$stage = Join-Path ([IO.Path]::GetTempPath()) "pam-build-$tag-$PID"
try {
  New-Item -ItemType Directory "$stage\docs\reference" -Force | Out-Null
  foreach ($f in 'Dockerfile', 'docker-entrypoint.sh', 'refresh-test-requests.cjs', 'package.json', 'package-lock.json', 'tsconfig.json') { Copy-Item "$PSScriptRoot\$f" $stage }
  Copy-Item "$PSScriptRoot\src" "$stage\src" -Recurse
  Copy-Item "$PSScriptRoot\docs\reference\lov" "$stage\docs\reference\lov" -Recurse
  $bad = @(Get-ChildItem $stage -Recurse -File -Force | Where-Object { $_.Extension -in '.db', '.sqlite' -or $_.Name -like '.env*' })
  if ($bad.Count -gt 0) { throw "A database or settings file is in the build folder: $($bad.Name -join ', ')" }
  if ((& podman machine inspect --format '{{.State}}') -ne 'running') {
    'Starting the podman machine...'
    & podman machine start
    if ($LASTEXITCODE -ne 0) { throw 'The podman machine did not start (see the message above). Nothing was deployed.' }
  }
  "Building $image (a few minutes)..."
  & podman build --platform linux/amd64 -t $image $stage
  if ($LASTEXITCODE -ne 0) { throw 'The image build failed (see the message above). Nothing was pushed or deployed.' }
  # The token goes through standard input only. The login file is in the temporary folder, which is deleted below.
  $OutputEncoding = [Text.Encoding]::ASCII
  $login = "$stage\login.json"
  Invoke-Az acr login -n $registry --subscription $subscription --expose-token --query accessToken -o tsv |
    & podman login $server --username 00000000-0000-0000-0000-000000000000 --password-stdin --authfile $login
  if ($LASTEXITCODE -ne 0) { throw "podman could not log in to $server (see the message above). Nothing was pushed or deployed." }
  "Pushing $image..."
  & podman push --authfile $login $image
  if ($LASTEXITCODE -ne 0) { throw "The push to $server failed (see the message above). Nothing was deployed." }
} finally { if (Test-Path $stage) { Remove-Item $stage -Recurse -Force } }

# --- 3. Read-only link from the environment to the share, then the app (new apps are internal) ---
$key = Invoke-Az storage account keys list -g $group -n $account --subscription $subscription --query '[0].value' -o tsv
Send-Arm put "$groupUrl/managedEnvironments/$environment/storages/$share" @{ properties = @{ azureFile = @{ accountName = $account; accountKey = $key; shareName = $share; accessMode = 'ReadOnly' } } }
$key = $null
if ($exists) { "Updating '$app'..."; Send-Arm patch $appUrl @{ properties = @{ template = $template } } }
else { "Creating '$app' (internal only)..."; Send-Arm put $appUrl $newApp }

$revision = "$app--r$tag"
$deadline = (Get-Date).AddMinutes(10)
do {
  Start-Sleep -Seconds 10
  $ready = Invoke-Az containerapp show -n $app -g $group --subscription $subscription --query properties.latestReadyRevisionName -o tsv
} until ($ready -eq $revision -or (Get-Date) -gt $deadline)
if ($ready -ne $revision) { throw "The new version did not become healthy in 10 minutes. See: az containerapp logs show -n $app -g $group --type system" }
"Running: $revision"

# --- 4. Microsoft sign-in, our tenant only, on every page ---
$signIn = Get-SignIn
if ((Test-SignIn $signIn) -and -not $NewSecret -and $ClientId -eq '') { 'Sign-in is already on.' }
else {
  try {
    if ($ClientId -ne '') {
      $typed = Read-Host "Client secret of app registration $ClientId" -AsSecureString
      $secret = (New-Object System.Net.NetworkCredential('', $typed)).Password
    } else {
      $found = @(Invoke-Az ad app list --display-name $registration --query "[?displayName=='$registration'].appId" -o tsv)
      if ($found.Count -gt 1) { throw "More than one app registration is named $registration. Run again with -ClientId." }
      if ($found.Count -eq 1 -and $found[0]) {
        $ClientId = $found[0]
        $uris = @(Invoke-Az ad app show --id $ClientId --query 'web.redirectUris[]' -o tsv)
        if ($uris -notcontains $callback) { throw "The app registration $registration is used for something else. Run again with -ClientId." }
      } else {
        $ClientId = Invoke-Az ad app create --display-name $registration --sign-in-audience AzureADMyOrg --web-redirect-uris $callback --enable-id-token-issuance true --query appId -o tsv
      }
      if (-not (Invoke-Az ad sp list --filter "appId eq '$ClientId'" --query '[].id' -o tsv)) { Invoke-AzWhenReady ad sp create --id $ClientId -o none }
      $secret = Invoke-AzWhenReady ad app credential reset --id $ClientId --append --display-name 'container app sign-in' --years 1 --query password -o tsv
    }
    if (-not $secret) { throw 'No client secret.' }
  } catch {
    Set-Ingress internal
    Write-Warning $_.Exception.Message
    @"

STOPPED: the app registration could not be set up. PAM is running but stays internal; nobody can open it.
If the message above is about privileges, ask a Microsoft Entra administrator of tenant $tenant for this:

  1. An app registration named "$registration"
     - Supported accounts: this organization only (single tenant)
     - Platform: Web. Redirect URI: $callback
     - ID tokens turned on (Authentication page)
     - Its enterprise application (service principal) created
     - Permissions: Microsoft Graph openid, profile, email (delegated), with admin consent
  2. A client secret for it
  3. Send back the Application (client) ID, and the secret through a safe channel

Then run:  .\deploy-pam.ps1 -ClientId <application id>
"@
    exit 1
  }
  Invoke-Az containerapp secret set -n $app -g $group --subscription $subscription --secrets "$secretName=$secret" -o none
  $secret = $null
  Send-Arm put "$appUrl/authConfigs/current" @{ properties = @{
    platform = @{ enabled = $true }
    globalValidation = @{ unauthenticatedClientAction = 'RedirectToLoginPage'; redirectToProvider = 'azureactivedirectory' }
    httpSettings = @{ requireHttps = $true }
    identityProviders = @{ azureActiveDirectory = @{
      enabled = $true
      registration = @{ clientId = $ClientId; clientSecretSettingName = $secretName; openIdIssuer = "https://login.microsoftonline.com/$tenant/v2.0" }
      validation = @{ allowedAudiences = @($ClientId) }
    } }
  } }
}
if (-not (Test-SignIn (Get-SignIn))) { Set-Ingress internal; throw 'Sign-in is not fully on. The app stays internal.' }

# --- 5. Open the app, then prove that a signed-out request never reaches PAM ---
'Sign-in is on. Opening the app...'
$verified = $false
try {
  Set-Ingress external
  $url = "https://$hostName"
  $loginPage = "^https://login\.(microsoftonline\.com|windows\.net)/$tenant/"
  # curl.exe: status and redirect address of one signed-out request.
  function Get-SignedOut([string]$path, [string[]]$more = @()) {
    $r = (& curl.exe -s -m 20 -o NUL -w '%{http_code};%{redirect_url}' -A 'Mozilla/5.0' -H 'Accept: text/html' @more "$url$path") -split ';', 2
    [pscustomobject]@{ Status = $r[0]; To = $r[1] }
  }
  $deadline = (Get-Date).AddMinutes(4)
  do {
    $first = Get-SignedOut '/'
    if ($first.Status -like '2*') { throw 'PAM answered a signed-out request.' }
    if ($first.To -match $loginPage) { break }
    Start-Sleep -Seconds 5
  } until ((Get-Date) -gt $deadline)
  if ($first.To -notmatch $loginPage) { throw "A signed-out request got $($first.Status) $($first.To), not the Microsoft sign-in page." }
  $fake = @('-H', 'X-MS-CLIENT-PRINCIPAL-NAME: admin.test@neevsys.com')
  $tests = @(
    @('/grants', @()), @('/home', @()), @('/sign-in', @()), @('/health', @()), @('/pam.css', @()), @('/grants/export', @()),
    @('/grants with a made-up identity', $fake), @('/grants as POST', @('-X', 'POST', '-d', 'a=1'))
  )
  foreach ($t in $tests) {
    $path = ($t[0] -split ' ')[0]
    $r = Get-SignedOut $path $t[1]
    $blocked = $r.To -match $loginPage -or $r.Status -in '401', '403'
    "  signed out, $($t[0]): $($r.Status) $(if ($blocked) { 'blocked' } else { 'NOT BLOCKED' })"
    if (-not $blocked) { throw "Signed-out request to $($t[0]) was not sent to sign-in." }
  }
  $verified = $true
} finally {
  if (-not $verified) { 'The check did not pass: making the app internal again.'; Set-Ingress internal }
}
''
'PAM is ready. Signed-out requests get the Microsoft sign-in page.'
$url
