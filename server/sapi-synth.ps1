$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech

$jobFile = $env:VOX_JOB_FILE
if ([string]::IsNullOrWhiteSpace($jobFile) -or -not (Test-Path -LiteralPath $jobFile)) {
    throw 'VOX_JOB_FILE environment variable is missing or does not exist.'
}

$utf8 = [System.Text.UTF8Encoding]::new($false)
$job = [System.IO.File]::ReadAllText($jobFile, $utf8) | ConvertFrom-Json

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$events = New-Object System.Collections.Generic.List[object]

try {
    if (-not [string]::IsNullOrWhiteSpace($job.voice)) {
        try {
            $synth.SelectVoice([string]$job.voice)
        }
        catch {
            # Graceful fallback to default voice if requested voice is unavailable
        }
    }

    $rate = [int]$job.rate
    if ($rate -lt -10) { $rate = -10 }
    if ($rate -gt 10) { $rate = 10 }
    $synth.Rate = $rate

    $handler = [System.EventHandler[System.Speech.Synthesis.SpeakProgressEventArgs]]{
        param($sender, $e)
        $events.Add([PSCustomObject]@{
            text              = $e.Text
            offsetMs          = [math]::Round($e.AudioPosition.TotalMilliseconds)
            characterPosition = $e.CharacterPosition
            characterCount    = $e.CharacterCount
        })
    }
    $synth.add_SpeakProgress($handler)

    $synth.SetOutputToWaveFile([string]$job.wavPath)
    $synth.Speak([string]$job.text)
    $synth.SetOutputToNull()
}
finally {
    $synth.Dispose()
}

$words = New-Object System.Collections.Generic.List[object]
for ($i = 0; $i -lt $events.Count; $i++) {
    $curr = $events[$i]
    if ($i + 1 -lt $events.Count) {
        $next = $events[$i + 1]
        $dur = [math]::Max(40, [int]($next.offsetMs - $curr.offsetMs))
    }
    else {
        $dur = 280
    }
    $words.Add([PSCustomObject]@{
        text              = $curr.text
        offsetMs          = [int]$curr.offsetMs
        durationMs        = $dur
        characterPosition = [int]$curr.characterPosition
        characterCount    = [int]$curr.characterCount
    })
}

$metaJson = ConvertTo-Json -InputObject $words.ToArray() -Depth 4
[System.IO.File]::WriteAllText([string]$job.metaPath, $metaJson, $utf8)
