$ErrorActionPreference = 'Stop'
$composeFile = Join-Path $PSScriptRoot '../compose.local.yaml'
$dockerArgs = @('--context', 'desktop-linux', 'compose', '-f', $composeFile)

docker @dockerArgs stop storychat
if ($LASTEXITCODE -ne 0) { throw 'Could not stop the local test instance.' }

try {
    docker @dockerArgs run --rm --service-ports connect
    if ($LASTEXITCODE -ne 0) { throw 'ChatGPT connection setup did not complete.' }
}
finally {
    docker @dockerArgs up -d storychat
    if ($LASTEXITCODE -ne 0) { throw 'Could not restart the local test instance.' }
}
