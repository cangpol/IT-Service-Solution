<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Libraries\AttachmentService;
use App\Libraries\Notifier;
use App\Libraries\TicketService;
use App\Models\AttachmentModel;
use App\Models\CategoryModel;
use App\Models\EventModel;
use App\Models\FeedbackModel;
use App\Models\MessageModel;
use App\Models\TicketModel;
use App\Models\UserModel;
use CodeIgniter\I18n\Time;

/** Logika bersama halaman tiket (pelapor anonim via kode lacak, pelapor login, dan staf). */
abstract class TicketController extends BaseController
{
    protected function bundle(array $t, bool $staff): array
    {
        $messages = model(MessageModel::class)->where('ticket_id', $t['id']);
        $files    = model(AttachmentModel::class)->where('ticket_id', $t['id']);
        $events   = model(EventModel::class)->where('ticket_id', $t['id']);
        if (! $staff) { // data internal tidak pernah dikirim ke pelapor
            $messages->where('is_internal', 0);
            $files->where('is_internal', 0);
            $events->whereNotIn('event', ['note', 'assign']);
        }
        $category = model(CategoryModel::class)->find($t['category_id']);
        $assignee = null;
        if ($t['assigned_to']) {
            $u        = model(UserModel::class)->findById((int) $t['assigned_to']);
            $assignee = $u ? display_name($u) : null;
        }

        return [
            'ticket'   => $t,
            'messages' => $messages->orderBy('id')->findAll(),
            'files'    => $files->orderBy('id')->findAll(),
            'events'   => $events->orderBy('id', 'DESC')->findAll(),
            'category' => $category['name'] ?? '-',
            'assignee' => $assignee,
            'feedback' => model(FeedbackModel::class)->where('ticket_id', $t['id'])->first(),
            'sla'      => (new TicketService())->slaState($t),
            'staff'    => $staff,
        ];
    }

    /** @return string|null pesan error */
    protected function saveReply(array $t, string $senderType, string $senderName, ?int $userId, bool $internal = false): ?string
    {
        if (! $this->validate(['body' => 'required|min_length[2]|max_length[5000]'])) {
            return 'Pesan wajib diisi (2–5000 karakter).';
        }
        if ($senderType === 'requester' && $t['status'] === 'closed') {
            return 'Tiket sudah ditutup. Buat tiket baru bila masih ada kendala.';
        }

        $svc = new TicketService();
        $id  = $svc->addMessage($t, [
            'user_id' => $userId, 'sender_name' => $senderName, 'sender_type' => $senderType,
            'body' => trim((string) $this->request->getPost('body')), 'is_internal' => $internal ? 1 : 0,
        ]);
        $err = (new AttachmentService())->store($this->uploadedFiles(), (int) $t['id'], $id, $internal);

        if ($senderType === 'requester') {
            $reopened = $svc->reopenByRequester($t, $senderName);
            (new Notifier())->staffRequesterReplied($t, $reopened);
        } elseif (! $internal) {
            (new Notifier())->staffReplied($t);
        }

        return $err; // pesan tersimpan walau lampiran ditolak; pengguna diberi tahu
    }

    protected function saveFeedback(array $t): ?string
    {
        if (! in_array($t['status'], ['resolved', 'closed'], true)) {
            return 'Penilaian hanya bisa diberikan setelah tiket selesai.';
        }
        if (! $this->validate(['rating' => 'required|in_list[1,2,3,4,5]', 'comment' => 'permit_empty|max_length[500]'])) {
            return 'Penilaian tidak valid.';
        }
        $model = model(FeedbackModel::class);
        if ($model->where('ticket_id', $t['id'])->first() !== null) {
            return 'Penilaian sudah pernah dikirim.';
        }
        $model->insert([
            'ticket_id' => $t['id'], 'rating' => (int) $this->request->getPost('rating'),
            'comment' => trim((string) $this->request->getPost('comment')) ?: null,
            'created_at' => Time::now()->toDateTimeString(),
        ]);

        // Konfirmasi pelapor atas perbaikan = tiket selesai (tahap 3).
        if ($t['status'] === 'resolved') {
            (new TicketService())->changeStatus($t, 'closed', $t['requester_name'], 'Pelapor mengonfirmasi perbaikan dan memberi penilaian');
        }

        return null;
    }

    protected function ticketByNumber(string $number): ?array
    {
        return model(TicketModel::class)->where('ticket_number', $number)->first();
    }
}
