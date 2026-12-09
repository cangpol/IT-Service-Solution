<?php if (! empty($announcements)): ?>
<div class="announcements" style="margin-bottom:16px">
    <?php foreach ($announcements as $ann): ?>
        <div class="alert <?= $ann['severity'] === 'critical' ? 'error' : '' ?>" role="status" style="margin-bottom:8px">
            <strong><?= esc($ann['title']) ?></strong>
            <div class="small" style="margin-top:4px"><?= esc($ann['message']) ?></div>
        </div>
    <?php endforeach ?>
</div>
<?php endif ?>
