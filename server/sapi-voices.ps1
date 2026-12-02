$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech

$outFile = $env:VOX_OUT_FILE
if ([string]::IsNullOrWhiteSpace($outFile)) {
    throw 'VOX_OUT_FILE environment variable is required.'
}

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $voices = New-Object System.Collections.Generic.List[object]
    foreach ($installed in $synth.GetInstalledVoices()) {
        if (-not $installed.Enabled) {
            continue
        }
        $info = $installed.VoiceInfo
        $voices.Add([PSCustomObject]@{
            id          = $info.Name
            name        = $info.Name
            locale      = $info.Culture.Name
            gender      = $info.Gender.ToString()
            description = $info.Description
        })
    }
    $json = ConvertTo-Json -InputObject $voices.ToArray() -Depth 4
    [System.IO.File]::WriteAllText($outFile, $json, [System.Text.UTF8Encoding]::new($false))
}
finally {
    $synth.Dispose()
}
