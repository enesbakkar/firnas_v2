# Rebuilds kart/enes-bakkar.vcf (vCard 3.0 with the embedded photo).
# Edit the fields below, then run:  powershell -File kart/build-vcf.ps1
$Phone    = '+905525548125'             # empty = no phone on the card
$Email    = 'firnastechno@gmail.com'
$Title    = 'Kurucu & CEO'
$Org      = 'Firnas Technologies'
$Web      = 'https://firnastechnologies.com'
$Card     = 'https://firnastechnologies.com/kart/'
$Note     = 'Firnas Technologies - autonomous systems, UAVs and the FiCo STEM education ecosystem.'
# Keep this file ASCII: Windows PowerShell 5.1 misreads non-ASCII in a BOM-less .ps1.

$here  = Split-Path -Parent $MyInvocation.MyCommand.Path
$photo = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$here\enes.jpg"))

# vCard lines are folded at 75 chars; continuation lines start with one space.
$folded = ($photo -split '(.{1,74})' | Where-Object { $_ }) -join "`r`n "

$lines = @(
  'BEGIN:VCARD'
  'VERSION:3.0'
  'N:Bakkar;Enes;;;'
  'FN:Enes Bakkar'
  "ORG:$Org"
  "TITLE:$Title"
)
if ($Phone) { $lines += "TEL;TYPE=CELL,VOICE:$Phone" }
$lines += @(
  "EMAIL;TYPE=INTERNET,WORK:$Email"
  "URL;TYPE=WORK:$Web"
  "URL:$Card"
  'X-SOCIALPROFILE;TYPE=linkedin:https://www.linkedin.com/in/ens-bkkr/'
  'X-SOCIALPROFILE;TYPE=instagram:https://www.instagram.com/ens_bkkr/'
  'X-SOCIALPROFILE;TYPE=twitter:https://x.com/ens_bkkr'
  "NOTE:$Note"
  "PHOTO;ENCODING=b;TYPE=JPEG:$folded"
  'END:VCARD'
)
$utf8 = New-Object System.Text.UTF8Encoding $false
[IO.File]::WriteAllText("$here\enes-bakkar.vcf", ($lines -join "`r`n") + "`r`n", $utf8)
Write-Output "wrote $here\enes-bakkar.vcf"
