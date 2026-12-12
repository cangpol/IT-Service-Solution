<?php

declare(strict_types=1);

namespace App\Libraries;

use chillerlan\QRCode\Output\QRGdImagePNG;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use Dompdf\Dompdf;
use Dompdf\Options;

/**
 * Membuat PDF surat rekomendasi pengadaan laptop: kop surat, spesifikasi yang disetujui,
 * watermark, tanda tangan Kepala Biro IT, dan QR verifikasi keaslian.
 */
class LetterPdf
{
    public function render(array $request): string
    {
        $options = new Options();
        $options->setIsRemoteEnabled(false);      // tidak memuat sumber eksternal
        $options->setIsPhpEnabled(false);
        $options->setDefaultFont('DejaVu Sans');
        $options->setChroot([FCPATH, WRITEPATH . 'uploads/signatures']);
        $options->setTempDir(WRITEPATH . 'cache');

        $verifyUrl = site_url('verifikasi/' . $request['verify_code']);
        $html      = view('laptop/letter_pdf', [
            'r'         => $request,
            'org'       => [
                'name'      => (string) setting('Letter.orgName'),
                'unit'      => (string) setting('Letter.unitName'),
                'address'   => (string) setting('Letter.orgAddress'),
                'city'      => (string) setting('Letter.city'),
                'recipient' => (string) setting('Letter.recipient'),
            ],
            'logo'      => $this->dataUri(FCPATH . 'assets/logo.png'),
            'signature' => $request['signer_signature'] ? $this->dataUri(LaptopRequestService::signaturePath($request['signer_signature'])) : null,
            'qr'        => $this->qr($verifyUrl),
            'verifyUrl' => $verifyUrl,
        ], ['saveData' => false]);

        $pdf = new Dompdf($options);
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->setPaper('A4', 'portrait');
        $pdf->addInfo('Title', 'Surat Rekomendasi ' . $request['letter_number']);
        $pdf->addInfo('Author', (string) setting('Letter.unitName'));
        $pdf->render();

        return (string) $pdf->output();
    }

    private function qr(string $data): string
    {
        $opt = new QROptions([
            'outputInterface' => QRGdImagePNG::class,
            'outputBase64'    => true,
            'scale'           => 5,
            'quietzoneSize'   => 1,
        ]);

        return (new QRCode($opt))->render($data);
    }

    private function dataUri(string $path): ?string
    {
        if (! is_file($path)) {
            return null;
        }
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($path) ?: 'image/png';
        if (! in_array($mime, ['image/png', 'image/jpeg'], true)) {
            return null;
        }

        return 'data:' . $mime . ';base64,' . base64_encode((string) file_get_contents($path));
    }
}
