<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?><?= esc($ticket['ticket_number']) ?><?= $this->endSection() ?>
<?= $this->section('content') ?>
<p><a href="<?= site_url('dashboard') ?>" class="small">← Semua tiket</a></p>
<?= $this->setVar('replyUrl', site_url('tickets/' . $ticket['ticket_number'] . '/reply'))->setVar('feedbackUrl', site_url('tickets/' . $ticket['ticket_number'] . '/feedback'))->include('partials/thread') ?>
<?= $this->endSection() ?>
