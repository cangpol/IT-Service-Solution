<?php

declare(strict_types=1);

use App\Libraries\SpamGuard;
use App\Libraries\TicketService;
use CodeIgniter\I18n\Time;
use PHPUnit\Framework\TestCase;

final class HelpdeskStandardsTest extends TestCase
{
    public function testBusinessMinutesWithinSameDay(): void
    {
        $svc   = new TicketService();
        $start = Time::parse('2026-12-07 09:00:00', 'Asia/Jakarta'); // Senin
        $due   = $svc->addBusinessMinutes($start, 60);

        $this->assertSame('2026-12-07 10:00:00', $due->toDateTimeString());
    }

    public function testBusinessMinutesCrossesEndOfDay(): void
    {
        $svc   = new TicketService();
        $start = Time::parse('2026-12-07 15:30:00', 'Asia/Jakarta'); // Senin 15:30
        $due   = $svc->addBusinessMinutes($start, 60);

        $this->assertSame('2026-12-08 08:30:00', $due->toDateTimeString()); // Selasa 08:30
    }

    public function testBusinessMinutesSkipsWeekend(): void
    {
        $svc   = new TicketService();
        $start = Time::parse('2026-12-11 18:00:00', 'Asia/Jakarta'); // Jumat malam
        $due   = $svc->addBusinessMinutes($start, 60);

        $this->assertSame('2026-12-14 09:00:00', $due->toDateTimeString()); // Senin 09:00

        $sat     = Time::parse('2026-12-12 10:00:00', 'Asia/Jakarta'); // Sabtu
        $satDue  = $svc->addBusinessMinutes($sat, 120);
        $this->assertSame('2026-12-14 10:00:00', $satDue->toDateTimeString());
    }

    public function testVerifyToken(): void
    {
        $svc    = new TicketService();
        $token  = 'ABCD2345EFGH6789';
        $ticket = ['tracking_token_hash' => hash('sha256', $token)];

        $this->assertTrue($svc->verifyToken($ticket, ' abcd2345efgh6789 '));
        $this->assertFalse($svc->verifyToken($ticket, 'WRONGTOKEN123456'));
    }

    public function testSlaState(): void
    {
        $svc = new TicketService();

        $this->assertSame('none', $svc->slaState(['resolution_due_at' => null]));
        $this->assertSame('paused', $svc->slaState([
            'resolution_due_at' => '2026-12-10 12:00:00',
            'resolved_at'       => null,
            'sla_paused_at'     => '2026-12-09 10:00:00',
        ]));
        $this->assertSame('met', $svc->slaState([
            'resolution_due_at' => '2026-12-10 12:00:00',
            'resolved_at'       => '2026-12-10 11:00:00',
            'sla_paused_at'     => null,
        ]));
        $this->assertSame('breached', $svc->slaState([
            'resolution_due_at' => '2026-12-10 12:00:00',
            'resolved_at'       => '2026-12-10 13:00:00',
            'sla_paused_at'     => null,
        ]));
    }

    public function testSpamGuardScoring(): void
    {
        $guard = new SpamGuard();

        $clean = $guard->score(
            'Wifi gedung A tidak bisa tersambung',
            'Sejak pagi ini laptop saya tidak dapat terhubung ke Wi-Fi kampus di Gedung A lantai 2.',
            'mahasiswa@upitra.ac.id',
            '081234567890'
        );
        $this->assertLessThan(SpamGuard::THRESHOLD, $clean['score']);

        $spam = $guard->score(
            'Slot gacor klik di sini',
            'Kunjungi https://bit.ly/abc dan https://wa.me/123 untuk promo slot gacor',
            'bot@mailinator.com',
            '1111111111'
        );
        $this->assertGreaterThanOrEqual(SpamGuard::THRESHOLD, $spam['score']);
    }
}
