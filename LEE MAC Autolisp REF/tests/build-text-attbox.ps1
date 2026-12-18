param([switch]$IncludeTests)
$ErrorActionPreference = 'Stop'
Add-Type -Path (Join-Path $PSHOME 'Microsoft.CodeAnalysis.dll')
Add-Type -Path (Join-Path $PSHOME 'Microsoft.CodeAnalysis.CSharp.dll')
$runtime = Get-ChildItem 'C:/Program Files/dotnet/shared/Microsoft.NETCore.App' -Directory |
    Where-Object Name -Like '8.*' | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
$refs = [System.Collections.Generic.List[Microsoft.CodeAnalysis.MetadataReference]]::new()
foreach ($file in (Get-ChildItem $runtime.FullName -Filter '*.dll')) {
    try { [Reflection.AssemblyName]::GetAssemblyName($file.FullName) | Out-Null } catch { continue }
    $refs.Add([Microsoft.CodeAnalysis.MetadataReference]::CreateFromFile($file.FullName))
}
foreach ($name in @('AcDbMgd.dll','AcCoreMgd.dll','AcMgd.dll')) {
    $refs.Add([Microsoft.CodeAnalysis.MetadataReference]::CreateFromFile("C:/Program Files/Autodesk/AutoCAD 2026/$name"))
}
$trees = [System.Collections.Generic.List[Microsoft.CodeAnalysis.SyntaxTree]]::new()
$sources = @((Join-Path $PSScriptRoot '../TextSelectionAttributeBox.cs'))
if ($IncludeTests) { $sources += (Join-Path $PSScriptRoot 'TextSelectionAttributeBoxTests.cs') }
foreach ($path in $sources) {
    $trees.Add([Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText((Get-Content -LiteralPath $path -Raw)))
}
$options = [Microsoft.CodeAnalysis.CSharp.CSharpCompilationOptions]::new([Microsoft.CodeAnalysis.OutputKind]::DynamicallyLinkedLibrary).WithPlatform([Microsoft.CodeAnalysis.Platform]::X64)
$assemblyName = if ($IncludeTests) { 'TextSelectionAttributeBoxV3Tests' } else { 'TextSelectionAttributeBoxV3' }
$output = if ($IncludeTests) { 'TextSelectionAttributeBoxV3Tests.dll' } else { '../TextSelectionAttributeBoxV3.dll' }
$compilation = [Microsoft.CodeAnalysis.CSharp.CSharpCompilation]::Create($assemblyName,$trees,$refs,$options)
$stream = [IO.MemoryStream]::new()
try {
    $result = $compilation.Emit($stream)
    foreach ($diagnostic in $result.Diagnostics) { if ($diagnostic.Severity -ne 'Hidden') { Write-Output $diagnostic.ToString() } }
    if (!$result.Success) { throw 'Compilation failed' }
    [IO.File]::WriteAllBytes((Join-Path $PSScriptRoot $output),$stream.ToArray())
} finally { $stream.Dispose() }
Write-Output "Built $assemblyName.dll (AutoCAD 2026 / .NET 8)"
