param(
    [string]$xpiPath = "dist\firefox-llm-sidebar-*.xpi"
)

Write-Host "=== Firefox LLM Sidebar 构建验证脚本 ===" -ForegroundColor Cyan
Write-Host ""

$xpiFiles = Get-ChildItem -Path $xpiPath -File
if ($xpiFiles.Count -eq 0) {
    Write-Host "❌ 未找到 XPI 文件: $xpiPath" -ForegroundColor Red
    exit 1
}

$xpiFile = $xpiFiles | Sort-Object LastWriteTime -Descending | Select-Object -First 1
Write-Host "正在验证: $($xpiFile.Name)" -ForegroundColor Yellow
Write-Host "大小: $($xpiFile.Length) 字节"
Write-Host ""

$tempDir = "dist\temp_verify_$(Get-Date -Format 'yyyyMMdd_HHmmss')"
$zipPath = $xpiFile.FullName + ".zip"
Copy-Item -Path $xpiFile.FullName -Destination $zipPath -Force
Expand-Archive -Path $zipPath -DestinationPath $tempDir -Force
Remove-Item $zipPath -Force

$requiredFiles = @(
    "manifest.json",
    "background/background.js",
    "content/content.js",
    "sidebar/sidebar.html",
    "sidebar/sidebar.js",
    "sidebar/sidebar.css",
    "options/options.html",
    "options/options.js",
    "options/options.css",
    "lib/llm-client.js",
    "lib/storage.js",
    "lib/error-reporter.js",
    "lib/stream-renderer.js",
    "lib/extractor.js",
    "lib/providers/openai_compat.js",
    "lib/providers/anthropic.js",
    "lib/providers/anthropic_compat.js",
    "lib/providers/gemini.js",
    "lib/providers/ollama.js",
    "vendor/marked.esm.js",
    "vendor/purify.es.mjs",
    "icons/icon-16.png",
    "icons/icon-32.png",
    "icons/icon-48.png",
    "icons/icon-128.png"
)

Write-Host "1. 检查关键文件..." -ForegroundColor Cyan
$missing = @()
foreach ($file in $requiredFiles) {
    $path = Join-Path $tempDir $file
    if (Test-Path $path) {
        Write-Host "  ✅ $file" -ForegroundColor Green
    } else {
        Write-Host "  ❌ $file" -ForegroundColor Red
        $missing += $file
    }
}

Write-Host ""
Write-Host "2. 检查 manifest.json 配置..." -ForegroundColor Cyan

$manifestPath = Join-Path $tempDir "manifest.json"
$manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json

Write-Host "  版本: $($manifest.version)"
Write-Host "  Manifest 版本: $($manifest.manifest_version)"

$bgScript = $manifest.background.scripts[0]
$bgPath = Join-Path $tempDir $bgScript
if (Test-Path $bgPath) {
    Write-Host "  ✅ background script: $bgScript" -ForegroundColor Green
} else {
    Write-Host "  ❌ background script: $bgScript 不存在" -ForegroundColor Red
    $missing += $bgScript
}

foreach ($cs in $manifest.content_scripts) {
    foreach ($js in $cs.js) {
        $jsPath = Join-Path $tempDir $js
        if (Test-Path $jsPath) {
            Write-Host "  ✅ content script: $js" -ForegroundColor Green
        } else {
            Write-Host "  ❌ content script: $js 不存在" -ForegroundColor Red
            $missing += $js
        }
    }
}

foreach ($iconSize in $manifest.icons.PSObject.Properties.Name) {
    $iconValue = $manifest.icons.$iconSize
    $iconPath = Join-Path $tempDir $iconValue
    if (Test-Path $iconPath) {
        Write-Host "  ✅ icon ${iconSize}: ${iconValue}" -ForegroundColor Green
    } else {
        Write-Host "  ❌ icon ${iconSize}: ${iconValue} 不存在" -ForegroundColor Red
        $missing += $iconValue
    }
}

Remove-Item $tempDir -Recurse -Force -ErrorAction SilentlyContinue

Write-Host ""
if ($missing.Count -eq 0) {
    Write-Host "=== ✅ 验证通过！所有文件都已正确包含 ===" -ForegroundColor Green
    exit 0
} else {
    Write-Host "=== ❌ 验证失败！缺失以下文件 ===" -ForegroundColor Red
    foreach ($file in $missing) {
        Write-Host "  - $file" -ForegroundColor Red
    }
    exit 1
}