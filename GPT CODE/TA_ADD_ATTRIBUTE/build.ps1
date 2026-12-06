param(
    [string]$AutoCADPath = '',
    [string]$RuntimePath = '',
    [switch]$Tests
)

$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
if (-not $AutoCADPath) {
    $AutoCADPath = @('C:\Program Files\Autodesk\AutoCAD 2026', 'C:\Program Files\Autodesk\AutoCAD 2025') |
        Where-Object { Test-Path -LiteralPath (Join-Path $_ 'AcDbMgd.dll') } | Select-Object -First 1
}
if (-not $AutoCADPath) { throw 'Specify -AutoCADPath with AutoCAD 2025/2026 managed references.' }
if (-not $RuntimePath) {
    $RuntimePath = Get-ChildItem -LiteralPath 'C:\Program Files\dotnet\shared\Microsoft.NETCore.App' -Directory |
        Where-Object { $_.Name -like '8.0.*' } | Sort-Object { [version]$_.Name } -Descending |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $RuntimePath) { throw 'Specify -RuntimePath for .NET 8.' }
Write-Host "AutoCAD references: $AutoCADPath"
$sourcePath = Join-Path $projectRoot 'src\AddAttributes.cs'
$outputDirectory = Join-Path $projectRoot 'bin'
$outputPath = Join-Path $outputDirectory 'TA_ADD_ATTRIBUTE_v1.dll'
$assemblyName = 'TA_ADD_ATTRIBUTE_V1'
if ($Tests) {
    $outputDirectory = Join-Path $projectRoot 'tests\bin'
    $outputPath = Join-Path $outputDirectory 'TA_ADD_ATTRIBUTE_tests.dll'
    $assemblyName = 'TA_ADD_ATTRIBUTE_V1_TESTS'
}
$roslynPath = Split-Path -Parent (Get-Process -Id $PID).Path

New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null

[void][System.Reflection.Assembly]::LoadFrom((Join-Path $roslynPath 'Microsoft.CodeAnalysis.dll'))
[void][System.Reflection.Assembly]::LoadFrom((Join-Path $roslynPath 'Microsoft.CodeAnalysis.CSharp.dll'))

$references = [System.Collections.Generic.List[Microsoft.CodeAnalysis.MetadataReference]]::new()
foreach ($file in Get-ChildItem -LiteralPath $RuntimePath -Filter '*.dll') {
    try {
        [void][System.Reflection.AssemblyName]::GetAssemblyName($file.FullName)
        $references.Add([Microsoft.CodeAnalysis.MetadataReference]::CreateFromFile($file.FullName))
    } catch {
        # Skip native runtime DLLs without managed metadata.
    }
}
foreach ($name in @('AcDbMgd.dll', 'AcCoreMgd.dll', 'AcMgd.dll')) {
    $referencePath = Join-Path $AutoCADPath $name
    if (-not (Test-Path -LiteralPath $referencePath)) {
        throw "Missing AutoCAD reference: $referencePath"
    }
    $references.Add([Microsoft.CodeAnalysis.MetadataReference]::CreateFromFile($referencePath))
}

$syntax = [Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText(
    [System.IO.File]::ReadAllText($sourcePath)
)
$syntaxTrees = [System.Collections.Generic.List[Microsoft.CodeAnalysis.SyntaxTree]]::new()
$syntaxTrees.Add($syntax)
if ($Tests) {
    $syntaxTrees.Add([Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText(
        [System.IO.File]::ReadAllText((Join-Path $projectRoot 'tests\Integration.cs'))))
}
$options = [Microsoft.CodeAnalysis.CSharp.CSharpCompilationOptions]::new(
    [Microsoft.CodeAnalysis.OutputKind]::DynamicallyLinkedLibrary
).WithOptimizationLevel([Microsoft.CodeAnalysis.OptimizationLevel]::Release).WithPlatform(
    [Microsoft.CodeAnalysis.Platform]::X64
)
$compilation = [Microsoft.CodeAnalysis.CSharp.CSharpCompilation]::Create(
    $assemblyName,
    $syntaxTrees.ToArray(),
    $references.ToArray(),
    $options
)

$stream = [System.IO.MemoryStream]::new()
try {
    $result = $compilation.Emit($stream)
    $dllBytes = $stream.ToArray()
} finally {
    $stream.Dispose()
}

foreach ($diagnostic in $result.Diagnostics) {
    if ($diagnostic.Severity -ne [Microsoft.CodeAnalysis.DiagnosticSeverity]::Hidden) {
        Write-Host $diagnostic.ToString()
    }
}
if (-not $result.Success) {
    throw 'TA_ADD_ATTRIBUTE_v1.dll compilation failed.'
}

[System.IO.File]::WriteAllBytes($outputPath, $dllBytes)
Write-Host "Built $outputPath"
