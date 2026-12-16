<#
.SYNOPSIS
    Cyber NETRA — Micro Gap Hunter (Read-Only Windows Assessment Agent)
.DESCRIPTION
    Performs consent-based, read-only Windows security posture checks. It does not read personal
    files, browser history, passwords, cookies, or tokens; contact external systems; or modify the
    device. Results remain local until the user uploads the JSON report.
.PARAMETER OutputPath
    Path to write the assessment JSON file for optional manual upload to Cyber NETRA.
#>
param(
    [string]$OutputPath = ".\cyber_netra_device_assessment.json"
)

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host " CYBER NETRA - MICRO GAP HUNTER (READ-ONLY)" -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan
$consent = Read-Host "Allow read-only checks of this device's security settings and software metadata? Nothing is changed or uploaded automatically. Type yes to continue"
if ($consent -ne "yes") {
    Write-Host "Permission declined. Exiting without collecting data." -ForegroundColor Yellow
    exit 1
}

$checks = @()

# 1. OS & Hardware Info
$os = Get-CimInstance Win32_OperatingSystem
$cs = Get-CimInstance Win32_ComputerSystem
$osInfo = @{
    caption = $os.Caption
    version = $os.Version
    build_number = $os.BuildNumber
    manufacturer = $cs.Manufacturer
    model = $cs.Model
}

# 2. Windows Defender / Antivirus Status
try {
    $mp = Get-MpComputerStatus -ErrorAction Stop
    $avStatus = if ($mp.RealTimeProtectionEnabled) { "passed" } else { "needs_attention" }
    $checks += @{
        check_id = "antivirus_realtime"
        title = "Antivirus Real-Time Protection"
        status = $avStatus
        detail = "RealTimeProtectionEnabled=$($mp.RealTimeProtectionEnabled); AntivirusSignatureVersion=$($mp.AntivirusSignatureVersion)"
        recommendation = if ($avStatus -eq "passed") { "Keep definitions updated." } else { "Enable Windows Security real-time protection." }
    }
} catch {
    $checks += @{
        check_id = "antivirus_realtime"
        title = "Antivirus Real-Time Protection"
        status = "unknown"
        detail = "Unable to query Get-MpComputerStatus (third-party AV or restricted permissions)."
        recommendation = "Verify your endpoint protection status manually in Windows Security."
    }
}

# 3. Windows Firewall Profiles
try {
    $fwProfiles = Get-NetFirewallProfile -ErrorAction Stop
    $disabled = $fwProfiles | Where-Object { -not $_.Enabled }
    $fwStatus = if ($disabled.Count -eq 0) { "passed" } else { "needs_attention" }
    $checks += @{
        check_id = "firewall_profiles"
        title = "Windows Firewall Status"
        status = $fwStatus
        detail = ($fwProfiles | ForEach-Object { "$($_.Name):$($_.Enabled)" }) -join ", "
        recommendation = if ($fwStatus -eq "passed") { "All firewall profiles are active." } else { "Enable Windows Firewall on all network profiles." }
    }
} catch {
    $checks += @{
        check_id = "firewall_profiles"
        title = "Windows Firewall Status"
        status = "unknown"
        detail = "Could not query firewall profiles."
        recommendation = "Check Windows Defender Firewall settings."
    }
}

# 4. Disk Encryption (BitLocker)
try {
    $bl = Get-BitLockerVolume -MountPoint $env:SystemDrive -ErrorAction Stop
    $blStatus = if ($bl.ProtectionStatus -eq "On") { "passed" } else { "needs_attention" }
    $checks += @{
        check_id = "disk_encryption"
        title = "Disk Encryption (BitLocker)"
        status = $blStatus
        detail = "SystemDrive=$($env:SystemDrive); ProtectionStatus=$($bl.ProtectionStatus); VolumeStatus=$($bl.VolumeStatus)"
        recommendation = if ($blStatus -eq "passed") { "Ensure recovery key is backed up safely." } else { "Enable Device Encryption / BitLocker if supported by your edition." }
    }
} catch {
    $checks += @{
        check_id = "disk_encryption"
        title = "Disk Encryption (BitLocker)"
        status = "unsupported"
        detail = "BitLocker cmdlet unavailable or requires elevation."
        recommendation = "Check Settings -> Privacy & security -> Device encryption."
    }
}

