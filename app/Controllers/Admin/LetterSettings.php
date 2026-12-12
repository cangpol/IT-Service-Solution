<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Controllers\BaseController;
use App\Libraries\LaptopRequestService as S;
use App\Models\AuditModel;
use CodeIgniter\Exceptions\PageNotFoundException;
use CodeIgniter\I18n\Time;

/**
 * Identitas penandatangan (Kepala Biro IT) dan kop surat rekomendasi. Hanya Superadmin (signature.manage).
 * Gambar tanda tangan disimpan di writable/uploads/signatures (di luar webroot) dengan nama acak;
 * file lama tidak dihapus agar surat yang sudah terbit tetap memakai tanda tangan aslinya.
 */
class LetterSettings extends BaseController
{
    private const KEYS = ['orgName', 'unitName', 'orgAddress', 'city', 'recipient', 'letterCode', 'signerName', 'signerNip', 'signerTitle'];

    public function index(): string
    {
        $values = [];
        foreach (self::KEYS as $k) {
            $values[$k] = (string) setting('Letter.' . $k);
        }
        $file = (string) setting('Letter.signerSignature');

        return view('admin/letter_settings', [
            'v'            => $values,
            'hasSignature' => $file !== '' && is_file(S::signaturePath($file)),
        ]);
    }

    public function save()
    {
        if (! $this->validate([
            'orgName'     => 'required|max_length[160]',
            'unitName'    => 'required|max_length[160]',
            'orgAddress'  => 'permit_empty|max_length[255]',
            'city'        => 'required|max_length[60]',
            'recipient'   => 'required|max_length[160]',
            'letterCode'  => 'required|max_length[30]|regex_match[/^[A-Za-z0-9\/.\-]+$/]',
            'signerName'  => 'required|max_length[120]',
            'signerNip'   => 'permit_empty|max_length[40]',
            'signerTitle' => 'required|max_length[160]',
            'signature'   => 'permit_empty|is_image[signature]|mime_in[signature,image/png,image/jpeg]|max_size[signature,1024]|max_dims[signature,2000,1000]',
        ])) {
            return redirect()->back()->withInput()->with('errors', $this->validator->getErrors());
        }

        foreach (self::KEYS as $k) {
            setting('Letter.' . $k, trim((string) $this->request->getPost($k)));
        }

        $file = $this->request->getFile('signature');
        if ($file !== null && $file->isValid() && ! $file->hasMoved()) {
            $dir = WRITEPATH . 'uploads/signatures';
            if (! is_dir($dir)) {
                mkdir($dir, 0750, true);
            }
            $name = 'ttd-' . bin2hex(random_bytes(12)) . '.' . ($file->getMimeType() === 'image/png' ? 'png' : 'jpg');
            $file->move($dir, $name);
            setting('Letter.signerSignature', $name);
        }

        model(AuditModel::class)->insert([
            'actor_id' => auth()->id(), 'actor_name' => display_name(auth()->user()),
            'action' => 'letter.settings', 'target' => trim((string) $this->request->getPost('signerName')),
            'ip_address' => $this->request->getIPAddress(), 'created_at' => Time::now()->toDateTimeString(),
        ]);

        return redirect()->to('/admin/letter-settings')->with('success', 'Pengaturan surat disimpan.');
    }

    /** Pratinjau gambar tanda tangan aktif (hanya Superadmin). */
    public function signature()
    {
        $file = (string) setting('Letter.signerSignature');
        $path = S::signaturePath($file);
        if ($file === '' || ! is_file($path)) {
            throw PageNotFoundException::forPageNotFound();
        }

        return $this->response->setContentType(str_ends_with($file, '.png') ? 'image/png' : 'image/jpeg')
            ->setHeader('Cache-Control', 'private, no-store')
            ->setHeader('X-Content-Type-Options', 'nosniff')
            ->setBody((string) file_get_contents($path));
    }
}
