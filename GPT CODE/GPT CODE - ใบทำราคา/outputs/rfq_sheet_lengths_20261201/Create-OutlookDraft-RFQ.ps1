param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# =========================
# PRESET: แก้ค่าตรงนี้ครั้งเดียว
# =========================
$Preset = [ordered]@{
    To = ''
    Cc = ''
    Subject = 'ขออนุมัติใบขอราคาวัสดุสั่งทำพิเศษ BU2-DE-26xxx'
    AttachmentPath = 'C:\TA\PPLINE CKST\C1-C2_Finishes-Reflected Ceiling Plan\MRT ขอราคา\BU2-DE-26xxx_Alu.2.0mm.thk.Sheet_1250x2600-3600mm_14รายการ.html'
    Body = @'
เรียนคุณมงคล

ขออนุมัติใบขอราคาวัสดุสั่งทำพิเศษ
โครงการ MRT PURPLE LINE 4 STATION
เลขที่ BU2-DE-26xxx

รายละเอียดตามไฟล์แนบครับ

ตะวัน
'@
}

if (-not (Test-Path -LiteralPath $Preset.AttachmentPath -PathType Leaf)) {
    throw "ไม่พบไฟล์แนบ: $($Preset.AttachmentPath)"
}

$outlook = $null
$mail = $null
$attachment = $null

try {
    # ต้องใช้ Classic Outlook บน Windows ซึ่งรองรับ COM Automation
    $outlook = New-Object -ComObject Outlook.Application
    $mail = $outlook.CreateItem(0) # 0 = MailItem

    $mail.To = $Preset.To
    $mail.CC = $Preset.Cc
    $mail.Subject = $Preset.Subject

    # เปิดก่อนเพื่อให้ Outlook โหลดลายเซ็นประจำบัญชี จากนั้นแทรกข้อความไว้ด้านบน
    $mail.Display()
    Start-Sleep -Milliseconds 500

    $signatureHtml = $mail.HTMLBody
    $bodyHtml = [System.Net.WebUtility]::HtmlEncode($Preset.Body)
    $bodyHtml = $bodyHtml -replace "`r?`n", '<br>'
    $mail.HTMLBody = "<div style='font-family:Tahoma;font-size:11pt'>$bodyHtml</div><br>$signatureHtml"

    $attachment = $mail.Attachments.Add($Preset.AttachmentPath)
    $mail.Display()

    Write-Host 'เปิดอีเมลร่างใน Outlook แล้ว กรุณาตรวจผู้รับ เนื้อหา และไฟล์แนบก่อนกดส่ง'
}
catch {
    throw "เปิด Outlook ไม่สำเร็จ ตรวจว่าใช้ Classic Outlook และตั้งค่าบัญชีเรียบร้อยแล้ว รายละเอียด: $($_.Exception.Message)"
}
finally {
    if ($null -ne $attachment) {
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($attachment)
    }
    if ($null -ne $mail) {
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($mail)
    }
    if ($null -ne $outlook) {
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($outlook)
    }
}

