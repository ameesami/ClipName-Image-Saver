# Native messaging host for "ClipName Image Saver".
# Chrome sends one length-prefixed JSON message; we answer with one.
#   { cmd: "ping" }                          -> { ok: true }
#   { cmd: "list", dir: "C:\..", prefix: "x" } -> { ok: true, files: ["x.jpg", "x 1.jpg"] }
# Read-only: it only lists file names, never opens, writes or deletes anything.

$ErrorActionPreference = 'Stop'
$stdin  = [Console]::OpenStandardInput()
$stdout = [Console]::OpenStandardOutput()

function Read-Exact([int]$count) {
    $buf = New-Object byte[] $count
    $off = 0
    while ($off -lt $count) {
        $read = $stdin.Read($buf, $off, $count - $off)
        if ($read -le 0) { return $null }
        $off += $read
    }
    return ,$buf
}

function Send-Reply($obj) {
    $json  = $obj | ConvertTo-Json -Compress -Depth 4
    $bytes = [Text.Encoding]::UTF8.GetBytes($json)
    $stdout.Write([BitConverter]::GetBytes([int]$bytes.Length), 0, 4)
    $stdout.Write($bytes, 0, $bytes.Length)
    $stdout.Flush()
}

try {
    $lenBytes = Read-Exact 4
    if ($null -eq $lenBytes) { exit 0 }
    $length = [BitConverter]::ToInt32($lenBytes, 0)
    if ($length -le 0 -or $length -gt 65536) { throw 'bad message length' }
    $msg = [Text.Encoding]::UTF8.GetString((Read-Exact $length)) | ConvertFrom-Json

    switch ($msg.cmd) {
        'ping' { Send-Reply @{ ok = $true } }
        'list' {
            $dir = [string]$msg.dir
            # Absolute local/network folder paths only
            if (-not $dir -or -not [IO.Path]::IsPathRooted($dir) -or -not [IO.Directory]::Exists($dir)) {
                Send-Reply @{ ok = $false; error = 'folder not found' }
                break
            }
            # Prefix is a plain name: no wildcards, no path parts, no ".."
            $prefix = ([string]$msg.prefix) -replace '[*?\\/:<>|"]', '' -replace '\.\.', ''
            if ($prefix.Length -gt 200) { $prefix = $prefix.Substring(0, 200) }
            $names = @([IO.Directory]::EnumerateFiles($dir, "$prefix*") |
                       ForEach-Object { [IO.Path]::GetFileName($_) })
            Send-Reply @{ ok = $true; files = $names }
        }
        default { Send-Reply @{ ok = $false; error = 'unknown command' } }
    }
} catch {
    Send-Reply @{ ok = $false; error = $_.Exception.Message }
}
