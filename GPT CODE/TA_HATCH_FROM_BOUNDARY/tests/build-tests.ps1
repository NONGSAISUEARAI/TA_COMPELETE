param(
    [string]$AutoCADPath = 'C:\Program Files\Autodesk\AutoCAD 2025',
    [string]$RuntimePath = 'C:\Program Files\dotnet\shared\Microsoft.NETCore.App\8.0.21'
)
$ErrorActionPreference = 'Stop'
$roslynPath = Split-Path -Parent (Get-Process -Id $PID).Path
[void][Reflection.Assembly]::LoadFrom((Join-Path $roslynPath 'Microsoft.CodeAnalysis.dll'))
[void][Reflection.Assembly]::LoadFrom((Join-Path $roslynPath 'Microsoft.CodeAnalysis.CSharp.dll'))
$references = [Collections.Generic.List[Microsoft.CodeAnalysis.MetadataReference]]::new()
foreach ($file in Get-ChildItem -LiteralPath $RuntimePath -Filter '*.dll') {
    try {
        [void][Reflection.AssemblyName]::GetAssemblyName($file.FullName)
        $references.Add([Microsoft.CodeAnalysis.MetadataReference]::CreateFromFile($file.FullName))
    } catch {}
}
foreach ($name in @('AcDbMgd.dll','AcCoreMgd.dll','AcMgd.dll')) {
    $references.Add([Microsoft.CodeAnalysis.MetadataReference]::CreateFromFile((Join-Path $AutoCADPath $name)))
}
$syntax = [Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'MahSmokeTests.cs')))
$options = [Microsoft.CodeAnalysis.CSharp.CSharpCompilationOptions]::new([Microsoft.CodeAnalysis.OutputKind]::DynamicallyLinkedLibrary).WithPlatform([Microsoft.CodeAnalysis.Platform]::X64)
$compilation = [Microsoft.CodeAnalysis.CSharp.CSharpCompilation]::Create('TA_MAH_SMOKE_TESTS',[Microsoft.CodeAnalysis.SyntaxTree[]]@($syntax),$references.ToArray(),$options)
$stream = [IO.File]::Create((Join-Path $PSScriptRoot 'TA_MAH_SMOKE_TESTS.dll'))
try { $result = $compilation.Emit($stream) } finally { $stream.Dispose() }
foreach ($diagnostic in $result.Diagnostics) { Write-Output $diagnostic.ToString() }
if (-not $result.Success) { throw 'Smoke test compilation failed.' }