# 5. Startup Applications (Metadata only)
$startupApps = @()
try {
    $startupApps = Get-CimInstance Win32_StartupCommand | Select-Object -First 25 Name, Location | ForEach-Object {
        @{ name = $_.Name; location = $_.Location }
    }
    $checks += @{
        check_id = "startup_inventory"
        title = "Startup Application Inventory"
        status = "passed"
        detail = "Collected $($startupApps.Count) startup entries (names and registry locations only)."
        recommendation = "Disable unknown or unnecessary startup programs in Task Manager."
    }
} catch {
    $checks += @{
        check_id = "startup_inventory"
        title = "Startup Application Inventory"
        status = "unknown"
        detail = "Could not enumerate startup apps."
        recommendation = "Review startup apps in Task Manager."
    }
}

# 6. Installed Software Sample (Name + Version only, from Uninstall registry)
$software = @()
$regPaths = @(
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*"
)
foreach ($rp in $regPaths) {
    $items = Get-ItemProperty $rp -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName } | Select-Object DisplayName, DisplayVersion, Publisher
    foreach ($it in $items) {
        if ($software.Count -lt 50) {
            $software += @{
                name = $it.DisplayName
                version = $it.DisplayVersion
                publisher = $it.Publisher
            }
        }
    }
}

# Secure Boot configuration
try {
    $secureBootEnabled = Confirm-SecureBootUEFI -ErrorAction Stop
    $secureBootStatus = if ($secureBootEnabled) { "passed" } else { "needs_attention" }
    $checks += @{
        check_id = "secure_boot"
        title = "Secure Boot"
        status = $secureBootStatus
        detail = "SecureBootEnabled=$secureBootEnabled"
        recommendation = if ($secureBootEnabled) { "Keep Secure Boot enabled and review changes after firmware updates." } else { "Review Secure Boot support and enable it in firmware settings if compatible." }
    }
} catch {
    $firmwareType = $null
    try {
        $firmwareType = (Get-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Control" -Name PEFirmwareType -ErrorAction Stop).PEFirmwareType
    } catch {}
    if ($firmwareType -eq 1) {
        $checks += @{
            check_id = "secure_boot"
            title = "Secure Boot"
            status = "unsupported"
            detail = "Legacy BIOS mode does not support Secure Boot."
            recommendation = "No action is required if this device intentionally uses legacy BIOS."
        }
    } else {
        $checks += @{
            check_id = "secure_boot"
            title = "Secure Boot"
            status = "unknown"
            detail = "Secure Boot could not be verified on this firmware or with the current permissions."
            recommendation = "Check Secure Boot status in the device firmware interface."
        }
    }
}

# TPM availability and readiness
try {
    $tpm = Get-Tpm -ErrorAction Stop
    if (-not $tpm.TpmPresent) {
        $tpmStatus = "unsupported"
        $tpmRecommendation = "Confirm hardware support with the device manufacturer; do not clear or initialize a TPM automatically."
    } elseif (-not $tpm.TpmReady) {
        $tpmStatus = "needs_attention"
        $tpmRecommendation = "Review TPM readiness in Windows Security or with your device administrator."
    } else {
        $tpmStatus = "passed"
        $tpmRecommendation = "Keep firmware and Windows security components up to date."
    }
    $checks += @{
        check_id = "tpm_readiness"
        title = "TPM Availability"
        status = $tpmStatus
        detail = "TpmPresent=$($tpm.TpmPresent); TpmReady=$($tpm.TpmReady)"
        recommendation = $tpmRecommendation
    }
} catch {
    $checks += @{
        check_id = "tpm_readiness"
        title = "TPM Availability"
        status = "unknown"
        detail = "TPM status could not be queried on this Windows edition or with the current permissions."
        recommendation = "Check TPM status in Windows Security or with your device administrator."
    }
}

# Remote Desktop configuration (local registry only; no network probing)
try {
    $rdpSettings = Get-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server" -Name fDenyTSConnections -ErrorAction Stop
    $rdpEnabled = ($rdpSettings.fDenyTSConnections -eq 0)
    $nlaEnabled = $null
    try {
        $nlaSettings = Get-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp" -Name UserAuthentication -ErrorAction Stop
        $nlaEnabled = ($nlaSettings.UserAuthentication -eq 1)
    } catch {}
    $checks += @{
        check_id = "remote_desktop"
        title = "Remote Desktop Configuration"
        status = if ($rdpEnabled) { "needs_attention" } else { "passed" }
        detail = "RemoteDesktopEnabled=$rdpEnabled; NetworkLevelAuthentication=$nlaEnabled; network reachability was not tested."
        recommendation = if ($rdpEnabled) { "Disable Remote Desktop if unnecessary; otherwise restrict access and require Network Level Authentication." } else { "Keep Remote Desktop disabled unless an approved use case requires it." }
    }
} catch {
    $checks += @{
        check_id = "remote_desktop"
        title = "Remote Desktop Configuration"
        status = "unknown"
        detail = "Remote Desktop settings could not be read."
        recommendation = "Review Remote Desktop settings in Windows Settings."
    }
}

# SMBv1 configuration (local server configuration only)
try {
    $smbConfiguration = Get-SmbServerConfiguration -ErrorAction Stop
    $smb1Enabled = [bool]$smbConfiguration.EnableSMB1Protocol
    $checks += @{
        check_id = "smb_v1"
        title = "SMBv1 Protocol"
        status = if ($smb1Enabled) { "needs_attention" } else { "passed" }
        detail = "SMBv1ServerEnabled=$smb1Enabled"
        recommendation = if ($smb1Enabled) { "Disable SMBv1 if legacy compatibility is not required; verify dependent devices first." } else { "Keep SMBv1 disabled." }
    }
} catch {
    $checks += @{
        check_id = "smb_v1"
        title = "SMBv1 Protocol"
        status = "unknown"
        detail = "SMB server configuration could not be queried; client-side SMB settings may differ."
        recommendation = "Review Windows optional features and SMB configuration with your administrator."
    }
}

# Defender signature freshness
try {
    $mp = Get-MpComputerStatus -ErrorAction Stop
    $signatureUpdated = $mp.AntivirusSignatureLastUpdated
    if ($null -eq $signatureUpdated) {
        $signatureStatus = "unknown"
        $signatureDetail = "Windows Defender did not report a signature update timestamp."
    } else {
        $signatureAgeDays = [math]::Floor(((Get-Date) - $signatureUpdated).TotalDays)
        $signatureStatus = if ($signatureAgeDays -gt 7) { "needs_attention" } else { "passed" }
        $signatureDetail = "LastSignatureUpdate=$($signatureUpdated.ToUniversalTime().ToString('o')); AgeDays=$signatureAgeDays; review threshold=7 days."
    }
    $checks += @{
        check_id = "defender_signatures"
        title = "Defender Signature Freshness"
        status = $signatureStatus
        detail = $signatureDetail
        recommendation = if ($signatureStatus -eq "needs_attention") { "Check Windows Update and Windows Security for current protection definitions." } else { "Keep protection definitions updating automatically." }
    }
} catch {
    $checks += @{
        check_id = "defender_signatures"
        title = "Defender Signature Freshness"
        status = "unknown"
        detail = "Defender signature freshness could not be queried; another antivirus product or restricted permissions may apply."
        recommendation = "Verify the active antivirus product's update status in Windows Security."
    }
}

# Installed hotfix recency is informational and is not a full update-compliance test
try {
    $latestHotfix = Get-HotFix -ErrorAction Stop |
        Where-Object { $null -ne $_.InstalledOn } |
        Sort-Object InstalledOn -Descending |
        Select-Object -First 1
    if ($latestHotfix) {
        $hotfixDetail = "MostRecentlyReportedHotfix=$($latestHotfix.HotFixID); InstalledOn=$($latestHotfix.InstalledOn.ToUniversalTime().ToString('o')); hotfix history alone does not prove update compliance."
        $hotfixStatus = "informational"
    } else {
        $hotfixDetail = "No installed hotfix date was reported; this is not proof that updates are missing."
        $hotfixStatus = "unknown"
    }
    $checks += @{
        check_id = "windows_update_recency"
        title = "Windows Update Recency"
        status = $hotfixStatus
        detail = $hotfixDetail
        recommendation = "Use Windows Update to verify that the latest applicable security updates are installed."
    }
} catch {
    $checks += @{
        check_id = "windows_update_recency"
        title = "Windows Update Recency"
        status = "unknown"
        detail = "Installed hotfix history could not be queried; this agent does not infer patch compliance from missing data."
        recommendation = "Check Windows Update for current device update status."
    }
}

# Local TCP listening-port inventory; no remote hosts are contacted
try {
    $listeningPorts = @(
        Get-NetTCPConnection -State Listen -ErrorAction Stop |
            Select-Object -ExpandProperty LocalPort -Unique |
            Sort-Object |
            Select-Object -First 50
    )
    $portsText = if ($listeningPorts.Count -gt 0) { $listeningPorts -join ", " } else { "none reported" }
    $checks += @{
        check_id = "local_tcp_listeners"
        title = "Local TCP Listener Inventory"
        status = "informational"
        detail = "LocalListeningPorts=$portsText; inventory only, not an external exposure scan."
        recommendation = "Review each listener and confirm it is expected; network reachability was not tested."
    }
} catch {
    $checks += @{
        check_id = "local_tcp_listeners"
        title = "Local TCP Listener Inventory"
        status = "unknown"
        detail = "Local listening ports could not be enumerated."
        recommendation = "Review listening services using Windows security tools or an administrator-approved inventory."
    }
}

# Add evidence and conservative risk metadata without collecting account names or file contents.
foreach ($check in $checks) {
    $severity = "INFORMATIONAL"
    if ($check.status -eq "needs_attention") {
        switch ($check.check_id) {
            { $_ -in @("antivirus_realtime", "firewall_profiles", "smb_v1") } { $severity = "HIGH"; break }
            { $_ -in @("disk_encryption", "secure_boot", "remote_desktop", "defender_signatures") } { $severity = "MEDIUM"; break }
            default { $severity = "LOW" }
        }
    }
    $confidence = if ($check.status -in @("passed", "needs_attention", "informational")) { 0.95 } else { 0.0 }
    $verification = if ($check.status -in @("passed", "needs_attention", "informational")) {
        "verified"
    } elseif ($check.status -eq "unsupported") {
        "not_applicable"
    } else {
        "unverified"
    }
    $impact = if ($check.status -eq "needs_attention") {
        switch ($check.check_id) {
            "antivirus_realtime" { "Reduced real-time protection may delay detection of malicious files." }
            "firewall_profiles" { "Disabled firewall profiles may allow unwanted network connections." }
            "smb_v1" { "Legacy SMBv1 can increase exposure to known network threats." }
            "disk_encryption" { "Unencrypted storage may expose data if the device is lost or stolen." }
            "remote_desktop" { "Remote login can increase exposure if access is not restricted." }
            "defender_signatures" { "Outdated signatures may reduce detection of recently catalogued threats." }
            "secure_boot" { "Disabled Secure Boot reduces protection against some boot-chain tampering." }
            default { "Review the observed configuration and confirm it meets your security requirements." }
        }
    } elseif ($check.status -eq "informational") {
        "Inventory evidence only; it does not establish a vulnerability or external exposure."
    } else {
        "No additional impact is inferred from this check result."
    }
    $check.severity = $severity
    $check.confidence = $confidence
    $check.evidence = [string]$check.detail
    $check.affected_component = [string]$check.title
    $check.potential_impact = $impact
    $check.remediation = [string]$check.recommendation
    $check.verification_status = $verification
    $check.timestamp = [DateTime]::UtcNow.ToString("o")
}

$payload = @{
    data_source = "Cyber NETRA Windows Micro Gap Hunter v1.1"
    permission_status = "granted"
    os_info = $osInfo
    checks = $checks
    installed_software = $software
    startup_apps = $startupApps
}

$payload | ConvertTo-Json -Depth 5 | Out-File -FilePath $OutputPath -Encoding UTF8
Write-Host "Read-only assessment saved to $OutputPath. Review it locally, then upload it manually in Cyber NETRA -> Device Guardian." -ForegroundColor Green
