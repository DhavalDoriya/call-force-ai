<?php

namespace App\Services;

use App\Models\Campaign;
use App\Models\CampaignContact;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use XMLReader;
use ZipArchive;

class CampaignImportService
{
    /**
     * @return array{accepted_count: int, rejected_count: int, rejected_rows: array<int, array{row: int, phone: ?string, reason: string}>}
     */
    public function import(Campaign $campaign, UploadedFile $file): array
    {
        $storedPath = $file->store('campaign-imports', 'local');

        if ($storedPath === false) {
            throw ValidationException::withMessages(['file' => ['The contact file could not be stored.']]);
        }

        try {
            $parsed = $this->parse(Storage::disk('local')->path($storedPath), strtolower($file->getClientOriginalExtension()));

            DB::transaction(function () use ($campaign, $file, $parsed): void {
                $lockedCampaign = Campaign::query()->whereKey($campaign->id)->lockForUpdate()->firstOrFail();

                if ($lockedCampaign->status !== 'draft') {
                    throw ValidationException::withMessages(['campaign' => ['Contacts can only be imported into a draft campaign.']]);
                }

                CampaignContact::query()->where('campaign_id', $lockedCampaign->id)->delete();

                foreach (array_chunk($parsed['accepted_rows'], 500) as $rows) {
                    foreach ($rows as $row) {
                        CampaignContact::query()->create([
                            'campaign_id' => $lockedCampaign->id,
                            'organization_id' => $lockedCampaign->organization_id,
                            ...$row,
                        ]);
                    }
                }

                $lockedCampaign->update([
                    'source_filename' => $file->getClientOriginalName(),
                    'contact_count' => count($parsed['accepted_rows']),
                    'import_summary' => [
                        'accepted_count' => count($parsed['accepted_rows']),
                        'rejected_count' => count($parsed['rejected_rows']),
                        'rejected_rows' => $parsed['rejected_rows'],
                    ],
                ]);
            });

            return [
                'accepted_count' => count($parsed['accepted_rows']),
                'rejected_count' => count($parsed['rejected_rows']),
                'rejected_rows' => $parsed['rejected_rows'],
            ];
        } finally {
            Storage::disk('local')->delete($storedPath);
        }
    }

    /**
     * @return array{accepted_rows: array<int, array{phone_e164: string, name: ?string, context: ?string, custom_data: array<string, string>}>, rejected_rows: array<int, array{row: int, phone: ?string, reason: string}>}
     */
    private function parse(string $path, string $extension): array
    {
        $rows = $extension === 'xlsx' ? $this->readSpreadsheetRows($path) : $this->readCsvRows($path);

        if ($rows === []) {
            throw ValidationException::withMessages(['file' => ['The contact file is empty.']]);
        }

        $headers = array_map(static function (mixed $header): string {
            $value = trim((string) $header);

            return strtolower(ltrim($value, "\xEF\xBB\xBF"));
        }, array_shift($rows));

        if (count(array_unique($headers)) !== count($headers) || ! in_array('phone', $headers, true)) {
            throw ValidationException::withMessages(['file' => ['Include one unique “phone” column in the header row.']]);
        }

        $phoneIndex = array_search('phone', $headers, true);
        $nameIndex = array_search('name', $headers, true);
        $contextIndex = array_search('context', $headers, true);
        $acceptedRows = [];
        $rejectedRows = [];
        $seenPhones = [];
        $rowNumber = 1;
        $maximumRows = (int) config('campaigns.max_contacts', 5000);

        foreach ($rows as $values) {
            $rowNumber++;

            if ($rowNumber > $maximumRows + 1) {
                throw ValidationException::withMessages(['file' => ["The file exceeds the {$maximumRows} contact limit."]]);
            }

            if ($values === [] || (count(array_filter($values, fn (string $value): bool => trim($value) !== '')) === 0)) {
                continue;
            }

            $phone = trim((string) ($values[$phoneIndex] ?? ''));
            if (preg_match('/^\+[1-9]\d{7,14}$/', $phone) !== 1) {
                $rejectedRows[] = ['row' => $rowNumber, 'phone' => $phone === '' ? null : $phone, 'reason' => 'Phone must be in E.164 format.'];

                continue;
            }

            if (isset($seenPhones[$phone])) {
                $rejectedRows[] = ['row' => $rowNumber, 'phone' => $phone, 'reason' => 'Duplicate phone number in this file.'];

                continue;
            }

            $seenPhones[$phone] = true;
            $customData = [];
            foreach ($headers as $index => $header) {
                if (! in_array($header, ['phone', 'name', 'context'], true)) {
                    $customData[$header] = trim((string) ($values[$index] ?? ''));
                }
            }

            $acceptedRows[] = [
                'phone_e164' => $phone,
                'name' => $nameIndex === false ? null : (trim((string) ($values[$nameIndex] ?? '')) ?: null),
                'context' => $contextIndex === false ? null : (trim((string) ($values[$contextIndex] ?? '')) ?: null),
                'custom_data' => $customData,
            ];
        }

        if ($acceptedRows === [] && $rejectedRows === []) {
            throw ValidationException::withMessages(['file' => ['The contact file has no contact rows.']]);
        }

        return ['accepted_rows' => $acceptedRows, 'rejected_rows' => $rejectedRows];
    }

