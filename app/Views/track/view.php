<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?><?= esc($ticket['ticket_number']) ?><?= $this->endSection() ?>
<?= $this->section('content') ?>
<?= $this->setVar('replyUrl', site_url('track/reply'))->setVar('feedbackUrl', site_url('track/feedback'))->include('partials/thread') ?>
<p><a href="<?= site_url('track/leave') ?>" class="small">Keluar dari tiket ini</a></p>
<?= $this->endSection() ?>
