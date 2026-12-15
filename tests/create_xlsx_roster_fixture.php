<?php
declare(strict_types=1);

$path = $argv[1] ?? '';
$role = $argv[2] ?? 'student';
if ($path === '' || !in_array($role, ['student','ustad'], true) || !class_exists(ZipArchive::class)) {
    fwrite(STDERR, "Usage: php create_xlsx_roster_fixture.php <output.xlsx> <student|ustad>\n");
    exit(2);
}
$headers = $role === 'student'
    ? ['student_id','full_name','email','mobile','guardian_name','guardian_mobile','level']
    : ['full_name','email','mobile','specialty'];
$values = $role === 'student'
    ? ['', 'Imported XLSX Student', 'xlsx.student@mdohs.test', '', 'XLSX Guardian', '+8801712345688', 'primary']
    : ['Imported XLSX Ustad', 'xlsx.ustad@mdohs.test', '', 'Quran / Hifz'];

$columnName = static function(int $index): string {
    $name = '';
    while ($index >= 0) {
        $name = chr(($index % 26) + 65) . $name;
        $index = intdiv($index, 26) - 1;
    }
    return $name;
};
$cell = static function(string $reference, string $value): string {
    $escaped = htmlspecialchars($value, ENT_XML1 | ENT_COMPAT, 'UTF-8');
    return '<c r="' . $reference . '" t="inlineStr"><is><t xml:space="preserve">' . $escaped . '</t></is></c>';
};
$sheetData = '<sheetData><row r="1">';
foreach ($headers as $index => $header) $sheetData .= $cell($columnName($index) . '1', $header);
$sheetData .= '</row><row r="2">';
foreach ($values as $index => $value) $sheetData .= $cell($columnName($index) . '2', $value);
$sheetData .= '</row></sheetData>';
$sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    . $sheetData . '</worksheet>';

$zip = new ZipArchive();
if ($zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
    fwrite(STDERR, "Could not create XLSX fixture\n");
    exit(1);
}
$zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?>'
    . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    . '<Default Extension="xml" ContentType="application/xml"/>'
    . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    . '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    . '</Types>');
$zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?>'
    . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
    . '</Relationships>');
$zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8"?>'
    . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    . '<sheets><sheet name="Roster" sheetId="1" r:id="rId1"/></sheets></workbook>');
$zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8"?>'
    . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
    . '</Relationships>');
$zip->addFromString('xl/worksheets/sheet1.xml', $sheet);
$zip->close();