    /**
     * @return array<int, array<int, string>>
     */
    private function readCsvRows(string $path): array
    {
        $handle = fopen($path, 'rb');

        if ($handle === false) {
            throw ValidationException::withMessages(['file' => ['The contact file could not be read.']]);
        }

        try {
            $rows = [];
            while (($values = fgetcsv($handle)) !== false) {
                $rows[] = array_map(static fn (mixed $value): string => (string) $value, $values);
            }

            return $rows;
        } catch (RuntimeException $exception) {
            throw ValidationException::withMessages(['file' => [$exception->getMessage()]]);
        } finally {
            fclose($handle);
        }
    }

    /**
     * @return array<int, array<int, string>>
     */
    private function readSpreadsheetRows(string $path): array
    {
        $archive = new ZipArchive;
        if ($archive->open($path) !== true) {
            throw ValidationException::withMessages(['file' => ['The Excel workbook could not be opened.']]);
        }

        try {
            $sharedStrings = $this->readSharedStrings($archive);
            $worksheetPath = 'xl/worksheets/sheet1.xml';
            $worksheet = $archive->getFromName($worksheetPath);

            if (! is_string($worksheet)) {
                throw ValidationException::withMessages(['file' => ['The Excel workbook does not contain a readable first sheet.']]);
            }

            if (strlen($worksheet) > (int) config('campaigns.max_import_bytes', 10485760) * 5) {
                throw ValidationException::withMessages(['file' => ['The Excel sheet expands beyond the permitted size.']]);
            }

            $reader = new XMLReader;
            if (! $reader->XML($worksheet, 'UTF-8', LIBXML_NONET | LIBXML_COMPACT)) {
                throw ValidationException::withMessages(['file' => ['The Excel worksheet is invalid.']]);
            }

            $rows = [];
            $row = [];
            $inRow = false;

            while ($reader->read()) {
                if ($reader->nodeType === XMLReader::ELEMENT && $reader->localName === 'row') {
                    $row = [];
                    $inRow = true;

                    continue;
                }

                if (! $inRow) {
                    continue;
                }

                if ($reader->nodeType === XMLReader::ELEMENT && $reader->localName === 'c') {
                    $reference = (string) $reader->getAttribute('r');
                    $type = (string) $reader->getAttribute('t');
                    $cell = $this->readSpreadsheetCell($reader);
                    $column = $this->columnNumber($reference);

                    if ($column >= 0) {
                        if ($type === 's' && ctype_digit($cell)) {
                            $cell = $sharedStrings[(int) $cell] ?? '';
                        }

                        $row[$column] = $cell;
                    }

                    continue;
                }

                if ($reader->nodeType === XMLReader::END_ELEMENT && $reader->localName === 'row') {
                    if ($row !== []) {
                        ksort($row);
                        $lastColumn = max(array_keys($row));
                        $rows[] = array_map(static fn (int $index): string => $row[$index] ?? '', range(0, $lastColumn));
                    } else {
                        $rows[] = [];
                    }
                    $inRow = false;

                    if (count($rows) > (int) config('campaigns.max_contacts', 5000) + 1) {
                        throw ValidationException::withMessages(['file' => ['The file exceeds the configured contact limit.']]);
                    }
                }
            }

            $reader->close();

            return $rows;
        } finally {
            $archive->close();
        }
    }

    /** @return array<int, string> */
    private function readSharedStrings(ZipArchive $archive): array
    {
        $xml = $archive->getFromName('xl/sharedStrings.xml');
        if (! is_string($xml)) {
            return [];
        }

        preg_match_all('/<si(?:\s[^>]*)?>(.*?)<\/si>/s', $xml, $items);
        $strings = [];

        foreach ($items[1] ?? [] as $item) {
            preg_match_all('/<t(?:\s[^>]*)?>(.*?)<\/t>/s', $item, $parts);
            $strings[] = html_entity_decode(implode('', $parts[1] ?? []), ENT_QUOTES | ENT_XML1, 'UTF-8');
        }

        return $strings;
    }

    private function readSpreadsheetCell(XMLReader $reader): string
    {
        if ($reader->isEmptyElement) {
            return '';
        }

        $cellDepth = $reader->depth;
        $value = '';
        $formula = null;

        while ($reader->read()) {
            if ($reader->nodeType === XMLReader::ELEMENT && in_array($reader->localName, ['v', 't'], true)) {
                $value = $reader->readString();
            } elseif ($reader->nodeType === XMLReader::ELEMENT && $reader->localName === 'f') {
                $formula = $reader->readString();
            } elseif ($reader->nodeType === XMLReader::END_ELEMENT && $reader->localName === 'c' && $reader->depth === $cellDepth) {
                break;
            }
        }

        return $formula === null ? $value : '='.$formula;
    }

    private function columnNumber(string $cellReference): int
    {
        if (preg_match('/^([A-Z]+)/i', $cellReference, $matches) !== 1) {
            return -1;
        }

        $column = 0;
        foreach (str_split(strtoupper($matches[1])) as $letter) {
            $column = $column * 26 + ord($letter) - 64;
        }

        return $column - 1;
    }
}
