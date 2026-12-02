<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Hash;

final class TwoFactorAuthenticationService
{
    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    public function newSecret(): string
    {
        return $this->encodeBase32(random_bytes(20));
    }

    public function provisioningUri(User $user, string $secret): string
    {
        $label = rawurlencode('Call Force AI:'.$user->email);

        return 'otpauth://totp/'.$label.'?secret='.$secret.'&issuer=Call%20Force%20AI&algorithm=SHA1&digits=6&period=30';
    }

    public function verifyCode(string $secret, string $code, ?int $timestamp = null): bool
    {
        if (preg_match('/^\d{6}$/', $code) !== 1) {
            return false;
        }

        $key = $this->decodeBase32($secret);
        if ($key === '') {
            return false;
        }

        $counter = intdiv($timestamp ?? time(), 30);
        for ($window = -1; $window <= 1; $window++) {
            $value = $counter + $window;
            if ($value < 0) {
                continue;
            }

            $high = intdiv($value, 0x100000000);
            $low = $value % 0x100000000;
            $hash = hash_hmac('sha1', pack('N2', $high, $low), $key, true);
            $offset = ord($hash[19]) & 0x0F;
            $binary = ((ord($hash[$offset]) & 0x7F) << 24)
                | ((ord($hash[$offset + 1]) & 0xFF) << 16)
                | ((ord($hash[$offset + 2]) & 0xFF) << 8)
                | (ord($hash[$offset + 3]) & 0xFF);

            if (hash_equals(str_pad((string) ($binary % 1000000), 6, '0', STR_PAD_LEFT), $code)) {
                return true;
            }
        }

        return false;
    }

    /** @return array<int, string> Plaintext codes; persist only their hashes. */
    public function newRecoveryCodes(): array
    {
        return array_map(static fn (): string => strtoupper(bin2hex(random_bytes(5))), range(1, 10));
    }

    /** @param array<int, string> $hashedCodes */
    public function consumeRecoveryCode(array $hashedCodes, string $code): array|false
    {
        foreach ($hashedCodes as $index => $hashedCode) {
            if (Hash::check($code, $hashedCode)) {
                unset($hashedCodes[$index]);

                return array_values($hashedCodes);
            }
        }

        return false;
    }

    /** @param array<int, string> $codes
     * @return array<int, string>
     */
    public function hashRecoveryCodes(array $codes): array
    {
        return array_map(static fn (string $code): string => Hash::make($code), $codes);
    }

    private function encodeBase32(string $value): string
    {
        $encoded = '';
        $buffer = 0;
        $bits = 0;

        foreach (str_split($value) as $character) {
            $buffer = ($buffer << 8) | ord($character);
            $bits += 8;

            while ($bits >= 5) {
                $bits -= 5;
                $encoded .= self::BASE32_ALPHABET[($buffer >> $bits) & 31];
            }

            $buffer &= (1 << $bits) - 1;
        }

        if ($bits > 0) {
            $encoded .= self::BASE32_ALPHABET[($buffer << (5 - $bits)) & 31];
        }

        return $encoded;
    }

    private function decodeBase32(string $value): string
    {
        $decoded = '';
        $buffer = 0;
        $bits = 0;

        foreach (str_split(strtoupper(rtrim($value, '='))) as $character) {
            $digit = strpos(self::BASE32_ALPHABET, $character);
            if ($digit === false) {
                return '';
            }

            $buffer = ($buffer << 5) | $digit;
            $bits += 5;
            if ($bits >= 8) {
                $bits -= 8;
                $decoded .= chr(($buffer >> $bits) & 0xFF);
                $buffer &= (1 << $bits) - 1;
            }
        }

        return $decoded;
    }
}
