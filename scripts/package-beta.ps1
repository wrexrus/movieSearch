$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
  npm.cmd run beta
  if ($LASTEXITCODE) { throw 'Build failed' }
  $manifest = Get-Content beta/manifest.json -Raw | ConvertFrom-Json
  if ($manifest.host_permissions.Count -ne 1 -or $manifest.host_permissions[0] -ne 'https://search-movieee.searchmovie.workers.dev/*') { throw 'Unexpected backend' }
  $files = Get-ChildItem beta -File -Recurse
  foreach ($file in $files) {
    if ($file.Name -notmatch '^(icon(16|32|48|128)\.png|background\.js|index\.html|privacy\.html|manifest\.json|tmdb\.svg|Patrick-Hand-LICENSE\.txt|index-[\w-]+\.(css|js)|patrick-hand-[\w-]+\.woff2?)$') { throw "Unexpected file $file" }
  }
  Copy-Item scripts/INSTALL.txt beta/INSTALL.txt
  $notices = foreach ($package in 'react','react-dom','scheduler','react-icons','fuse.js','tailwindcss') {
    $package
    Get-Content -Raw "node_modules/$package/LICENSE"
  }
  Set-Content beta/NOTICES.txt -Value $notices -Encoding utf8
  New-Item release -ItemType Directory -Force | Out-Null
  $zip = "release/Movieee-Beta-$($manifest.version).zip"
  Compress-Archive -Path beta/* -DestinationPath $zip -Force
  Get-FileHash $zip
} finally { Pop-Location }
